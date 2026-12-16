import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { GET } from "@/app/api/cep/[cep]/route";

function call(cep: string) {
  return GET(new Request(`http://localhost/api/cep/${cep}`), {
    params: Promise.resolve({ cep })
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("rota intermediaria de CEP", () => {
  it("CEP valido com coordenadas devolve cidade, bairro e ponto, sem rua", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          cep: "19800000",
          state: "SP",
          city: "Assis",
          neighborhood: "Centro",
          street: "Rua Exemplo",
          location: { coordinates: { longitude: "-50.41", latitude: "-22.66" } }
        })
      )
    );
    const response = await call("19800-000");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({
      cep: "19800000",
      city: "Assis",
      state: "SP",
      neighborhood: "Centro",
      latitude: -22.66,
      longitude: -50.41
    });
    expect(body).not.toHaveProperty("street");
  });

  it("CEP valido sem coordenadas nao inventa ponto", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          cep: "19801000",
          state: "SP",
          city: "Assis",
          neighborhood: "Vila Exemplo",
          location: { coordinates: { longitude: null, latitude: null } }
        })
      )
    );
    const body = await (await call("19801000")).json();
    expect(body.latitude).toBeNull();
    expect(body.longitude).toBeNull();
    expect(body.city).toBe("Assis");
  });

  it("coordenadas fora de faixa ou 0,0 viram ausencia de coordenadas", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          cep: "19802000",
          state: "SP",
          city: "Assis",
          neighborhood: "",
          location: { coordinates: { longitude: "0", latitude: "0" } }
        })
      )
    );
    const body = await (await call("19802000")).json();
    expect(body.latitude).toBeNull();
    expect(body.longitude).toBeNull();
  });

  it("CEP invalido e recusado sem consultar o provedor", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await call("123");
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("CEP inexistente, provedor indisponivel, timeout e resposta malformada", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
    expect((await call("99999999")).status).toBe(404);

    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 503 })));
    expect((await call("19803000")).status).toBe(502);

    const timeout = new Error("timeout");
    timeout.name = "TimeoutError";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw timeout;
      })
    );
    expect((await call("19804000")).status).toBe(504);

    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ foo: "bar" })));
    expect((await call("19805000")).status).toBe(502);
  });

  it("nao registra endereco nem CEP em logs", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          cep: "19806000",
          state: "SP",
          city: "Assis",
          neighborhood: "Centro",
          street: "Rua Secreta",
          location: { coordinates: { longitude: "-50.41", latitude: "-22.66" } }
        })
      )
    );
    await call("19806000");
    expect(log).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});
