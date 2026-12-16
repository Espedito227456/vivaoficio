// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  serverClient: null as unknown
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(() => mocks.serverClient)
}));

import * as opportunitiesRoute from "@/app/api/pro/opportunities/route";
import { POST as unlockPost } from "@/app/api/pro/opportunities/[id]/unlock/route";

const matchId = "11111111-1111-4111-8111-111111111111";
const requestId = "22222222-2222-4222-8222-222222222222";
const unlockId = "33333333-3333-4333-8333-333333333333";
const profileId = "44444444-4444-4444-8444-444444444444";
const userId = "55555555-5555-4555-8555-555555555555";

let state: {
  rpcCalls: Array<{ name: string; params: Record<string, unknown> }>;
  contactError: { message: string } | null;
  contactUnlockMissing: boolean;
};

function installSupabaseMocks() {
  mocks.serverClient = {
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: { id: userId } },
        error: null
      }))
    },
    from: vi.fn((table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: profileId, display_name: "Pessoa", is_admin: false, status: "active" },
                error: null
              })
            })
          })
        };
      }
      if (table === "professional_details") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { profile_id: profileId }, error: null })
            })
          })
        };
      }
      if (table === "contact_unlocks") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: state.contactUnlockMissing ? null : { request_id: requestId },
                error: null
              })
            })
          })
        };
      }
      throw new Error(`Unexpected table ${table}`);
    }),
    rpc: vi.fn(async (name: string, params: Record<string, unknown>) => {
      state.rpcCalls.push({ name, params });
      if (name === "unlock_opportunity") {
        // A RPC é idempotente no banco: repetir a chamada para o mesmo match
        // retorna o desbloqueio existente, sem novo débito no ledger.
        return {
          data: [{ contact_unlock_id: unlockId, remaining_credits: 8 }],
          error: null
        };
      }
      if (name === "get_unlocked_customer_contact") {
        return {
          data: state.contactError
            ? null
            : [{ display_name: "Cliente", email: "cliente@example.com", phone_e164: "+5511999999999" }],
          error: state.contactError
        };
      }
      throw new Error(`Unexpected RPC ${name}`);
    })
  };
}

function invokeUnlock() {
  return unlockPost(
    new Request(`http://localhost/api/pro/opportunities/${matchId}/unlock`, { method: "POST" }),
    { params: Promise.resolve({ id: matchId }) }
  );
}

describe("opportunity unlock flows", () => {
  beforeEach(() => {
    state = { rpcCalls: [], contactError: null, contactUnlockMissing: false };
    installSupabaseMocks();
  });

  it("does not export a POST handler on the opportunities collection route", () => {
    // Sem handler POST exportado, o Next responde 405 e nenhuma cobrança é
    // executada nesse caminho; o único fluxo de desbloqueio é o oficial.
    expect("POST" in opportunitiesRoute).toBe(false);
    expect(typeof opportunitiesRoute.GET).toBe("function");
  });

  it("unlocks through the official route and returns unlock, balance and contact", async () => {
    const response = await invokeUnlock();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      unlockId,
      remainingCredits: 8,
      contact: {
        display_name: "Cliente",
        email: "cliente@example.com",
        phone_e164: "+5511999999999"
      }
    });
    expect(state.rpcCalls).toEqual([
      { name: "unlock_opportunity", params: { p_match_id: matchId } },
      { name: "get_unlocked_customer_contact", params: { p_request_id: requestId } }
    ]);
  });

  it("repeating the official unlock returns the same unlock without a second charge", async () => {
    const first = await invokeUnlock();
    const second = await invokeUnlock();

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const firstBody = await first.json();
    const secondBody = await second.json();
    expect(secondBody.unlockId).toBe(firstBody.unlockId);
    expect(secondBody.remainingCredits).toBe(firstBody.remainingCredits);

    const unlockCalls = state.rpcCalls.filter((call) => call.name === "unlock_opportunity");
    expect(unlockCalls).toHaveLength(2);
    expect(unlockCalls.every((call) => call.params.p_match_id === matchId)).toBe(true);
  });

  it("reports that the unlock was registered when the contact cannot be loaded", async () => {
    state.contactError = { message: "contact unavailable" };
    installSupabaseMocks();

    const response = await invokeUnlock();

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error).toContain("O desbloqueio foi registrado");
  });

  it("frontend uses only the official unlock endpoint, never the RPC directly", () => {
    const page = readFileSync(
      path.resolve(process.cwd(), "src/app/profissional/oportunidades/page.tsx"),
      "utf8"
    );

    expect(page).not.toContain('rpc("unlock_opportunity"');
    expect(page).toContain("/api/pro/opportunities/${matchId}/unlock");
  });
});
