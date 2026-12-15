/**
 * Rate limiting is enforced in the database (see migration
 * 20261215190000_rate_limiting_hardening.sql): BEFORE INSERT triggers call
 * consume_rate_limit() in the same transaction as the protected write and
 * raise SQLSTATE 54000 with message "rate_limit_exceeded" when the limit is
 * reached. Routes only translate that error to HTTP 429; they never read or
 * write the logs table, and any other database failure aborts the write, so
 * the mechanism fails closed instead of open.
 */
export function isRateLimitExceededError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return (
    code === "54000" ||
    (typeof message === "string" && message.includes("rate_limit_exceeded"))
  );
}
