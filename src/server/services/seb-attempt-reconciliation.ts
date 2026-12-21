import type { ClassicQuizAttempt } from "./canvas-exam-attempt.js";
import type { SebExamSessionRecord } from "../data/postgres/seb-exam-session-store.js";

// Never associate an attempt that predates the exclusive Canvas handoff.
export function matchesReservation(row: SebExamSessionRecord, evidence: ClassicQuizAttempt): boolean {
  return (
    (row.status === "ACTIVE" || row.status === "DISCONNECTED") &&
    row.started_at !== null &&
    evidence.startedAt >= row.started_at &&
    ((row.canvas_submission_id === null && row.canvas_attempt === null) ||
      (row.canvas_submission_id === evidence.submissionId && row.canvas_attempt === evidence.attempt))
  );
}

export function permitsNextAttempt(evidence: ClassicQuizAttempt): boolean {
  return (
    evidence.finishedAt !== null &&
    ["complete", "graded", "pending_review"].includes(evidence.state) &&
    evidence.attemptsLeft !== null &&
    (evidence.attemptsLeft === -1 || evidence.attemptsLeft > 0)
  );
}
