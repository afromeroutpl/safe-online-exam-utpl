export interface ClassicQuizAttempt {
  submissionId: string;
  attempt: number;
  startedAt: Date;
  finishedAt: Date | null;
  attemptsLeft: number | null;
  state: string;
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function id(value: unknown): string | null {
  if (typeof value === "number" && !Number.isSafeInteger(value)) return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  return /^[1-9][0-9]*$/u.test(String(value)) ? String(value) : null;
}

function date(value: unknown): Date | null {
  if (typeof value !== "string" || !/(?:Z|[+-][0-9]{2}:[0-9]{2})$/u.test(value)) return null;
  const result = new Date(value);
  return Number.isFinite(result.getTime()) ? result : null;
}

export function parseClassicQuizAttempt(response: unknown, userId: string, quizId: string): ClassicQuizAttempt | null {
  const envelope = record(response);
  const submissions = envelope?.quiz_submissions;
  if (!Array.isArray(submissions) || submissions.length !== 1) return null;
  const row = record(submissions[0]);
  if (!row || id(row.user_id) !== userId || id(row.quiz_id) !== quizId) return null;
  const submissionId = id(row.id);
  const attempt = row.attempt;
  const startedAt = date(row.started_at);
  if (
    !submissionId ||
    typeof attempt !== "number" ||
    !Number.isInteger(attempt) ||
    attempt < 1 ||
    attempt > 2147483647 ||
    !startedAt ||
    typeof row.workflow_state !== "string"
  )
    return null;
  const finishedAt = date(row.finished_at);
  if (row.finished_at != null && !finishedAt) return null;
  if (finishedAt && (finishedAt < startedAt || finishedAt.getTime() > Date.now())) return null;
  const left = row.attempts_left;
  return {
    submissionId,
    attempt,
    startedAt,
    finishedAt,
    state: row.workflow_state,
    attemptsLeft: typeof left === "number" && Number.isSafeInteger(left) && left >= -1 ? left : null
  };
}
