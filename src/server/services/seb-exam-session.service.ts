import { matchesReservation, permitsNextAttempt } from "./seb-attempt-reconciliation.js";
import type { ClassicQuizAttempt } from "./canvas-exam-attempt.js";
import { createHash, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AppConfig } from "../config/app-config.js";
import { PostgresDatabase } from "../data/postgres-client.js";
import {
  PostgresSebExamSessionStore,
  type SebExamIpAuthorization,
  type SebExamIpAuthorizationResult,
  type SebExamSessionKey,
  type SebExamSessionResult,
  type SebExamIpPolicy
} from "../data/postgres/seb-exam-session-store.js";

export interface SebExamSessionCredential {
  token: string;
  tokenHash: string;
}

@Injectable()
export class SebExamSessionService {
  private readonly store: PostgresSebExamSessionStore;

  constructor(database: PostgresDatabase, config: AppConfig) {
    const { ipV4PrefixLength, ipV6PrefixLength } = config.value.seb.examSession;
    this.store = new PostgresSebExamSessionStore(database, ipV4PrefixLength, ipV6PrefixLength);
  }

  createCredential(): SebExamSessionCredential {
    const token = randomBytes(32).toString("base64url");

    return {
      token,
      tokenHash: this.hashCredential(token)
    };
  }

  hashCredential(token: string): string {
    if (!/^[A-Za-z0-9_-]{43}$/u.test(token)) {
      throw new Error("Invalid SEB exam session credential");
    }

    return createHash("sha256").update(token, "utf8").digest("hex");
  }

  resolveClientIp(request: Request): string {
    let ip = request.ip?.trim() ?? "";

    if (ip.startsWith("::ffff:") && isIP(ip.slice(7)) === 4) {
      ip = ip.slice(7);
    }

    if (isIP(ip) === 0) {
      throw new Error("Unable to determine SEB exam client IP");
    }

    return ip;
  }

  async reserve(
    request: Request,
    key: SebExamSessionKey,
    credential: string,
    ipPolicy: SebExamIpPolicy
  ): Promise<SebExamSessionResult> {
    return this.store.reserve(this.reservation(request, key, credential, ipPolicy), ipPolicy);
  }

  async reconcileAttempt(
    key: SebExamSessionKey,
    readAttempt: () => Promise<ClassicQuizAttempt | null>
  ): Promise<boolean> {
    const row = await this.store.findActive(key);
    if (!row || !row.started_at || row.status === "PENDING") return false;
    const evidence = await readAttempt();
    if (!evidence || !matchesReservation(row, evidence)) return false;
    const binding = {
      ...key,
      sessionId: row.id,
      sessionTokenHash: row.session_token_hash,
      submissionId: evidence.submissionId,
      attempt: evidence.attempt
    };
    if ((await this.store.bindAttempt(binding)) === "CONFLICT") return false;
    if (!permitsNextAttempt(evidence) || !evidence.finishedAt) return false;
    return (await this.store.completeAttempt(binding, evidence.finishedAt)) !== "CONFLICT";
  }

  async validateExisting(
    request: Request,
    key: SebExamSessionKey,
    credential: string,
    ipPolicy: SebExamIpPolicy,
    sessionId: string
  ): Promise<SebExamSessionResult> {
    return this.store.validateExisting(this.reservation(request, key, credential, ipPolicy), ipPolicy, sessionId);
  }

  // Only call with a binding obtained from a verified server-side grant record.
  async validateGrantBinding(
    request: Request,
    key: SebExamSessionKey,
    credentialHash: string,
    ipPolicy: SebExamIpPolicy,
    sessionId: string
  ): Promise<SebExamSessionResult> {
    if (
      !/^[a-f0-9]{64}$/u.test(credentialHash) ||
      !key.canvasIssuer ||
      !key.canvasUserId ||
      !key.courseId ||
      !key.contentId ||
      !["OFF", "AUDIT", "STRICT", "SUBNET"].includes(ipPolicy)
    )
      throw new Error("Invalid exclusive session binding");
    return this.store.validateExisting(
      {
        ...key,
        sessionTokenHash: credentialHash,
        ipAddress: this.resolveClientIp(request),
        userAgent: request.get("user-agent")?.slice(0, 512)
      },
      ipPolicy,
      sessionId
    );
  }

  // Only call with a binding obtained from a verified server-side grant record.
  async activateGrantBinding(
    request: Request,
    key: SebExamSessionKey,
    credentialHash: string,
    ipPolicy: SebExamIpPolicy,
    sessionId: string
  ): Promise<SebExamSessionResult> {
    if (
      !/^[a-f0-9]{64}$/u.test(credentialHash) ||
      !key.canvasIssuer ||
      !key.canvasUserId ||
      !key.courseId ||
      !key.contentId ||
      !["OFF", "AUDIT", "STRICT", "SUBNET"].includes(ipPolicy)
    )
      throw new Error("Invalid exclusive session binding");
    return this.store.activate(
      {
        ...key,
        sessionTokenHash: credentialHash,
        ipAddress: this.resolveClientIp(request),
        userAgent: request.get("user-agent")?.slice(0, 512)
      },
      ipPolicy,
      sessionId
    );
  }

  async activate(
    request: Request,
    key: SebExamSessionKey,
    credential: string,
    ipPolicy: SebExamIpPolicy,
    sessionId: string
  ): Promise<SebExamSessionResult> {
    return this.store.activate(this.reservation(request, key, credential, ipPolicy), ipPolicy, sessionId);
  }

  async heartbeat(
    request: Request,
    key: SebExamSessionKey,
    credential: string,
    ipPolicy: SebExamIpPolicy,
    sessionId: string
  ): Promise<SebExamSessionResult> {
    return this.store.heartbeat(this.reservation(request, key, credential, ipPolicy), ipPolicy, sessionId);
  }

  private reservation(request: Request, key: SebExamSessionKey, credential: string, ipPolicy: SebExamIpPolicy) {
    if (!key.canvasIssuer || !key.canvasUserId || !key.courseId || !key.contentId) {
      throw new Error("Invalid SEB exam session identity");
    }

    if (!["OFF", "AUDIT", "STRICT", "SUBNET"].includes(ipPolicy)) {
      throw new Error("Invalid SEB exam session IP policy");
    }

    return {
      ...key,
      sessionTokenHash: this.hashCredential(credential),
      ipAddress: this.resolveClientIp(request),
      userAgent: request.get("user-agent")?.slice(0, 512)
    };
  }

  // No public route: authorization of the supervisor belongs to the administrative caller.
  async authorizeIpChange(input: SebExamIpAuthorization): Promise<SebExamIpAuthorizationResult> {
    return this.store.authorizeIpChange(input);
  }

  async release(
    input: SebExamSessionKey & { sessionId: string; authorizedBy: string; reason: string }
  ): Promise<boolean> {
    return this.store.release(input);
  }

  async markDisconnected(timeoutSeconds: number): Promise<number> {
    return this.store.markDisconnected(timeoutSeconds);
  }
}
