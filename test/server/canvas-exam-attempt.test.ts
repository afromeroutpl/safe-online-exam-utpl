import { describe, expect, it } from "vitest";
import { parseClassicQuizAttempt } from "../../src/server/services/canvas-exam-attempt.js";

const row = {
  id: 123,
  user_id: 42,
  quiz_id: 99,
  attempt: 2,
  started_at: "2026-01-01T10:00:00Z",
  finished_at: "2026-01-01T11:00:00Z",
  workflow_state: "complete",
  attempts_left: 1
};
const parse = (value: unknown) => parseClassicQuizAttempt(value, "42", "99");
describe("learner Classic Quiz attempt evidence", () => {
  it("preserves exact attempt identity", () => {
    expect(parse({ quiz_submissions: [row] })).toMatchObject({
      submissionId: "123",
      attempt: 2,
      attemptsLeft: 1,
      state: "complete"
    });
  });
  it.each([
    { user_id: 43 },
    { quiz_id: 98 },
    { attempt: 0 },
    { finished_at: "invalid" },
    { finished_at: "2025-01-01T00:00:00Z" },
    { id: Number.MAX_SAFE_INTEGER + 1 }
  ])("rejects invalid evidence %j", (change) => {
    expect(parse({ quiz_submissions: [{ ...row, ...change }] })).toBeNull();
  });
  it("rejects ambiguous responses", () => {
    expect(parse({ quiz_submissions: [row, row] })).toBeNull();
  });
  it("preserves unfinished attempts", () => {
    expect(
      parse({ quiz_submissions: [{ ...row, finished_at: null, workflow_state: "untaken" }] })?.finishedAt
    ).toBeNull();
  });
});
