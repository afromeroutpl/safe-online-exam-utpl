// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
  it("never creates a reservation through validation, activation or heartbeat", async () => {
    const value = input();
    const id = randomUUID();
    for (const result of [
      await store.validateExisting(value, "STRICT", id),
      await store.activate(value, "STRICT", id),
      await store.heartbeat(value, "STRICT", id)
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
  it("activates, refreshes heartbeat, disconnects and reconnects without releasing exclusivity", async () => {
    const value = input();
    const id = await reserve(value);
    expect(await store.heartbeat(value, "STRICT", id)).toMatchObject({ allowed: false });
    expect(await store.activate(value, "STRICT", id)).toMatchObject({ allowed: true });
    const active = await store.findActive(value);
    expect(active).toMatchObject({ status: "ACTIVE", started_at: expect.any(Date) });
    await db.database.query(
      "UPDATE seb_exam_sessions SET last_heartbeat_at = now() - interval '10 minutes' WHERE id = $1",
      [id]
    );
    expect(await store.heartbeat(value, "STRICT", id)).toMatchObject({ allowed: true });
    expect((await store.findActive(value))!.last_heartbeat_at.getTime()).toBeGreaterThan(Date.now() - 300_000);
    await db.database.query(
      "UPDATE seb_exam_sessions SET last_heartbeat_at = now() - interval '10 minutes' WHERE id = $1",
      [id]
    );
    expect(await store.markDisconnected(300)).toBeGreaterThanOrEqual(1);
    expect(await store.findActive(value)).toMatchObject({ status: "DISCONNECTED" });
    expect(await store.reserve({ ...value, sessionTokenHash: "b".repeat(64) }, "STRICT")).toMatchObject({
      allowed: false,
      reason: "DUPLICATE_SESSION"
    });
    expect(await store.heartbeat(value, "STRICT", id)).toMatchObject({ allowed: true });
    expect(await store.findActive(value)).toMatchObject({
      status: "ACTIVE",
      started_at: active!.started_at,
      disconnected_at: null
    });
    expect(await events(id)).toEqual([
      "SESSION_RESERVED",
      "SESSION_ACTIVATED",
      "SESSION_DISCONNECTED",
      "DUPLICATE_SESSION_DENIED",
      "SESSION_RECONNECTED"
    ]);
  });
  it("rejects a released session and permits a new reservation", async () => {
    const value = input();
    const id = await reserve(value);
    await db.database.query("UPDATE seb_exam_sessions SET status = 'RELEASED', ended_at = now() WHERE id = $1", [id]);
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
});
