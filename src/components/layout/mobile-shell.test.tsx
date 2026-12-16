import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MobileShell } from "@/components/layout/mobile-shell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() })
}));

afterEach(() => cleanup());

describe("MobileShell — navegacao principal do redesign", () => {
  it("mostra navegacao flutuante com botao central e destinos atuais", () => {
    render(
      <MobileShell
        context="customer"
        hasProfessionalProfile={false}
        isAuthenticated
      >
        <p>Conteúdo</p>
      </MobileShell>
    );

    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "Início",
      "Conversas",
      "",
      "Serviços",
      "Perfil"
    ]);
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/",
      "/conversas/demo",
      "/pedido/novo",
      "/cliente/pedidos",
      "/cliente/configuracoes"
    ]);
    expect(links[0]).toHaveAttribute("aria-current", "page");
    expect(
      within(nav).getByRole("link", { name: "Publicar pedido" })
    ).toBeInTheDocument();
  });

  it("cabecalho tem botao de tema lua/sol acessivel", () => {
    render(
      <MobileShell
        context="customer"
        hasProfessionalProfile={false}
        isAuthenticated={false}
      >
        <p>Conteúdo</p>
      </MobileShell>
    );

    expect(
      screen.getByRole("button", { name: /usar tema (escuro|claro)/i })
    ).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    // Deslogado tambem comeca o funil real; a conta e pedida ao publicar.
    expect(
      within(nav).getByRole("link", { name: /publicar pedido/i })
    ).toHaveAttribute("href", "/pedido/novo");
  });
});
