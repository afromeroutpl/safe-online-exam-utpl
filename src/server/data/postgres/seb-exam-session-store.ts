import { isIP } from "node:net";
import { randomUUID } from "node:crypto";
import type { PostgresDatabase } from "../postgres-client.js";
import { queryRows } from "./collection-store.js";

export type SebExamSessionStatus = "PENDING" | "ACTIVE" | "DISCONNECTED" | "COMPLETED" | "RELEASED";

export type SebExamIpPolicy = "OFF" | "AUDIT" | "STRICT" | "SUBNET";

export interface SebExamSessionKey {
  canvasIssuer: string;
  canvasUserId: string;
  courseId: string;
  contentId: string;
}

export interface SebExamSessionReservation extends SebExamSessionKey {
  sessionTokenHash: string;
  ipAddress: string;
  userAgent?: string;
}

export interface SebExamSessionRecord {
  id: string;
  canvas_issuer: string;
  canvas_user_id: string;
  course_id: string;
  content_id: string;
  session_token_hash: string;
  initial_ip_address: string;
  authorized_ip_address: string;
  last_ip_address: string;
  ip_change_count: number;
  status: SebExamSessionStatus;
  created_at: Date;
  started_at: Date | null;
  last_heartbeat_at: Date;
  disconnected_at: Date | null;
  ended_at: Date | null;
  canvas_submission_id: string | null;
  canvas_attempt: number | null;
  canvas_finished_at: Date | null;
}

export type SebExamSessionResult =
  | {
      allowed: true;
      sessionId: string;
      resumed: boolean;
    }
  | {
      allowed: false;
      reason: "DUPLICATE_SESSION" | "IP_CHANGE" | "SESSION_NOT_FOUND";
    };

export interface SebExamIpAuthorization extends SebExamSessionKey {
  sessionId: string;
  expectedAuthorizedIp: string;
  newIp: string;
  blockedEventId?: string;
  authorizedBy: string;
  reason: string;
}

export type SebExamIpAuthorizationResult = "AUTHORIZED" | "UNCHANGED" | "SESSION_NOT_FOUND" | "STALE_AUTHORIZATION";

// Internal evidence only. Never populate these fields from a browser request.
export interface SebExamAttemptBinding extends SebExamSessionKey {
  sessionId: string;
  sessionTokenHash: string;
  submissionId: string;
  attempt: number;
}

export type SebExamAttemptResult = "APPLIED" | "UNCHANGED" | "CONFLICT";

const ACTIVE_STATES = "'PENDING', 'ACTIVE', 'DISCONNECTED'";

export class PostgresSebExamSessionStore {
  constructor(
    private readonly database: PostgresDatabase,
    private readonly ipV4PrefixLength = 24,
    private readonly ipV6PrefixLength = 64
  ) {
    if (
      !Number.isInteger(ipV4PrefixLength) ||
      ipV4PrefixLength < 1 ||
      ipV4PrefixLength > 32 ||
      !Number.isInteger(ipV6PrefixLength) ||
      ipV6PrefixLength < 1 ||
      ipV6PrefixLength > 128
    ) {
      throw new Error("Invalid SEB exam IP prefix length");
    }
  }

  async reserve(input: SebExamSessionReservation, ipPolicy: SebExamIpPolicy): Promise<SebExamSessionResult> {
    return this.authorize(input, ipPolicy, "reserve");
  }

  async validateExisting(
    input: SebExamSessionReservation,
    ipPolicy: SebExamIpPolicy,
    sessionId: string
  ): Promise<SebExamSessionResult> {
    return this.authorize(input, ipPolicy, "validate", sessionId);
  }

  async activate(
    input: SebExamSessionReservation,
    ipPolicy: SebExamIpPolicy,
    sessionId: string
  ): Promise<SebExamSessionResult> {
    return this.authorize(input, ipPolicy, "activate", sessionId);
  }

  async heartbeat(
    input: SebExamSessionReservation,
    ipPolicy: SebExamIpPolicy,
    sessionId: string
  ): Promise<SebExamSessionResult> {
    return this.authorize(input, ipPolicy, "heartbeat", sessionId);
  }

