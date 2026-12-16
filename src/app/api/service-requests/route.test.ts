// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  serverClient: null as unknown
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(() => mocks.serverClient)
}));

import { POST } from "@/app/api/service-requests/route";

const profileId = "22222222-2222-4222-8222-222222222222";
const userId = "55555555-5555-4555-8555-555555555555";
const createdId = "66666666-6666-4666-8666-666666666666";

let rpcError: { code?: string; message: string } | null;
let rpcCalls: Array<{ name: string; params: Record<string, unknown> }>;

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
              maybeSingle: async () => ({ data: null, error: null })
            })
          })
        };
      }
      // The route must never touch the rate-limit logs (or any other table)
      // directly; enforcement happens in the database trigger.
      throw new Error(`Unexpected table ${table}`);
    }),
    rpc: vi.fn(async (name: string, params: Record<string, unknown>) => {
      rpcCalls.push({ name, params });
      if (name === "create_service_request") {
        return { data: rpcError ? null : createdId, error: rpcError };
      }
      throw new Error(`Unexpected RPC ${name}`);
    })
  };
}

function makeRequest() {
  return new Request("http://localhost/api/service-requests", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      categoryId: "11111111-1111-4111-8111-111111111111",
      cityId: "33333333-3333-4333-8333-333333333333",
      description: "Preciso de um encanador para consertar um vazamento.",
      requestedTimeframe: "within_7_days",
      postalCode: "01310-100",
      latitude: -23.5614,
      longitude: -46.6559
    })
  });
}

describe("create service request API rate limiting", () => {
  beforeEach(() => {
    rpcError = null;
    rpcCalls = [];
    installSupabaseMocks();
  });

  it("creates the request through the RPC when under the limit", async () => {
    const response = await POST(makeRequest());

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ id: createdId, status: "open" });
    expect(rpcCalls.map((call) => call.name)).toEqual(["create_service_request"]);
  });

  it("returns 429 when the database rate limit rejects the creation", async () => {
    rpcError = { code: "54000", message: "rate_limit_exceeded" };
    installSupabaseMocks();

    const response = await POST(makeRequest());

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toEqual({
      error: "Limite de solicitações excedido. Tente novamente em alguns minutos."
    });
  });

  it("returns 429 consistently for simultaneous creations over the limit", async () => {
    rpcError = { code: "54000", message: "rate_limit_exceeded" };
    installSupabaseMocks();

    const responses = await Promise.all(
      Array.from({ length: 5 }, () => POST(makeRequest()))
    );

    expect(responses.map((response) => response.status)).toEqual([429, 429, 429, 429, 429]);
  });

  it("keeps the previous error mapping for non-rate-limit failures", async () => {
    rpcError = { code: "P0001", message: "service request fields are invalid" };
    installSupabaseMocks();

    const response = await POST(makeRequest());

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Não foi possível publicar a solicitação com os dados informados."
    });
  });
});
