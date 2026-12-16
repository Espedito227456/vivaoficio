// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Guarda estrutural da migration da Etapa 1. O comportamento real
// (RLS positivo/negativo) e provado no Postgres local descartavel; aqui
// garantimos que o arquivo continua aditivo e com as protecoes pedidas.
const migration = readFileSync(
  path.join(
    process.cwd(),
    "supabase/migrations/20261215223000_dual_account_foundation.sql"
  ),
  "utf8"
);

describe("dual account foundation migration", () => {
  it("is additive: no drop table/column, no delete, role stays dormant", () => {
    expect(migration).not.toMatch(/drop\s+table/i);
    expect(migration).not.toMatch(/drop\s+column/i);
    expect(migration).not.toMatch(/delete\s+from/i);
    expect(migration).toContain("add column is_admin boolean not null default false");
    expect(migration).toContain("where role = 'admin'");
  });

  it("never lets a user grant admin or self-verify", () => {
    expect(migration).toContain("protect_profile_privileges");
    expect(migration).toContain("new.is_admin is distinct from old.is_admin");
    expect(migration).toContain("protect_professional_verification");
    expect(migration).toContain("new.verification_state <> 'pending'");
    expect(migration).toContain("grant insert (profile_id, business_name, bio)");
    expect(migration).toContain("verification_state = 'pending'");
  });

  it("ignores account_type at signup and creates no professional profile", () => {
    const trigger = migration.slice(
      migration.indexOf("create or replace function public.handle_new_auth_user"),
      migration.indexOf("create or replace function public.protect_profile_privileges")
    );
    expect(trigger).not.toContain("account_type");
    expect(trigger).not.toContain("insert into public.professional_details");
    expect(trigger).toContain("is_admin");
  });

  it("swaps exclusive-role predicates for dual-account predicates", () => {
    expect(migration).not.toContain("p.role = 'professional'");
    expect(migration).not.toContain("p.role = 'customer'");
    expect(migration).toContain("public.is_active_professional");
    expect(migration).toContain("join public.professional_details pd");
    expect(migration).toContain("activate_professional");
  });
});
