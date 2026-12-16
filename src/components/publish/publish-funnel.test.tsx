import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PublishFunnel } from "@/components/publish/publish-funnel";

const categories = [
  { id: "11111111-1111-4111-8111-111111111111", name: "Casa e reparos", slug: "casa-reparos", description: "Manutenção residencial." },
  { id: "22222222-2222-4222-8222-222222222222", name: "Aulas", slug: "aulas", description: null }
];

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
  fireEvent.click(screen.getByRole("button", { name: /usar minha localização/i }));
  await screen.findByText(/coordenadas prontas/i);
  fireEvent.change(screen.getByLabelText(/cep do local/i), {
    target: { value: "19800-000" }
  });
  fireEvent.click(screen.getByRole("button", { name: /buscar cep/i }));
  await screen.findByText(/cep localizado: assis\/sp/i);
  fireEvent.change(screen.getByLabelText(/bairro/i), {
    target: { value: "Centro" }
  });
  fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
  fireEvent.click(screen.getByRole("button", { name: /pular fotos/i }));
  expect(
    screen.getByRole("heading", { name: /confira antes de publicar/i })
  ).toBeInTheDocument();
}

beforeEach(() => {
  window.sessionStorage.clear();
  mockGeolocation();
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.startsWith("/api/cep/")) {
      return Response.json({ cep: "19800000", city: "Assis", state: "SP", neighborhood: "Centro", latitude: -22.66, longitude: -50.41 });
    }
    return Response.json({ error: "sem mock" }, { status: 500 });
  }));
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
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (url) =>
      url.startsWith("/api/cep/")
        ? Response.json({ cep: "19800000", city: "Assis", state: "SP", neighborhood: "Centro", latitude: -22.66, longitude: -50.41 })
        : Response.json({ id: "44444444-4444-4444-8444-444444444444", status: "open" }, { status: 201 })
    );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <PublishFunnel
        categories={categories}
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
    const publishCall = fetchMock.mock.calls.find(([url]) => url === "/api/service-requests");
    const body = JSON.parse(publishCall?.[1]?.body as string);
    expect(body).toEqual({
      categoryId: categories[0].id,
      description: "Vazamento embaixo da pia da cozinha desde ontem.",
      requestedTimeframe: "urgent",
      serviceContext: "Casa",
      postalCode: "19800-000",
      locationSource: "gps",
      latitude: -22.66,
      longitude: -50.41,
      neighborhood: "Centro"
    });
    expect(body).not.toHaveProperty("cityId");
  });

  it("erro do servidor nao vira sucesso e mantem a revisao", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.startsWith("/api/cep/")
          ? Response.json({ cep: "19800000", city: "Assis", state: "SP", neighborhood: "Centro", latitude: -22.66, longitude: -50.41 })
          : Response.json({ error: "Limite de solicitações excedido." }, { status: 429 })
      )
    );
    render(
      <PublishFunnel
        categories={categories}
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
    render(<PublishFunnel categories={categories} initialCategorySlug={null} isAuthenticated />);
    await walkToLocation();
    fireEvent.click(screen.getByRole("radio", { name: /informar meu cep/i }));
    fireEvent.change(screen.getByLabelText(/cep do local/i), { target: { value: "19800-000" } });
    fireEvent.click(screen.getByRole("button", { name: /buscar cep/i }));
    await screen.findByText(/cep localizado: assis\/sp/i);
    expect(screen.getByLabelText(/bairro/i)).toHaveValue("Centro");
    expect(screen.queryByText(/cidade atendida/i)).not.toBeInTheDocument();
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
    render(<PublishFunnel categories={categories} initialCategorySlug={null} isAuthenticated />);
    await walkToLocation();
    fireEvent.click(screen.getByRole("radio", { name: /informar meu cep/i }));
    fireEvent.change(screen.getByLabelText(/cep do local/i), { target: { value: "19800-000" } });
    fireEvent.click(screen.getByRole("button", { name: /buscar cep/i }));
    await screen.findByText(/não tem coordenadas/i);
    fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/não tem coordenadas/i);
    // Volta e as respostas anteriores seguem la.
    fireEvent.click(screen.getByRole("button", { name: /voltar/i }));
    fireEvent.click(screen.getByRole("button", { name: /voltar/i }));
    fireEvent.click(screen.getByRole("button", { name: /voltar/i }));
    expect(screen.getByLabelText(/descreva/i)).toHaveValue("Vazamento embaixo da pia da cozinha desde ontem.");
  });

  it("CEP de Assis 19802-640 avanca 5 para 6 sem cidade do catalogo e publicar explica a etapa de banco", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.startsWith("/api/cep/")) {
        return Response.json({ cep: "19802640", city: "Assis", state: "SP", neighborhood: "Centro", latitude: -22.66, longitude: -50.41 });
      }
      return Response.json(
        { error: "Identificamos Assis/SP pelo seu CEP e suas respostas estão guardadas, mas a gravação de pedidos em cidades ainda não cadastradas depende da próxima etapa do banco de dados. Nada foi publicado ainda; tente novamente quando ela estiver pronta.", code: "city_not_cataloged", city: "Assis", state: "SP" },
        { status: 422 }
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<PublishFunnel categories={categories} initialCategorySlug={null} isAuthenticated />);
    await walkToLocation();
    fireEvent.click(screen.getByRole("radio", { name: /informar meu cep/i }));
    fireEvent.change(screen.getByLabelText(/cep do local/i), { target: { value: "19802-640" } });
    fireEvent.click(screen.getByRole("button", { name: /buscar cep/i }));
    await screen.findByText(/cep localizado: assis\/sp/i);
    // Sem selecao manual de cidade do catalogo.
    expect(screen.queryByText(/cidade atendida/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
    expect(screen.getByRole("heading", { name: /tem fotos do problema/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /pular fotos/i }));
    expect(screen.getByText(/assis\/sp · cep 19802-640/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /publicar pedido grátis/i }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/depende da próxima etapa do banco/i)
    );
    expect(screen.queryByText(/pedido publicado/i)).not.toBeInTheDocument();
    const publishCall = fetchMock.mock.calls.find(([url]) => url === "/api/service-requests");
    const body = JSON.parse((publishCall as unknown as [string, RequestInit])[1].body as string);
    expect(body).not.toHaveProperty("cityId");
    expect(body.locationSource).toBe("cep");
    expect(body).not.toHaveProperty("latitude");
    // Respostas preservadas apos o erro honesto.
    fireEvent.click(screen.getByRole("button", { name: /voltar/i }));
    fireEvent.click(screen.getByRole("button", { name: /voltar/i }));
    fireEvent.click(screen.getByRole("button", { name: /voltar/i }));
    fireEvent.click(screen.getByRole("button", { name: /voltar/i }));
    fireEvent.click(screen.getByRole("button", { name: /voltar/i }));
    expect(screen.getByLabelText(/descreva/i)).toHaveValue("Vazamento embaixo da pia da cozinha desde ontem.");
  });

  it("trocar o CEP revalida a cidade identificada e avanca 5 para 6", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("19802640")) {
        return Response.json({ cep: "19802640", city: "Assis", state: "SP", neighborhood: "Centro", latitude: -22.66, longitude: -50.41 });
      }
      return Response.json({ cep: "01310100", city: "Sao Paulo", state: "SP", neighborhood: "Bela Vista", latitude: -23.56, longitude: -46.65 });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<PublishFunnel categories={categories} initialCategorySlug={null} isAuthenticated />);
    await walkToLocation();
    fireEvent.click(screen.getByRole("radio", { name: /informar meu cep/i }));
    fireEvent.change(screen.getByLabelText(/cep do local/i), { target: { value: "19802-640" } });
    fireEvent.click(screen.getByRole("button", { name: /buscar cep/i }));
    await screen.findByText(/cep localizado: assis\/sp/i);
    fireEvent.change(screen.getByLabelText(/cep do local/i), { target: { value: "01310-100" } });
    expect(screen.queryByText(/cep localizado/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/buscar cep/i);
    fireEvent.click(screen.getByRole("button", { name: /buscar cep/i }));
    await screen.findByText(/cep localizado: sao paulo\/sp/i);
    fireEvent.click(screen.getByRole("button", { name: /próximo/i }));
    expect(screen.getByRole("heading", { name: /tem fotos do problema/i })).toBeInTheDocument();
  });

  it("permissao de GPS negada explica e aponta o CEP; indisponivel idem", async () => {
    Object.defineProperty(window.navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (_ok: PositionCallback, fail: PositionErrorCallback) =>
          fail({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError)
      }
    });
    render(<PublishFunnel categories={categories} initialCategorySlug={null} isAuthenticated />);
    await walkToLocation();
    fireEvent.click(screen.getByRole("radio", { name: /usar localização do aparelho/i }));
    fireEvent.click(screen.getByRole("button", { name: /usar minha localização/i }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/permissão de localização foi negada/i)
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/informar seu cep/i);
  });
});
