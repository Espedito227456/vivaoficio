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
const catalogCityId = "33333333-3333-4333-8333-333333333333";

function mockBrasilApi(byCep: Record<string, unknown>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const cep = url.split("/").pop() ?? "";
      const payload = byCep[cep];
      if (payload === undefined) return new Response(null, { status: 404 });
      if (payload instanceof Response) return payload;
      return Response.json(payload);
    })
  );
}

function spPayload(cep: string) {
  return {
    cep, state: "SP", city: "São Paulo", neighborhood: "Bela Vista",
    location: { coordinates: { longitude: "-46.6559", latitude: "-23.5614" } }
  };
}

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
      if (table === "cities") {
        const chain = {
          select: () => chain,
          eq: () => chain,
          limit: async () => ({
            data: [
              { id: catalogCityId, name: "Sao Paulo", state_code: "SP" },
              { id: "77777777-7777-4777-8777-777777777777", name: "Campinas", state_code: "SP" }
            ],
            error: null
          })
        };
        return chain;
      }
      // The route must never touch the rate-limit logs directly;
      // enforcement happens in the database trigger.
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

function makeRequest(overrides: Record<string, unknown> = {}) {
  return new Request("http://localhost/api/service-requests", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      categoryId: "11111111-1111-4111-8111-111111111111",
      description: "Preciso de um encanador para consertar um vazamento.",
      requestedTimeframe: "within_7_days",
      postalCode: "01310-100",
      locationSource: "cep",
      ...overrides
    })
  });
}

describe("create service request API rate limiting", () => {
  beforeEach(() => {
    rpcError = null;
    rpcCalls = [];
    installSupabaseMocks();
    mockBrasilApi({ "01310100": spPayload("01310100") });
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
  it("resolves catalog city and coordinates on the server, ignoring forged client values", async () => {
    const response = await POST(
      makeRequest({
        cityId: "99999999-9999-4999-8999-999999999999",
        latitude: 0.5,
        longitude: 0.5
      })
    );
    expect(response.status).toBe(201);
    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0].params.p_city_id).toBe(catalogCityId);
    expect(rpcCalls[0].params.p_latitude).toBe(-23.5614);
    expect(rpcCalls[0].params.p_longitude).toBe(-46.6559);
  });

  it("Assis/SP 19802-640 nao catalogada: erro claro 422, sem RPC e sem cidade forjada", async () => {
    mockBrasilApi({
      "19802640": {
        cep: "19802640", state: "SP", city: "Assis", neighborhood: "Centro",
        location: { coordinates: { longitude: "-50.41", latitude: "-22.66" } }
      }
    });
    const response = await POST(makeRequest({ postalCode: "19802-640" }));
    expect(response.status).toBe(422);
    const body = await response.json();
    expect(body.code).toBe("city_not_cataloged");
    expect(body.error).toMatch(/Assis\/SP/);
    expect(body.error).toMatch(/próxima etapa do banco/i);
    expect(rpcCalls).toHaveLength(0);
  });

  it("CEP sem coordenadas no caminho CEP nao publica nem inventa ponto", async () => {
    mockBrasilApi({
      "01310999": {
        cep: "01310999", state: "SP", city: "São Paulo", neighborhood: "",
        location: { coordinates: { longitude: null, latitude: null } }
      }
    });
    const response = await POST(makeRequest({ postalCode: "01310-999" }));
    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toMatchObject({
      error: expect.stringMatching(/não tem coordenadas/i)
    });
    expect(rpcCalls).toHaveLength(0);
  });

  it("provedor de CEP fora do ar e CEP inexistente falham sem gravar", async () => {
    mockBrasilApi({ "01310888": new Response(null, { status: 503 }) });
    expect((await POST(makeRequest({ postalCode: "01310-888" }))).status).toBe(502);
    expect((await POST(makeRequest({ postalCode: "99999-999" }))).status).toBe(404);
    expect(rpcCalls).toHaveLength(0);
  });

  it("GPS coerente com o CEP publica com ponto do aparelho; incoerente e recusado", async () => {
    mockBrasilApi({ "01310777": spPayload("01310777"), "01310666": spPayload("01310666") });
    const ok = await POST(
      makeRequest({ postalCode: "01310-777", locationSource: "gps", latitude: -23.57, longitude: -46.66 })
    );
    expect(ok.status).toBe(201);
    expect(rpcCalls[0].params.p_latitude).toBe(-23.57);

    rpcCalls = [];
    const incoherent = await POST(
      makeRequest({ postalCode: "01310-666", locationSource: "gps", latitude: -22.66, longitude: -50.41 })
    );
    expect(incoherent.status).toBe(422);
    await expect(incoherent.json()).resolves.toMatchObject({
      error: expect.stringMatching(/não confere com o CEP/i)
    });
    expect(rpcCalls).toHaveLength(0);
  });
});
