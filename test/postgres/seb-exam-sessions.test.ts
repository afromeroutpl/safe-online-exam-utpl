// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPostgresRepositories } from "../../src/server/data/postgres-repositories.js";
import type { RepositoryProvider } from "../../src/server/data/repositories.js";
import { SebAccessProofService } from "../../src/server/services/seb-access-proof.service.js";
import { runMigrations } from "../../src/server/data/migrations.js";
import {
  PostgresSebExamSessionStore,
  type SebExamSessionReservation
} from "../../src/server/data/postgres/seb-exam-session-store.js";
import { createPostgresTestDatabase, type PostgresTestDatabase } from "./helpers.js";

let db: PostgresTestDatabase;
let store: PostgresSebExamSessionStore;

beforeAll(async () => {
  db = await createPostgresTestDatabase();
  await runMigrations(db.database);
  store = new PostgresSebExamSessionStore(db.database);
});
afterAll(async () => {
  await db?.cleanup();
});

function input(): SebExamSessionReservation {
  return {
    canvasIssuer: "https://canvas.example.edu",
    canvasUserId: randomUUID(),
    courseId: "98765",
    contentId: "classicquiz_676543",
    sessionTokenHash: "a".repeat(64),
    ipAddress: "192.0.2.10"
  };
}
async function reserve(value: SebExamSessionReservation): Promise<string> {
  const result = await store.reserve(value, "STRICT");
  expect(result).toMatchObject({ allowed: true, resumed: false });
  if (!result.allowed) throw new Error("Reservation failed");
  return result.sessionId;
}
async function events(id: string): Promise<string[]> {
  const result = await db.database.query<{ event_type: string }>(
    "SELECT event_type FROM seb_exam_session_events WHERE exam_session_id = $1 ORDER BY id",
    [id]
  );
  return result.rows.map((row) => row.event_type);
}

