import { describe, expect, it } from "vitest";
import { matchesReservation, permitsNextAttempt } from "../../src/server/services/seb-attempt-reconciliation.js";
import type { SebExamSessionRecord } from "../../src/server/data/postgres/seb-exam-session-store.js";
import type { ClassicQuizAttempt } from "../../src/server/services/canvas-exam-attempt.js";

const row = {
  status: "ACTIVE",
  started_at: new Date("2026-01-01T10:00:00Z"),
  canvas_submission_id: null,
  canvas_attempt: null
} as SebExamSessionRecord;
const evidence: ClassicQuizAttempt = {
  submissionId: "123",
  attempt: 2,
  startedAt: new Date("2026-01-01T10:01:00Z"),
  finishedAt: new Date("2026-01-01T11:00:00Z"),
  state: "complete",
  attemptsLeft: 1
};
describe("exclusive attempt reconciliation", () => {
  it("accepts a subsequent attempt", () => expect(matchesReservation(row, evidence)).toBe(true));
  it("rejects an earlier attempt", () =>
    expect(matchesReservation(row, { ...evidence, startedAt: new Date("2026-01-01T09:00:00Z") })).toBe(false));
  it("rejects pending reservations", () =>
    expect(matchesReservation({ ...row, status: "PENDING" }, evidence)).toBe(false));
  it("rejects another bound attempt", () =>
    expect(matchesReservation({ ...row, canvas_submission_id: "123", canvas_attempt: 1 }, evidence)).toBe(false));
  it("accepts the exact bound attempt", () =>
    expect(matchesReservation({ ...row, canvas_submission_id: "123", canvas_attempt: 2 }, evidence)).toBe(true));
  it("allows remaining attempts", () => expect(permitsNextAttempt(evidence)).toBe(true));
  it("rejects unfinished attempts", () => expect(permitsNextAttempt({ ...evidence, finishedAt: null })).toBe(false));
  it("rejects exhausted attempts", () => expect(permitsNextAttempt({ ...evidence, attemptsLeft: 0 })).toBe(false));
  it("rejects unknown availability", () => expect(permitsNextAttempt({ ...evidence, attemptsLeft: null })).toBe(false));
});