  private async authorize(
    input: SebExamSessionReservation,
    ipPolicy: SebExamIpPolicy,
    operation: "reserve" | "validate" | "activate" | "heartbeat",
    expectedId?: string
  ): Promise<SebExamSessionResult> {
    if (operation !== "reserve" && !expectedId) {
      return { allowed: false, reason: "SESSION_NOT_FOUND" };
    }
    return this.database.withTransaction(async (client) => {
      if (operation === "reserve") {
        const sessionId = randomUUID();

        const inserted = await queryRows<{ id: string }>(
          client,
          `INSERT INTO seb_exam_sessions (
             id, canvas_issuer, canvas_user_id, course_id, content_id,
             session_token_hash, initial_ip_address, authorized_ip_address, last_ip_address,
             user_agent, status
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7::inet, $7::inet, $7::inet, $8, 'PENDING')
           ON CONFLICT (
             canvas_issuer, canvas_user_id, course_id, content_id
           )
           WHERE status IN (${ACTIVE_STATES})
           DO NOTHING
           RETURNING id`,
          [
            sessionId,
            input.canvasIssuer,
            input.canvasUserId,
            input.courseId,
            input.contentId,
            input.sessionTokenHash,
            input.ipAddress,
            input.userAgent ?? null
          ]
        );

        if (inserted.length === 1) {
          await client.query(
            `INSERT INTO seb_exam_session_events (
               exam_session_id, event_type, ip_address, user_agent
             )
             VALUES ($1, 'SESSION_RESERVED', $2::inet, $3)`,
            [sessionId, input.ipAddress, input.userAgent ?? null]
          );

          return {
            allowed: true,
            sessionId,
            resumed: false
          };
        }
      }

      const existing = await queryRows<
        SebExamSessionRecord & {
          same_token: boolean;
          same_authorized_ip: boolean;
          same_last_ip: boolean;
          same_authorized_subnet: boolean;
        }
      >(
        client,
        `SELECT *,
           session_token_hash = $5 AS same_token,
           authorized_ip_address = $6::inet AS same_authorized_ip,
           last_ip_address = $6::inet AS same_last_ip,
           CASE
             WHEN family(authorized_ip_address) <> family($6::inet) THEN false
             ELSE
               network(set_masklen(authorized_ip_address,
                 CASE family(authorized_ip_address) WHEN 4 THEN $8::integer ELSE $9::integer END)) =
               network(set_masklen($6::inet,
                 CASE family($6::inet) WHEN 4 THEN $8::integer ELSE $9::integer END))
           END AS same_authorized_subnet
         FROM seb_exam_sessions
         WHERE canvas_issuer = $1
           AND canvas_user_id = $2
           AND course_id = $3
           AND content_id = $4
           AND status IN (${ACTIVE_STATES})
           AND ($7::text IS NULL OR id::text = $7)
         FOR UPDATE`,
        [
          input.canvasIssuer,
          input.canvasUserId,
          input.courseId,
          input.contentId,
          input.sessionTokenHash,
          input.ipAddress,
          expectedId ?? null,
          this.ipV4PrefixLength,
          this.ipV6PrefixLength
        ]
      );

      const current = existing[0];

      if (!current) {
        return {
          allowed: false,
          reason: "SESSION_NOT_FOUND"
        };
      }

      if (!current.same_token) {
        await client.query(
          `INSERT INTO seb_exam_session_events (
             exam_session_id, event_type, ip_address, user_agent, reason
           )
           VALUES ($1, 'DUPLICATE_SESSION_DENIED', $2::inet, $3, $4)`,
          [current.id, input.ipAddress, input.userAgent ?? null, "Different session credential"]
        );

        return {
          allowed: false,
          reason: "DUPLICATE_SESSION"
        };
      }

      if (
        (ipPolicy === "STRICT" && !current.same_authorized_ip) ||
        (ipPolicy === "SUBNET" && !current.same_authorized_subnet)
      ) {
        await client.query(
          `INSERT INTO seb_exam_session_events (
             exam_session_id, event_type, ip_address, user_agent, reason
           )
           VALUES ($1, $5, $2::inet, $3, $4)`,
          [
            current.id,
            input.ipAddress,
            input.userAgent ?? null,
            ipPolicy === "SUBNET" ? "Outside authorized subnet" : "Strict IP policy",
            ipPolicy === "SUBNET" ? "IP_SUBNET_CHANGE_DENIED" : "IP_CHANGE_DENIED"
          ]
        );

        return {
          allowed: false,
          reason: "IP_CHANGE"
        };
      }

      if ((ipPolicy === "AUDIT" || ipPolicy === "SUBNET") && !current.same_last_ip) {
        await client.query(
          `INSERT INTO seb_exam_session_events (
             exam_session_id, event_type, ip_address, user_agent
           )
           VALUES ($1, $4, $2::inet, $3)`,
          [
            current.id,
            input.ipAddress,
            input.userAgent ?? null,
            ipPolicy === "SUBNET" ? "IP_SUBNET_CHANGE_ALLOWED" : "IP_CHANGE_DETECTED"
          ]
        );
      }

      if (operation === "heartbeat" && current.status === "PENDING") {
        return { allowed: false, reason: "SESSION_NOT_FOUND" };
      }
      const activate = operation === "activate" || operation === "heartbeat";
      await client.query(
        `UPDATE seb_exam_sessions
         SET last_ip_address = $2::inet,
             ip_change_count = ip_change_count +
               CASE WHEN last_ip_address <> $2::inet THEN 1 ELSE 0 END,
             last_heartbeat_at = CASE WHEN $3::boolean OR status = 'PENDING' THEN now() ELSE last_heartbeat_at END,
             status = CASE WHEN $3::boolean THEN 'ACTIVE' ELSE status END,
             started_at = CASE WHEN $3::boolean THEN COALESCE(started_at, now()) ELSE started_at END,
             disconnected_at = CASE WHEN $3::boolean THEN NULL ELSE disconnected_at END,
             updated_at = now()
         WHERE id = $1`,
        [current.id, input.ipAddress, activate]
      );
      if (activate && current.status !== "ACTIVE") {
        await client.query(
          `INSERT INTO seb_exam_session_events (exam_session_id, event_type, ip_address, user_agent) VALUES ($1, $2, $3::inet, $4)`,
          [
            current.id,
            current.status === "PENDING" ? "SESSION_ACTIVATED" : "SESSION_RECONNECTED",
            input.ipAddress,
            input.userAgent ?? null
          ]
        );
      }

      return {
        allowed: true,
        sessionId: current.id,
        resumed: true
      };
    });
  }

