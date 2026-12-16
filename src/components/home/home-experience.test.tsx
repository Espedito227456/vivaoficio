import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HomeExperience } from "@/components/home/home-experience";

afterEach(() => cleanup());

const categories = [
  { id: "1", name: "Casa e reparos", slug: "casa-reparos", description: "Manutenção residencial." },
  { id: "2", name: "Aulas", slug: "aulas", description: "Apoio para objetivos." },
  { id: "3", name: "Tecnologia", slug: "tecnologia", description: null },
  { id: "4", name: "Eventos", slug: "eventos", description: null },
  { id: "5", name: "Design", slug: "design", description: null }
];

describe("nova Home", () => {
  it("mostra titulo, categorias reais e vazio honesto de profissionais", () => {
    render(
      <HomeExperience
        categories={categories}
        cities={[{ id: "c1", name: "Assis", state_code: "SP" }]}
        firstName="Espedito"
        isAuthenticated
      />
    );
    expect(screen.getByText("Oi, Espedito")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /o que você precisa resolver hoje/i })
    ).toBeInTheDocument();
    for (const category of categories) {
      expect(screen.getByRole("link", { name: category.name })).toHaveAttribute("href", `/pedido/novo?categoria=${category.slug}`);
    }
    expect(screen.getByText("Profissionais perto de você")).toBeInTheDocument();
    expect(screen.getByText("O catálogo está a caminho")).toBeInTheDocument();
    expect(screen.queryByText(/★/)).not.toBeInTheDocument();
    expect(screen.getByText(/uma pergunta por vez/i)).toBeInTheDocument();
  });

  it("busca filtra categorias reais e nao simula resultado", () => {
    render(
      <HomeExperience categories={categories} cities={[]} firstName={null} isAuthenticated={false} />
    );
    fireEvent.change(screen.getByLabelText("Buscar serviços"), {
      target: { value: "aulas" }
    });
    fireEvent.click(screen.getByRole("button", { name: /buscar/i }));
    expect(screen.getByText(/categorias para/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /pedir/i })).toHaveAttribute("href", "/pedido/novo?categoria=aulas");

    fireEvent.change(screen.getByLabelText("Buscar serviços"), {
      target: { value: "encanador" }
    });
    fireEvent.click(screen.getByRole("button", { name: /buscar/i }));
    expect(screen.getByText(/nenhuma categoria/i)).toBeInTheDocument();
  });

  it("chip popular busca a categoria real e limpar restaura a home", () => {
    render(
      <HomeExperience categories={categories} cities={[]} firstName={null} isAuthenticated={false} />
    );
    fireEvent.click(screen.getByRole("button", { name: "Aulas" }));
    expect(screen.getByText(/categorias para/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /limpar busca/i }));
    expect(screen.queryByText(/categorias para/i)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /como funciona/i })).toBeInTheDocument();
  });

  it("sem categorias do banco mostra indisponibilidade honesta", () => {
    render(
      <HomeExperience categories={[]} cities={[]} firstName={null} isAuthenticated={false} />
    );
    expect(screen.getByText(/categorias reais aparecem/i)).toBeInTheDocument();
  });
});
