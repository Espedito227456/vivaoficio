// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadMatchingWorkerConfig } from "../../scripts/matching-worker-config.mjs";

const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");
const original = readFileSync(
  path.join(migrationsDir, "20261209220000_matching_and_opportunities.sql"),
  "utf8"
);
const corrective = readFileSync(
  path.join(migrationsDir, "20261215193000_matching_hardening.sql"),
  "utf8"
);
const worker = readFileSync(
  path.resolve(process.cwd(), "scripts/matching-worker.mjs"),
  "utf8"
);

describe.each([
  ["original corrigida", original],
  ["corretiva idempotente", corrective]
])("matching migration (%s)", (_name, rawMigration) => {
  const migration = rawMigration
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");
  it("nao usa status fora do enum nem indice em coluna inexistente", () => {
    expect(migration).not.toContain("'matched'");
    expect(migration).not.toMatch(/opportunity_matches\s*\(\s*category_id/);
    expect(migration).not.toContain("idx_opportunity_matches_category_status");
  });

  it("preco vem exclusivamente de credit_pricing_rules, sem formula", () => {
    expect(migration).toContain("from public.credit_pricing_rules");
    expect(migration).not.toMatch(/2\s*\+\s*floor/);
    expect(migration).not.toContain("distance / 5000");
    // Sem regra aplicavel, retorna zero sem inserir.
    expect(migration).toContain("if v_credits_cost is null then");
  });

  it("elegibilidade: ativo, rejeitado excluido, categoria, area e distancia real", () => {
    expect(migration).toContain("p.role = 'professional'");
    expect(migration).toContain("p.status = 'active'");
    expect(migration).toContain("pd.verification_state <> 'rejected'");
    expect(migration).toContain("area.active");
    expect(migration).toContain("extensions.st_dwithin(area.center, v_location");
    expect(migration).toContain("extensions.st_distance(area.center, v_location)");
    expect(migration).not.toContain("ST_Distance(");
  });

  it("verificados primeiro e limite padrao de 5 validado", () => {
    expect(migration).toContain(
      "case when e.verification_state = 'verified' then 0 else 1 end"
    );
    expect(migration).toContain("p_max_professionals integer default 5");
    expect(migration).toContain("p_max_professionals > 100");
    expect(migration).toContain("limit p_max_professionals");
  });

  it("idempotente e nunca ressuscita matches existentes", () => {
    expect(migration).toContain("pg_advisory_xact_lock");
    expect(migration).toContain(
      "on conflict (request_id, professional_profile_id) do nothing"
    );
    expect(migration).not.toMatch(/delete\s+from\s+public\.opportunity_matches/i);
    expect(migration).toContain("set status = 'expired'");
    expect(migration).toContain("m.status = 'offered'");
  });

  it("funcoes de escrita nao sao STABLE e so service_role executa", () => {
    expect(migration).not.toMatch(/\bstable\b/i);
    for (const fn of [
      "generate_opportunity_matches(uuid, integer)",
      "expire_opportunity_matches()",
      "process_matching_outbox(integer, integer)",
      "sweep_open_requests_for_matching(integer, integer)"
    ]) {
      expect(migration).toContain(
        `revoke all on function public.${fn}\n  from public, anon, authenticated;`
      );
      expect(migration).toContain(
        `grant execute on function public.${fn}\n  to service_role;`
      );
    }
    expect(migration).not.toMatch(/grant execute on public\./i);
    expect(migration).not.toMatch(/to authenticated;/);
  });

  it("remove funcoes inseguras/duplicadas da versao antiga", () => {
    expect(migration).toContain(
      "drop function if exists public.distribute_opportunities(uuid, integer);"
    );
    expect(migration).toContain(
      "drop function if exists public.match_service_requests(integer, uuid);"
    );
    expect(migration).toContain(
      "drop function if exists public.calculate_professional_distance(uuid, uuid);"
    );
    expect(migration).toContain(
      "drop function if exists public.generate_opportunity_matches(integer);"
    );
  });

  it("outbox com SKIP LOCKED, tentativas, backoff e recuperacao de presos", () => {
    expect(migration).toContain("e.event_type = 'request.published'");
    expect(migration).toContain("for update skip locked");
    expect(migration).toContain("e.status = 'processing'");
    expect(migration).toContain("interval '10 minutes'");
    expect(migration).toContain("v_attempts >= 5");
    expect(migration).toContain("power(2, v_attempts)");
    expect(migration).toContain("status = 'failed'");
    expect(migration).toContain("status = 'done'");
    // attempts gravado no claim E nos dois updates do handler de excecao
    // (retry e failed): sem isso o rollback da subtransacao apagaria a
    // tentativa, o backoff nao cresceria e o teto nunca seria atingido.
    expect(migration.match(/attempts = v_attempts/g)).toHaveLength(3);
  });
});

describe("proposal insert policy fix migration", () => {
  const rawFix = readFileSync(
    path.join(migrationsDir, "20261215194500_proposal_insert_policy_fix.sql"),
    "utf8"
  );
  const fix = rawFix
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");

  it("funcao estreita security definer com search_path seguro e guarda de sessao", () => {
    expect(fix).toContain(
      "create or replace function public.can_professional_propose("
    );
    expect(fix).toContain("security definer");
    expect(fix).toContain("set search_path = ''");
    // So responde para o proprio profile da sessao: sem enumeracao alheia.
    expect(fix).toContain(
      "p_professional_profile_id = public.current_profile_id()"
    );
    expect(fix).toContain("from public.contact_unlocks u");
    expect(fix).toContain("r.status = 'open'");
    expect(fix).toContain("r.expires_at > now()");
  });

  it("permissoes minimas: revoke de public/anon, grant so a authenticated", () => {
    expect(fix).toContain(
      "revoke all on function public.can_professional_propose(uuid, uuid)"
    );
    expect(fix).toContain("from public, anon;");
    expect(fix).toContain(
      "grant execute on function public.can_professional_propose(uuid, uuid)"
    );
    expect(fix).toContain("to authenticated;");
    expect(fix).not.toContain("to anon");
    expect(fix).not.toContain("to public");
  });

  it("policy recriada sem EXISTS direto em service_requests", () => {
    expect(fix).toContain(
      "drop policy if exists proposals_unlocked_professional_insert"
    );
    expect(fix).toContain(
      "create policy proposals_unlocked_professional_insert on public.proposals"
    );
    expect(fix).toContain(
      "public.can_professional_propose(request_id, professional_profile_id)"
    );
    expect(fix).toContain(
      "professional_profile_id = (select public.current_profile_id())"
    );
    expect(fix).toContain("status = 'sent'");
    // A policy em si nao pode voltar a consultar service_requests sob RLS.
    const policyBlock = fix.slice(
      fix.indexOf("create policy proposals_unlocked_professional_insert")
    );
    expect(policyBlock).not.toContain("service_requests");
    expect(policyBlock).not.toContain("exists");
  });
});

describe("matching worker config", () => {
  const baseEnv = {
    SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_SERVICE_ROLE_KEY: "synthetic-service-role-key"
  };

  it("limite padrao e 5 profissionais por pedido", () => {
    const config = loadMatchingWorkerConfig({ ...baseEnv });
    expect(config.maxProfessionalsPerRequest).toBe(5);
    expect(config.batchSize).toBe(50);
  });

  it("aceita limite configurado e rejeita valores invalidos", () => {
    expect(
      loadMatchingWorkerConfig({
        ...baseEnv,
        MATCHING_MAX_PROFESSIONALS_PER_REQUEST: "8"
      }).maxProfessionalsPerRequest
    ).toBe(8);
    for (const invalid of ["0", "101", "-1", "abc", "2.5"]) {
      expect(() =>
        loadMatchingWorkerConfig({
          ...baseEnv,
          MATCHING_MAX_PROFESSIONALS_PER_REQUEST: invalid
        })
      ).toThrow(/MATCHING_MAX_PROFESSIONALS_PER_REQUEST/);
    }
  });

  it("exige URL e chave do ambiente, sem embutir segredo", () => {
    expect(() => loadMatchingWorkerConfig({})).toThrow(/SUPABASE_URL/);
    expect(() =>
      loadMatchingWorkerConfig({ SUPABASE_URL: baseEnv.SUPABASE_URL })
    ).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
    expect(worker).not.toContain("synthetic-service-role-key");
    expect(worker).not.toMatch(/service_role_key\s*=\s*["']/i);
  });

  it("worker chama expiracao, outbox e sweep nessa ordem", () => {
    const expireAt = worker.indexOf("expire_opportunity_matches");
    const outboxAt = worker.indexOf("process_matching_outbox");
    const sweepAt = worker.indexOf("sweep_open_requests_for_matching");
    expect(expireAt).toBeGreaterThan(-1);
    expect(outboxAt).toBeGreaterThan(expireAt);
    expect(sweepAt).toBeGreaterThan(outboxAt);
  });
});