  async release(
    input: SebExamSessionKey & { sessionId: string; authorizedBy: string; reason: string }
  ): Promise<boolean> {
    if (
      !input.authorizedBy.trim() ||
      input.authorizedBy.length > 256 ||
      !input.reason.trim() ||
      input.reason.length > 1024
    )
      throw new Error("Invalid release authorization");
    return this.database.withTransaction(async (client) => {
      const rows = await queryRows<{ id: string }>(
        client,
        `UPDATE seb_exam_sessions SET status = 'RELEASED', ended_at = now(), updated_at = now(),
          released_by = $6, release_reason = $7
         WHERE id = $1 AND canvas_issuer = $2 AND canvas_user_id = $3 AND course_id = $4
           AND content_id = $5 AND status IN (${ACTIVE_STATES}) RETURNING id`,
        [
          input.sessionId,
          input.canvasIssuer,
          input.canvasUserId,
          input.courseId,
          input.contentId,
          input.authorizedBy.trim(),
          input.reason.trim()
        ]
      );
      if (!rows.length) return false;
      await client.query(
        `INSERT INTO seb_exam_session_events (exam_session_id, event_type, authorized_by, reason)
        VALUES ($1, 'SESSION_RELEASED', $2, $3)`,
        [input.sessionId, input.authorizedBy.trim(), input.reason.trim()]
      );
      return true;
    });
  }