describe("Exclusive SEB exam sessions in PostgreSQL", () => {
  it("consumes a bound access proof exactly once across concurrent service clients", async () => {
    const value = input();
    const id = await reserve(value);
    await store.activate(value, "STRICT", id);
    const provider = { value: createPostgresRepositories(db.database) } as RepositoryProvider;
    const clients = Array.from({ length: 12 }, () => new SebAccessProofService(provider));
    const binding = {
      issuer: value.canvasIssuer,
      canvasUserId: value.canvasUserId,
      sessionId: id,
      credentialHash: value.sessionTokenHash
    };
    const token = await clients[0].mintProof(
      value.courseId,
      value.contentId,
      "generation",
      "settings",
      null,
      undefined,
      binding
    );
    const results = await Promise.all(
      clients.map((client) => client.consumeProofContext(token, value.courseId, value.contentId, "settings"))
    );
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(results.find(Boolean)).toMatchObject({ exclusiveSession: binding });
  });

  it("rejects a consumed proof binding after administrative release and replacement", async () => {
    const value = input();
    const id = await reserve(value);
    await store.activate(value, "STRICT", id);
    const provider = { value: createPostgresRepositories(db.database) } as RepositoryProvider;
    const service = new SebAccessProofService(provider);
    const binding = {
      issuer: value.canvasIssuer,
      canvasUserId: value.canvasUserId,
      sessionId: id,
      credentialHash: value.sessionTokenHash
    };
    const token = await service.mintProof(
      value.courseId,
      value.contentId,
      "generation",
      "settings",
      null,
      undefined,
      binding
    );
    expect(await store.release({ ...value, sessionId: id, authorizedBy: "42", reason: "Verified identity" })).toBe(
      true
    );
    const replacement = { ...value, sessionTokenHash: "b".repeat(64) };
    const replacementId = await reserve(replacement);
    await store.activate(replacement, "STRICT", replacementId);
    const proof = await service.consumeProofContext(token, value.courseId, value.contentId, "settings");
    expect(proof).toMatchObject({ exclusiveSession: binding });
    expect(await store.validateExisting(value, "STRICT", proof!.exclusiveSession!.sessionId)).toMatchObject({
      allowed: false
    });
    expect(await store.validateExisting(replacement, "STRICT", replacementId)).toMatchObject({ allowed: true });
    expect(await service.consumeProofContext(token, value.courseId, value.contentId, "settings")).toBeNull();
  });

  it("binds one attempt and completes it exactly once under concurrency", async () => {
    const value = input();
    const id = await reserve(value);
    const binding = { ...value, sessionId: id, submissionId: "12345", attempt: 2 };
    expect(await store.bindAttempt(binding)).toBe("CONFLICT");
    await store.activate(value, "STRICT", id);
    expect(await store.bindAttempt(binding)).toBe("APPLIED");
    expect(await store.bindAttempt(binding)).toBe("UNCHANGED");
    expect(await store.bindAttempt({ ...binding, attempt: 3 })).toBe("CONFLICT");
    const started = (await store.findActive(value))!.started_at!;
    expect(await store.completeAttempt(binding, new Date(started.getTime() - 1000))).toBe("CONFLICT");
    const finished = new Date();
    expect(await store.completeAttempt({ ...binding, attempt: 1 }, finished)).toBe("CONFLICT");
    expect(await store.completeAttempt({ ...binding, canvasIssuer: "https://other.example.edu" }, finished)).toBe(
      "CONFLICT"
    );
    expect(
      (await Promise.all([store.completeAttempt(binding, finished), store.completeAttempt(binding, finished)])).sort()
    ).toEqual(["APPLIED", "UNCHANGED"]);
    expect(await store.findActive(value)).toBeNull();
    expect(await store.validateExisting(value, "STRICT", id)).toMatchObject({ allowed: false });
    expect((await events(id)).filter((event) => event === "SESSION_COMPLETED")).toHaveLength(1);
  });
  it("authorizes a new anchor without replacing the credential or historical IP", async () => {
    const value = input();
    const id = await reserve(value);
    const authorization = {
      ...value,
      sessionId: id,
      expectedAuthorizedIp: value.ipAddress,
      newIp: "198.51.100.10",
      authorizedBy: "supervisor-1",
      reason: "Network outage"
    };
    expect(await store.authorizeIpChange(authorization)).toBe("AUTHORIZED");
    expect(await store.authorizeIpChange(authorization)).toBe("STALE_AUTHORIZATION");
    const row = await store.findActive(value);
    expect(row).toMatchObject({
      id,
      initial_ip_address: value.ipAddress,
      last_ip_address: value.ipAddress,
      authorized_ip_address: authorization.newIp,
      session_token_hash: value.sessionTokenHash
    });
    expect(await store.validateExisting(value, "SUBNET", id)).toMatchObject({ allowed: false });
    expect(await store.validateExisting({ ...value, ipAddress: "198.51.100.20" }, "SUBNET", id)).toMatchObject({
      allowed: true
    });
    expect(
      await store.validateExisting(
        { ...value, ipAddress: authorization.newIp, sessionTokenHash: "b".repeat(64) },
        "STRICT",
        id
      )
    ).toMatchObject({ allowed: false, reason: "DUPLICATE_SESSION" });
    expect(await events(id)).toContain("IP_CHANGE_AUTHORIZED");
  });
  it("serializes competing administrative authorizations and rejects another tenant", async () => {
    const value = input();
    const id = await reserve(value);
    const authorization = {
      ...value,
      sessionId: id,
      expectedAuthorizedIp: value.ipAddress,
      newIp: "198.51.100.10",
      authorizedBy: "supervisor-1",
      reason: "Network outage"
    };
    expect(await store.authorizeIpChange({ ...authorization, canvasIssuer: "https://other.example.edu" })).toBe(
      "SESSION_NOT_FOUND"
    );
    const results = await Promise.all([
      store.authorizeIpChange(authorization),
      store.authorizeIpChange({ ...authorization, newIp: "203.0.113.10" })
    ]);
    expect(results.sort()).toEqual(["AUTHORIZED", "STALE_AUTHORIZATION"]);
  });
  it("rejects a previously consumed blocked event even after the authorized IP cycles back", async () => {
    const value = input();
    const id = await reserve(value);
    const newIp = "198.51.100.10";
    await store.validateExisting({ ...value, ipAddress: newIp }, "STRICT", id);
    const result = await db.database.query<{ id: string }>(
      "SELECT id::text AS id FROM seb_exam_session_events WHERE exam_session_id=$1 AND event_type='IP_CHANGE_DENIED'",
      [id]
    );
    const authorization = {
      ...value,
      sessionId: id,
      expectedAuthorizedIp: value.ipAddress,
      newIp,
      authorizedBy: "supervisor",
      reason: "Verified",
      blockedEventId: result.rows[0].id
    };
    expect(await store.authorizeIpChange(authorization)).toBe("AUTHORIZED");
    expect(
      await store.authorizeIpChange({
        ...authorization,
        blockedEventId: undefined,
        expectedAuthorizedIp: newIp,
        newIp: value.ipAddress
      })
    ).toBe("AUTHORIZED");
    expect(await store.authorizeIpChange(authorization)).toBe("STALE_AUTHORIZATION");
  });
  it("reserves a pending session and resumes only with the same credential", async () => {
    const value = input();
    const id = await reserve(value);
    expect(await store.findActive(value)).toMatchObject({ id, status: "PENDING" });
    expect(await store.reserve(value, "STRICT")).toEqual({ allowed: true, sessionId: id, resumed: true });
    expect(await store.reserve({ ...value, sessionTokenHash: "b".repeat(64) }, "STRICT")).toEqual({
      allowed: false,
      reason: "DUPLICATE_SESSION"
    });
    expect(await events(id)).toEqual(["SESSION_RESERVED", "DUPLICATE_SESSION_DENIED"]);
  });
  it("never creates a reservation through validation or activation", async () => {
    const value = input();
    const id = randomUUID();
    for (const result of [
      await store.validateExisting(value, "STRICT", id),
      await store.activate(value, "STRICT", id)
    ]) {
      expect(result).toEqual({ allowed: false, reason: "SESSION_NOT_FOUND" });
    }
    expect(await store.findActive(value)).toBeNull();
  });
  it("rejects incorrect credentials, session IDs and strict IP changes", async () => {
    const value = input();
    const id = await reserve(value);
    expect(await store.validateExisting({ ...value, sessionTokenHash: "b".repeat(64) }, "STRICT", id)).toEqual({
      allowed: false,
      reason: "DUPLICATE_SESSION"
    });
    expect(await store.validateExisting(value, "STRICT", randomUUID())).toEqual({
      allowed: false,
      reason: "SESSION_NOT_FOUND"
    });
    expect(await store.validateExisting({ ...value, ipAddress: "198.51.100.10" }, "STRICT", id)).toEqual({
      allowed: false,
      reason: "IP_CHANGE"
    });
    expect(await store.findActive(value)).toMatchObject({ ip_change_count: 0 });
    expect(await events(id)).toContain("IP_CHANGE_DENIED");
  });
  it("audits IP changes and preserves the initial IP for strict validation", async () => {
    const value = input();
    const id = await reserve(value);
    const changed = { ...value, ipAddress: "198.51.100.10" };
    expect(await store.validateExisting(changed, "AUDIT", id)).toMatchObject({ allowed: true });
    expect(await store.findActive(value)).toMatchObject({ ip_change_count: 1 });
    expect(await events(id)).toContain("IP_CHANGE_DETECTED");
    expect(await store.validateExisting(changed, "STRICT", id)).toEqual({ allowed: false, reason: "IP_CHANGE" });
  });
  it("allows same-subnet changes only with the original credential and audits them once", async () => {
    const value = input();
    const id = await reserve(value);
    const changed = { ...value, ipAddress: "192.0.2.45" };
    expect(await store.reserve(changed, "SUBNET")).toMatchObject({ allowed: true, sessionId: id });
    expect(await store.validateExisting(changed, "SUBNET", id)).toMatchObject({ allowed: true });
    expect(await store.activate(changed, "SUBNET", id)).toMatchObject({ allowed: true });
    expect(await store.reserve({ ...changed, sessionTokenHash: "b".repeat(64) }, "SUBNET")).toEqual({
      allowed: false,
      reason: "DUPLICATE_SESSION"
    });
    expect(await store.findActive(value)).toMatchObject({ ip_change_count: 1, status: "ACTIVE" });
    expect(await events(id)).toEqual([
      "SESSION_RESERVED",
      "IP_SUBNET_CHANGE_ALLOWED",
      "SESSION_ACTIVATED",
      "DUPLICATE_SESSION_DENIED"
    ]);
  });
  it("denies outside-subnet changes against the initial IP even after an audit-mode change", async () => {
    const value = input();
    const id = await reserve(value);
    const changed = { ...value, ipAddress: "192.0.3.45" };
    expect(await store.validateExisting(changed, "AUDIT", id)).toMatchObject({ allowed: true });
    expect(await store.validateExisting(changed, "SUBNET", id)).toEqual({ allowed: false, reason: "IP_CHANGE" });
    expect(await store.activate({ ...value, ipAddress: "2001:db8::1" }, "SUBNET", id)).toEqual({
      allowed: false,
      reason: "IP_CHANGE"
    });
    expect(await store.findActive(value)).toMatchObject({ ip_change_count: 1, status: "PENDING" });
    expect((await events(id)).filter((event) => event === "IP_SUBNET_CHANGE_DENIED")).toHaveLength(2);
  });
  it("supports IPv6 /64 and rejects another IPv6 subnet", async () => {
    const value = { ...input(), ipAddress: "2001:db8:1:2::1" };
    const id = await reserve(value);
    expect(await store.validateExisting({ ...value, ipAddress: "2001:db8:1:2::abcd" }, "SUBNET", id)).toMatchObject({
      allowed: true
    });
    expect(await store.validateExisting({ ...value, ipAddress: "2001:db8:1:3::1" }, "SUBNET", id)).toEqual({
      allowed: false,
      reason: "IP_CHANGE"
    });
  });
  it("honors configured IPv4 and IPv6 prefix lengths", async () => {
    const custom = new PostgresSebExamSessionStore(db.database, 28, 80);
    const v4 = input();
    const id4 = await reserve(v4);
    expect(await custom.validateExisting({ ...v4, ipAddress: "192.0.2.15" }, "SUBNET", id4)).toMatchObject({
      allowed: true
    });
    expect(await custom.validateExisting({ ...v4, ipAddress: "192.0.2.16" }, "SUBNET", id4)).toEqual({
      allowed: false,
      reason: "IP_CHANGE"
    });
    const v6 = { ...input(), ipAddress: "2001:db8:1:2:3::1" };
    const id6 = await reserve(v6);
    expect(await custom.validateExisting({ ...v6, ipAddress: "2001:db8:1:2:3::2" }, "SUBNET", id6)).toMatchObject({
      allowed: true
    });
    expect(await custom.validateExisting({ ...v6, ipAddress: "2001:db8:1:2:4::1" }, "SUBNET", id6)).toEqual({
      allowed: false,
      reason: "IP_CHANGE"
    });
  });

  it("preserves exclusive session after prolonged inactivity without heartbeat", async () => {
    const value = input();
    const id = await reserve(value);

    expect(await store.activate(value, "STRICT", id)).toMatchObject({
      allowed: true
    });

    const active = await store.findActive(value);

    expect(active).toMatchObject({
      status: "ACTIVE",
      started_at: expect.any(Date)
    });

    await db.database.query(
      "UPDATE seb_exam_sessions SET last_heartbeat_at = now() - interval '3 hours' WHERE id = $1",
      [id]
    );

    expect(await store.findActive(value)).toMatchObject({
      status: "ACTIVE"
    });

    expect(await store.reserve({ ...value, sessionTokenHash: "b".repeat(64) }, "STRICT")).toMatchObject({
      allowed: false,
      reason: "DUPLICATE_SESSION"
    });

    expect(await store.validateExisting(value, "STRICT", id)).toMatchObject({
      allowed: true
    });

    expect(await store.findActive(value)).toMatchObject({
      status: "ACTIVE",
      started_at: active!.started_at
    });

    expect(await events(id)).toEqual(["SESSION_RESERVED", "SESSION_ACTIVATED", "DUPLICATE_SESSION_DENIED"]);
  });
  it("reactivates a legacy disconnected session without releasing exclusivity", async () => {
    const value = input();
    const id = await reserve(value);

    expect(await store.activate(value, "STRICT", id)).toMatchObject({
      allowed: true
    });

    const active = await store.findActive(value);

    await db.database.query(
      "UPDATE seb_exam_sessions SET status = 'DISCONNECTED', disconnected_at = now() WHERE id = $1",
      [id]
    );

    expect(await store.reserve({ ...value, sessionTokenHash: "b".repeat(64) }, "STRICT")).toMatchObject({
      allowed: false,
      reason: "DUPLICATE_SESSION"
    });

    expect(await store.activate(value, "STRICT", id)).toMatchObject({
      allowed: true
    });

    expect(await store.findActive(value)).toMatchObject({
      status: "ACTIVE",
      started_at: active!.started_at,
      disconnected_at: null
    });

    expect(await events(id)).toEqual([
      "SESSION_RESERVED",
      "SESSION_ACTIVATED",
      "DUPLICATE_SESSION_DENIED",
      "SESSION_RECONNECTED"
    ]);
  });

  it("rejects a released session and permits a new reservation", async () => {
    const value = input();
    const id = await reserve(value);
    const release = { ...value, sessionId: id, authorizedBy: "42", reason: "Verified identity" };
    expect(await store.release({ ...release, courseId: "other" })).toBe(false);
    expect((await Promise.all([store.release(release), store.release(release)])).sort()).toEqual([false, true]);
    expect(await events(id)).toEqual(["SESSION_RESERVED", "SESSION_RELEASED"]);
    expect(await store.validateExisting(value, "STRICT", id)).toEqual({ allowed: false, reason: "SESSION_NOT_FOUND" });
    expect(await reserve({ ...value, sessionTokenHash: "b".repeat(64) })).not.toBe(id);
  });
  it("allows exactly one of eight concurrent reservations with distinct credentials", async () => {
    const value = input();
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        store.reserve({ ...value, sessionTokenHash: i.toString(16).repeat(64) }, "STRICT")
      )
    );
    expect(results.filter((result) => result.allowed)).toHaveLength(1);
    expect(results.filter((result) => !result.allowed && result.reason === "DUPLICATE_SESSION")).toHaveLength(7);
    const active = await store.findActive(value);
    expect(active).not.toBeNull();
    expect((await events(active!.id)).filter((event) => event === "DUPLICATE_SESSION_DENIED")).toHaveLength(7);
  });
  it("does not rewrite an unchanged pending session", async () => {
    const value = input();
    const id = await reserve(value);

    const before = await db.database.query<{ version: string }>(
      "SELECT xmin::text AS version FROM seb_exam_sessions WHERE id = $1",
      [id]
    );

    expect(await store.reserve(value, "STRICT")).toMatchObject({
      allowed: true,
      sessionId: id,
      resumed: true
    });

    expect(await store.validateExisting(value, "STRICT", id)).toMatchObject({
      allowed: true
    });

    const after = await db.database.query<{ version: string }>(
      "SELECT xmin::text AS version FROM seb_exam_sessions WHERE id = $1",
      [id]
    );

    expect(after.rows[0].version).toBe(before.rows[0].version);
    expect(await events(id)).toEqual(["SESSION_RESERVED"]);
  });
  it("does not rewrite an unchanged active session", async () => {
    const value = input();
    const id = await reserve(value);

    await store.activate(value, "STRICT", id);

    const before = await db.database.query<{ version: string }>(
      "SELECT xmin::text AS version FROM seb_exam_sessions WHERE id = $1",
      [id]
    );

    for (let i = 0; i < 10; i++) {
      expect(await store.validateExisting(value, "STRICT", id)).toMatchObject({
        allowed: true
      });

      expect(await store.activate(value, "STRICT", id)).toMatchObject({
        allowed: true
      });
    }

    const after = await db.database.query<{ version: string }>(
      "SELECT xmin::text AS version FROM seb_exam_sessions WHERE id = $1",
      [id]
    );

    expect(after.rows[0].version).toBe(before.rows[0].version);

    expect(await events(id)).toEqual(["SESSION_RESERVED", "SESSION_ACTIVATED"]);
  });
  it("preserves the row version during concurrent unchanged validations", async () => {
    const value = input();
    const id = await reserve(value);

    await store.activate(value, "STRICT", id);

    const before = await db.database.query<{ version: string }>(
      "SELECT xmin::text AS version FROM seb_exam_sessions WHERE id = $1",
      [id]
    );

    const results = await Promise.all(Array.from({ length: 50 }, () => store.validateExisting(value, "STRICT", id)));

    expect(results.every((result) => result.allowed)).toBe(true);

    const after = await db.database.query<{ version: string }>(
      "SELECT xmin::text AS version FROM seb_exam_sessions WHERE id = $1",
      [id]
    );

    expect(after.rows[0].version).toBe(before.rows[0].version);

    expect(await events(id)).toEqual(["SESSION_RESERVED", "SESSION_ACTIVATED"]);
  });
  it("rejects the old session after concurrent administrative release", async () => {
    const value = input();
    const id = await reserve(value);

    await store.activate(value, "STRICT", id);

    const release = {
      ...value,
      sessionId: id,
      authorizedBy: "supervisor-1",
      reason: "Verified administrative release"
    };

    const [released, validations] = await Promise.all([
      store.release(release),
      Promise.all(Array.from({ length: 20 }, () => store.validateExisting(value, "STRICT", id)))
    ]);

    expect(released).toBe(true);
    expect(validations).toHaveLength(20);

    expect(await store.findActive(value)).toBeNull();

    expect(await store.validateExisting(value, "STRICT", id)).toEqual({
      allowed: false,
      reason: "SESSION_NOT_FOUND"
    });

    expect(await store.activate(value, "STRICT", id)).toEqual({
      allowed: false,
      reason: "SESSION_NOT_FOUND"
    });

    expect((await events(id)).filter((event) => event === "SESSION_RELEASED")).toHaveLength(1);
  });
  it("enforces the new authorized IP after concurrent validations", async () => {
    const value = input();
    const id = await reserve(value);

    await store.activate(value, "STRICT", id);

    const newIp = "198.51.100.10";

    const authorization = {
      ...value,
      sessionId: id,
      expectedAuthorizedIp: value.ipAddress,
      newIp,
      authorizedBy: "supervisor-1",
      reason: "Verified network change"
    };

    const [authorized, validations] = await Promise.all([
      store.authorizeIpChange(authorization),
      Promise.all(Array.from({ length: 20 }, () => store.validateExisting(value, "STRICT", id)))
    ]);

    expect(authorized).toBe("AUTHORIZED");
    expect(validations).toHaveLength(20);

    expect(await store.validateExisting(value, "STRICT", id)).toEqual({
      allowed: false,
      reason: "IP_CHANGE"
    });

    expect(await store.validateExisting({ ...value, ipAddress: newIp }, "STRICT", id)).toMatchObject({
      allowed: true,
      sessionId: id
    });

    expect(
      await store.validateExisting(
        {
          ...value,
          ipAddress: newIp,
          sessionTokenHash: "b".repeat(64)
        },
        "STRICT",
        id
      )
    ).toEqual({
      allowed: false,
      reason: "DUPLICATE_SESSION"
    });

    expect(await store.findActive(value)).toMatchObject({
      status: "ACTIVE",
      initial_ip_address: value.ipAddress,
      authorized_ip_address: newIp,
      last_ip_address: newIp,
      session_token_hash: value.sessionTokenHash
    });

    expect((await events(id)).filter((event) => event === "IP_CHANGE_AUTHORIZED")).toHaveLength(1);
  });
  it("prevents reactivation after concurrent exam completion", async () => {
    const value = input();
    const id = await reserve(value);

    await store.activate(value, "STRICT", id);

    const binding = {
      ...value,
      sessionId: id,
      submissionId: "12345",
      attempt: 1
    };

    expect(await store.bindAttempt(binding)).toBe("APPLIED");

    const finished = new Date();

    const [completed, validations] = await Promise.all([
      store.completeAttempt(binding, finished),
      Promise.all(Array.from({ length: 20 }, () => store.validateExisting(value, "STRICT", id)))
    ]);

    expect(completed).toBe("APPLIED");
    expect(validations).toHaveLength(20);

    expect(await store.findActive(value)).toBeNull();

    expect(await store.validateExisting(value, "STRICT", id)).toEqual({
      allowed: false,
      reason: "SESSION_NOT_FOUND"
    });

    expect(await store.activate(value, "STRICT", id)).toEqual({
      allowed: false,
      reason: "SESSION_NOT_FOUND"
    });

    expect(await store.completeAttempt(binding, finished)).toBe("UNCHANGED");

    expect((await events(id)).filter((event) => event === "SESSION_COMPLETED")).toHaveLength(1);
  });
});
