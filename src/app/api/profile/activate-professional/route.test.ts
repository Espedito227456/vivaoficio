// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  serverClient: null as unknown
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(() => mocks.serverClient)
}));

import { POST } from "@/app/api/profile/activate-professional/route";

const profileId = "22222222-2222-4222-8222-222222222222";
const userId = "55555555-5555-4555-8555-555555555555";

let state: {
  user: { id: string } | null;
  profile: Record<string, unknown> | null;
  professional: { profile_id: string } | null;
  insertError: { code?: string; message: string } | null;
  inserts: Array<Record<string, unknown>>;
};

function installSupabaseMocks() {
  mocks.serverClient = {
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: state.user },
        error: null
      }))
    },
    from: vi.fn((table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: state.profile, error: null })
            })
          })
        };
      }
      if (table === "professional_details") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: state.professional, error: null })
            })
          }),
          insert: async (row: Record<string, unknown>) => {
            state.inserts.push(row);
            return { error: state.insertError };
          }
        };
      }
      throw new Error(`Unexpected table ${table}`);
    })
  };
}

beforeEach(() => {
  state = {
    user: { id: userId },
    profile: {
      id: profileId,
      display_name: "Pessoa Teste",
      is_admin: false,
      status: "active"
    },
    professional: null,
    insertError: null,
    inserts: []
  };
  installSupabaseMocks();
});

describe("POST /api/profile/activate-professional", () => {
  it("activates the professional profile on the same account, name from account", async () => {
    const response = await POST();
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      activated: true,
      alreadyActive: false
    });
    expect(state.inserts).toEqual([
      { profile_id: profileId, business_name: "Pessoa Teste" }
    ]);
    // Verificacao nunca e informada pelo cliente: nasce pendente no banco.
    expect(state.inserts[0]).not.toHaveProperty("verification_state");
  });

  it("is idempotent when the profile already exists", async () => {
    state.professional = { profile_id: profileId };
    installSupabaseMocks();
    const response = await POST();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      activated: false,
      alreadyActive: true
    });
    expect(state.inserts).toHaveLength(0);
  });

  it("treats a concurrent activation race as already active", async () => {
    state.insertError = { code: "23505", message: "duplicate key" };
    installSupabaseMocks();
    const response = await POST();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      activated: false,
      alreadyActive: true
    });
  });

  it("refuses anonymous and suspended accounts", async () => {
    state.user = null;
    installSupabaseMocks();
    expect((await POST()).status).toBe(401);

    state.user = { id: userId };
    state.profile = { ...state.profile, status: "suspended" };
    installSupabaseMocks();
    expect((await POST()).status).toBe(403);
    expect(state.inserts).toHaveLength(0);
  });

  it("maps the database rate limit to 429", async () => {
    state.insertError = { code: "54000", message: "rate_limit_exceeded" };
    installSupabaseMocks();
    expect((await POST()).status).toBe(429);
  });
});