  // Internal operation only: caller must authenticate and authorize the supervisor.
  async authorizeIpChange(input: SebExamIpAuthorization): Promise<SebExamIpAuthorizationResult> {
    if (
      !input.canvasIssuer ||
      !input.canvasUserId ||
      !input.courseId ||
      !input.contentId ||
      !input.sessionId ||
      !input.authorizedBy.trim() ||
      input.authorizedBy.length > 256 ||
      !input.reason.trim() ||
      input.reason.length > 1024 ||
      !isIP(input.expectedAuthorizedIp) ||
      (input.blockedEventId !== undefined && !/^\d{1,18}$/u.test(input.blockedEventId)) ||
      !isIP(input.newIp)
    ) {
      throw new Error("Invalid exam IP authorization");
    }
    return this.database.withTransaction(async (client) => {
      const rows = await queryRows<{ id: string; previous_ip: string; matches: boolean; unchanged: boolean }>(
        client,
        `SELECT id, host(authorized_ip_address) AS previous_ip,
                authorized_ip_address = $6::inet AS matches,
                authorized_ip_address = $7::inet AS unchanged
         FROM seb_exam_sessions
         WHERE canvas_issuer = $1 AND canvas_user_id = $2 AND course_id = $3
           AND content_id = $4 AND id::text = $5 AND status IN (${ACTIVE_STATES})
         FOR UPDATE`,
        [
          input.canvasIssuer,
          input.canvasUserId,
          input.courseId,
          input.contentId,
          input.sessionId,
          input.expectedAuthorizedIp,
          input.newIp
        ]
      );
      const row = rows[0];
      if (!row) return "SESSION_NOT_FOUND";
      if (!row.matches) return "STALE_AUTHORIZATION";
      if (input.blockedEventId !== undefined) {
        const eligible = await queryRows<{ id: string }>(
          client,
          `SELECT id::text AS id FROM seb_exam_session_events
           WHERE exam_session_id = $1 AND id = $2::bigint
             AND event_type IN ('IP_CHANGE_DENIED', 'IP_SUBNET_CHANGE_DENIED')
             AND ip_address = $3::inet
             AND id > COALESCE((SELECT max(id) FROM seb_exam_session_events
               WHERE exam_session_id = $1 AND event_type = 'IP_CHANGE_AUTHORIZED'), 0)`,
          [row.id, input.blockedEventId, input.newIp]
        );
        if (!eligible.length) return "STALE_AUTHORIZATION";
      }
      if (row.unchanged) return "UNCHANGED";
      await client.query(
        `UPDATE seb_exam_sessions SET authorized_ip_address = $2::inet, updated_at = now() WHERE id = $1`,
        [row.id, input.newIp]
      );
      await client.query(
        `INSERT INTO seb_exam_session_events
           (exam_session_id, event_type, ip_address, previous_ip_address, authorized_by, reason)
         VALUES ($1, 'IP_CHANGE_AUTHORIZED', $2::inet, $3::inet, $4, $5)`,
        [row.id, input.newIp, row.previous_ip, input.authorizedBy.trim(), input.reason.trim()]
      );
      return "AUTHORIZED";
    });
  }

  // The caller must verify the exact attempt against Canvas before invoking either operation.
  async bindAttempt(input: SebExamAttemptBinding): Promise<SebExamAttemptResult> {
    return this.updateAttempt(input);
  }

  async completeAttempt(input: SebExamAttemptBinding, finishedAt: Date): Promise<SebExamAttemptResult> {
    if (!(finishedAt instanceof Date) || !Number.isFinite(finishedAt.getTime()) || finishedAt.getTime() > Date.now()) {
      throw new Error("Invalid Canvas completion time");
    }
    return this.updateAttempt(input, finishedAt);
  }

