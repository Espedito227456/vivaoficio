import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PublishFunnel } from "@/components/publish/publish-funnel";

const categories = [
  { id: "11111111-1111-4111-8111-111111111111", name: "Casa e reparos", slug: "casa-reparos", description: "Manutenção residencial." },
  { id: "22222222-2222-4222-8222-222222222222", name: "Aulas", slug: "aulas", description: null }
];
const cities = [{ id: "33333333-3333-4333-8333-333333333333", name: "Assis", state_code: "SP" }];

function mockGeolocation() {
  Object.defineProperty(window.navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition: (success: PositionCallback) =>
        success({
          coords: { latitude: -22.66, longitude: -50.41 }
        } as GeolocationPosition)
    }
  });
}

async function walkToReview() {
  fireEvent.click(screen.getByRole("radio", { name: /casa e reparos/i }));
  fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
  fireEvent.change(screen.getByLabelText(/descreva com suas palavras/i), {
    target: { value: "Vazamento embaixo da pia da cozinha desde ontem." }
  });
  fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
  fireEvent.click(screen.getByRole("radio", { name: /o quanto antes/i }));
  fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
  fireEvent.click(screen.getByRole("radio", { name: /^casa$/i }));
  fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
  fireEvent.click(screen.getByRole("radio", { name: /usar localização do aparelho/i }));
  fireEvent.click(screen.getByRole("radio", { name: /assis\/sp/i }));
  fireEvent.change(screen.getByLabelText(/cep do local/i), {
    target: { value: "19800-000" }
  });
  fireEvent.change(screen.getByLabelText(/bairro/i), {
    target: { value: "Centro" }
  });
  fireEvent.click(screen.getByRole("button", { name: /usar minha localização/i }));
  await screen.findByText(/coordenadas prontas/i);
  fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
  fireEvent.click(screen.getByRole("button", { name: /pular fotos/i }));
  expect(
    screen.getByRole("heading", { name: /confira antes de publicar/i })
  ).toBeInTheDocument();
}

beforeEach(() => {
  window.sessionStorage.clear();
  mockGeolocation();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("funil real de publicacao", () => {
  it("uma pergunta por tela, valida, volta sem perder respostas", async () => {
    render(
      <PublishFunnel
        categories={categories}
        cities={cities}
        initialCategorySlug={null}
        isAuthenticated
      />
    );
    expect(screen.getByRole("heading", { name: /o que você precisa/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/escolha uma categoria/i);

    fireEvent.click(screen.getByRole("radio", { name: /aulas/i }));
    fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
    fireEvent.change(screen.getByLabelText(/descreva/i), {
      target: { value: "Aula de matemática para o ensino médio." }
    });
    fireEvent.click(screen.getByRole("button", { name: /voltar/i }));
    expect(screen.getByRole("radio", { name: /aulas/i })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
    expect(screen.getByLabelText(/descreva/i)).toHaveValue(
      "Aula de matemática para o ensino médio."
    );
  });

  it("publica pela API real com payload do contrato e so confirma apos o servidor", async () => {
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () =>
      Response.json({ id: "44444444-4444-4444-8444-444444444444", status: "open" }, { status: 201 })
    );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <PublishFunnel
        categories={categories}
        cities={cities}
        initialCategorySlug="casa-reparos"
        isAuthenticated
      />
    );
    await walkToReview();
    fireEvent.click(screen.getByRole("button", { name: /publicar pedido grátis/i }));
    await screen.findByRole("heading", { name: /pedido publicado/i });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/service-requests",
      expect.objectContaining({ method: "POST" })
    );
    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(body).toEqual({
      categoryId: categories[0].id,
      cityId: cities[0].id,
      description: "Vazamento embaixo da pia da cozinha desde ontem.",
      requestedTimeframe: "urgent",
      serviceContext: "Casa",
      postalCode: "19800-000",
      latitude: -22.66,
      longitude: -50.41,
      neighborhood: "Centro"
    });
  });

  it("erro do servidor nao vira sucesso e mantem a revisao", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: "Limite de solicitações excedido." }, { status: 429 })
      )
    );
    render(
      <PublishFunnel
        categories={categories}
        cities={cities}
        initialCategorySlug={null}
        isAuthenticated
      />
    );
    await walkToReview();
    fireEvent.click(screen.getByRole("button", { name: /publicar pedido grátis/i }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/limite de solicitações/i)
    );
    expect(screen.queryByText(/pedido publicado/i)).not.toBeInTheDocument();
  });

  it("deslogado comeca o funil e so entra na hora de publicar", async () => {
    render(
      <PublishFunnel
        categories={categories}
        cities={cities}
        initialCategorySlug={null}
        isAuthenticated={false}
      />
    );
    await walkToReview();
    expect(screen.getByText(/falta só entrar na sua conta/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^entrar$/i })).toHaveAttribute("href", "/entrar");
    expect(screen.getByRole("link", { name: /criar conta/i })).toHaveAttribute("href", "/criar-conta");
    // Rascunho guardado na sessao para voltar a revisao apos o login.
    expect(window.sessionStorage.getItem("vivaoficio-publish-draft")).toContain("Vazamento");
  });
});

