import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SiteShell } from "@/components/layout/site-shell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/cliente/propostas",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() })
}));

vi.mock("@/lib/auth/page-session", () => ({
  getPageSession: async () => ({
    context: "customer",
    profile: {
      id: "p1",
      displayName: "Espedito",
      isAdmin: false,
      status: "active",
      hasProfessionalProfile: false
    }
  })
}));

afterEach(() => cleanup());

describe("casca unica do aplicativo", () => {
  it("envolve qualquer rota com cabecalho, tema e navegacao flutuante", async () => {
    render(await SiteShell({ children: <p>Conteúdo da rota</p> }));
    expect(screen.getByText("Conteúdo da rota")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /vivaofício — início/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /usar tema/i })).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    expect(within(nav).getByRole("link", { name: /serviços/i })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(within(nav).getByRole("link", { name: /publicar pedido/i })).toHaveAttribute(
      "href",
      "/pedido/novo"
    );
  });
});
