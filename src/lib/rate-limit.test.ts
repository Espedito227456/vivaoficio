// @vitest-environment node

import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isRateLimitExceededError } from "@/lib/rate-limit";

const migrationPath = path.resolve(
  process.cwd(),
  "supabase/migrations/20261215190000_rate_limiting_hardening.sql"
);
const migration = readFileSync(migrationPath, "utf8");

function collectSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return collectSourceFiles(full);
    return /\.(ts|tsx)$/.test(entry) ? [full] : [];
  });
}

describe("isRateLimitExceededError", () => {
  it("recognizes the database rate-limit error by SQLSTATE and message", () => {
    expect(isRateLimitExceededError({ code: "54000", message: "rate_limit_exceeded" })).toBe(true);
    expect(isRateLimitExceededError({ code: "54000", message: "other" })).toBe(true);
    expect(isRateLimitExceededError({ message: "rate_limit_exceeded" })).toBe(true);
  });

  it("does not misclassify other failures (they keep their own mapping)", () => {
    expect(isRateLimitExceededError(null)).toBe(false);
    expect(isRateLimitExceededError(undefined)).toBe(false);
    expect(isRateLimitExceededError(new Error("boom"))).toBe(false);
    expect(isRateLimitExceededError({ code: "23505", message: "duplicate key" })).toBe(false);
    expect(isRateLimitExceededError({ code: "P0001", message: "invalid fields" })).toBe(false);
  });
});

describe("rate limiting migration", () => {
  it("locks down the logs table: RLS on, all privileges revoked, no permissive policy", () => {
    expect(migration).toContain(
      "alter table public.rate_limit_logs enable row level security;"
    );
    expect(migration).toContain(
      "revoke all on public.rate_limit_logs from public, anon, authenticated;"
    );
    // No policy may reopen access for client roles.
    expect(migration).not.toMatch(/create policy[^;]*on public\.rate_limit_logs/i);
    expect(migration).not.toMatch(/grant[^;]*on public\.rate_limit_logs[^;]*to (anon|authenticated)/i);
  });

  it("consume_rate_limit is atomic, serialized per profile+endpoint and not client-callable", () => {
    expect(migration).toContain("create or replace function public.consume_rate_limit(");
    expect(migration).toContain("security definer");
    expect(migration).toContain("set search_path = ''");
    // Transaction advisory lock keyed by profile+endpoint: concurrent
    // requests from the same user serialize (count+insert cannot race),
    // while different users/endpoints use different keys.
    expect(migration).toContain("pg_advisory_xact_lock");
    expect(migration).toContain("p_profile_id::text || ':' || p_endpoint");
    // Count and insert live in the same function/transaction, and reaching
    // the limit returns false without recording a consumption.
    const fn = migration.slice(
      migration.indexOf("create or replace function public.consume_rate_limit("),
      migration.indexOf("revoke all on function public.consume_rate_limit")
    );
    expect(fn.indexOf("pg_advisory_xact_lock")).toBeLessThan(fn.indexOf("select count(*)"));
    expect(fn.indexOf("select count(*)")).toBeLessThan(
      fn.indexOf("insert into public.rate_limit_logs")
    );
    expect(fn).toContain("if v_count >= p_limit then");
    // Invalid parameters raise instead of silently allowing (fail-closed).
    expect(fn).toContain("raise exception 'invalid rate limit parameters'");
    expect(migration).toContain(
      "revoke all on function public.consume_rate_limit(uuid, text, integer, interval)"
    );
    expect(migration).not.toMatch(
      /grant execute on function public\.consume_rate_limit[^;]*to (anon|authenticated)/i
    );
  });

  it("enforces both limits via BEFORE INSERT triggers with the original quotas", () => {
    expect(migration).toContain(
      "create trigger service_requests_rate_limit\n  before insert on public.service_requests"
    );
    expect(migration).toContain(
      "'create_service_request', 10, interval '5 minutes'"
    );
    expect(migration).toContain(
      "create trigger request_upload_reservations_rate_limit\n  before insert on public.request_upload_reservations"
    );
    expect(migration).toContain(
      "'upload_request_media', 10, interval '5 minutes'"
    );
    // Exceeding the limit aborts the protected write with a stable error.
    expect(migration.match(/raise exception 'rate_limit_exceeded' using errcode = '54000'/g))
      .toHaveLength(2);
    // Trigger functions are not client-callable either.
    expect(migration).toContain(
      "revoke all on function public.enforce_service_request_rate_limit()"
    );
    expect(migration).toContain(
      "revoke all on function public.enforce_request_media_rate_limit()"
    );
  });

  it("no application code references the logs table anymore", () => {
    const offenders = collectSourceFiles(path.resolve(process.cwd(), "src")).filter(
      (file) =>
        !file.endsWith("rate-limit.test.ts") &&
        readFileSync(file, "utf8").includes("rate_limit_logs")
    );
    expect(offenders).toEqual([]);
  });
});