  private async updateAttempt(input: SebExamAttemptBinding, finishedAt?: Date): Promise<SebExamAttemptResult> {
    if (
      !/^[1-9][0-9]*$/u.test(input.submissionId) ||
      !Number.isInteger(input.attempt) ||
      input.attempt < 1 ||
      input.attempt > 2147483647 ||
      !/^[a-f0-9]{64}$/u.test(input.sessionTokenHash)
    ) {
      throw new Error("Invalid Canvas attempt binding");
    }
    return this.database.withTransaction(async (client) => {
      const rows = await queryRows<SebExamSessionRecord>(
        client,
        `SELECT * FROM seb_exam_sessions WHERE id = $1 AND canvas_issuer = $2 AND canvas_user_id = $3
          AND course_id = $4 AND content_id = $5 AND session_token_hash = $6 FOR UPDATE`,
        [
          input.sessionId,
          input.canvasIssuer,
          input.canvasUserId,
          input.courseId,
          input.contentId,
          input.sessionTokenHash
        ]
      );
      const row = rows[0];
      if (!row) return "CONFLICT";
      const matches = row.canvas_submission_id === input.submissionId && row.canvas_attempt === input.attempt;
      if (
        row.status === "COMPLETED" &&
        matches &&
        finishedAt &&
        row.canvas_finished_at?.getTime() === finishedAt.getTime()
      )
        return "UNCHANGED";
      if (row.status !== "ACTIVE" && row.status !== "DISCONNECTED") return "CONFLICT";
      if (finishedAt) {
        if (!matches || !row.started_at || finishedAt < row.started_at) return "CONFLICT";
        await client.query(
          `UPDATE seb_exam_sessions SET status = 'COMPLETED', canvas_finished_at = $2,
          ended_at = now(), updated_at = now() WHERE id = $1`,
          [row.id, finishedAt]
        );
      } else {
        if (matches) return "UNCHANGED";
        if (row.canvas_submission_id !== null) return "CONFLICT";
        await client.query(
          `UPDATE seb_exam_sessions SET canvas_submission_id = $2, canvas_attempt = $3,
          updated_at = now() WHERE id = $1`,
          [row.id, input.submissionId, input.attempt]
        );
      }
      await client.query(
        `INSERT INTO seb_exam_session_events (exam_session_id, event_type, reason)
        VALUES ($1, $2, $3)`,
        [
          row.id,
          finishedAt ? "SESSION_COMPLETED" : "CANVAS_ATTEMPT_BOUND",
          JSON.stringify({
            submissionId: input.submissionId,
            attempt: input.attempt,
            finishedAt: finishedAt?.toISOString()
          })
        ]
      );
      return "APPLIED";
    });
  }

  async findActive(key: SebExamSessionKey): Promise<SebExamSessionRecord | null> {
    const rows = await queryRows<SebExamSessionRecord>(
      this.database,
      `SELECT *
       FROM seb_exam_sessions
       WHERE canvas_issuer = $1
         AND canvas_user_id = $2
         AND course_id = $3
         AND content_id = $4
         AND status IN (${ACTIVE_STATES})`,
      [key.canvasIssuer, key.canvasUserId, key.courseId, key.contentId]
    );

    return rows[0] ?? null;
  }

  async markDisconnected(timeoutSeconds: number): Promise<number> {
    if (!Number.isSafeInteger(timeoutSeconds) || timeoutSeconds <= 0) {
      throw new Error("Invalid exam session timeout");
    }

    return this.database.withTransaction(async (client) => {
      const rows = await queryRows<{ id: string }>(
        client,
        `UPDATE seb_exam_sessions
         SET status = 'DISCONNECTED',
             disconnected_at = now(),
             updated_at = now()
         WHERE status = 'ACTIVE'
           AND last_heartbeat_at <=
             now() - ($1::integer * interval '1 second')
         RETURNING id`,
        [timeoutSeconds]
      );

      for (const row of rows) {
        await client.query(
          `INSERT INTO seb_exam_session_events (
             exam_session_id, event_type
           )
           VALUES ($1, 'SESSION_DISCONNECTED')`,
          [row.id]
        );
      }

      return rows.length;
    });
  }
}