describe("localizacao GPS opcional ou CEP", () => {
  async function walkToLocation() {
    fireEvent.click(screen.getByRole("radio", { name: /casa e reparos/i }));
    fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
    fireEvent.change(screen.getByLabelText(/descreva com suas palavras/i), {
      target: { value: "Vazamento embaixo da pia da cozinha desde ontem." }
    });
    fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
    fireEvent.click(screen.getByRole("radio", { name: /o quanto antes/i }));
    fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
    fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
  }

  it("CEP com coordenadas dispensa GPS, confere cidade e preenche bairro", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.startsWith("/api/cep/")) {
        return Response.json({
          cep: "19800000", city: "Assis", state: "SP", neighborhood: "Centro",
          latitude: -22.66, longitude: -50.41
        });
      }
      return Response.json({ id: "44444444-4444-4444-8444-444444444444" }, { status: 201 });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<PublishFunnel categories={categories} cities={cities} initialCategorySlug={null} isAuthenticated />);
    await walkToLocation();
    fireEvent.click(screen.getByRole("radio", { name: /informar meu cep/i }));
    fireEvent.change(screen.getByLabelText(/cep do local/i), { target: { value: "19800-000" } });
    fireEvent.click(screen.getByRole("button", { name: /buscar cep/i }));
    await screen.findByText(/cep localizado: assis\/sp/i);
    expect(screen.getByLabelText(/bairro/i)).toHaveValue("Centro");
    expect(screen.getByRole("radio", { name: /assis\/sp/i })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
    fireEvent.click(screen.getByRole("button", { name: /pular fotos/i }));
    fireEvent.click(screen.getByRole("button", { name: /publicar pedido grátis/i }));
    await screen.findByRole("heading", { name: /pedido publicado/i });
    const publishCall = fetchMock.mock.calls.find(([url]) => url === "/api/service-requests");
    expect(publishCall).toBeTruthy();
  });

  it("CEP sem coordenadas nao avanca e oferece GPS, preservando respostas", async () => {
    vi.stubGlobal("fetch", vi.fn(async () =>
      Response.json({ cep: "19800000", city: "Assis", state: "SP", neighborhood: "Centro", latitude: null, longitude: null })
    ));
    render(<PublishFunnel categories={categories} cities={cities} initialCategorySlug={null} isAuthenticated />);
    await walkToLocation();
    fireEvent.click(screen.getByRole("radio", { name: /informar meu cep/i }));
    fireEvent.change(screen.getByLabelText(/cep do local/i), { target: { value: "19800-000" } });
    fireEvent.click(screen.getByRole("button", { name: /buscar cep/i }));
    await screen.findByText(/não tem coordenadas/i);
    fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/escolha usar sua localização ou informar o cep/i);
    // Volta e as respostas anteriores seguem la.
    fireEvent.click(screen.getByRole("button", { name: /voltar/i }));
    fireEvent.click(screen.getByRole("button", { name: /voltar/i }));
    fireEvent.click(screen.getByRole("button", { name: /voltar/i }));
    expect(screen.getByLabelText(/descreva/i)).toHaveValue("Vazamento embaixo da pia da cozinha desde ontem.");
  });

  it("permissao de GPS negada explica e aponta o CEP; indisponivel idem", async () => {
    Object.defineProperty(window.navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (_ok: PositionCallback, fail: PositionErrorCallback) =>
          fail({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError)
      }
    });
    render(<PublishFunnel categories={categories} cities={cities} initialCategorySlug={null} isAuthenticated />);
    await walkToLocation();
    fireEvent.click(screen.getByRole("radio", { name: /usar localização do aparelho/i }));
    fireEvent.click(screen.getByRole("button", { name: /usar minha localização/i }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/permissão de localização foi negada/i)
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/informar seu cep/i);
  });
});
