import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ScreenView } from "@/components/screens/screen-view";
import { RequestDraftProvider } from "@/components/providers/request-draft-provider";
import { getScreen } from "@/lib/screens";

vi.mock("next/navigation", () => ({
  usePathname: () => "/cliente/pedidos",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() })
}));

afterEach(() => cleanup());

describe("telas demo dentro da casca unica", () => {
  it("sem casca antiga, sem banner de painel e sem codigo interno da tela", () => {
    const demo = getScreen("/cliente/pedidos");
    expect(demo).toBeDefined();
    render(
      <RequestDraftProvider>
        <ScreenView screen={demo!} />
      </RequestDraftProvider>
    );
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getAllByText("Demonstração").length).toBeGreaterThan(0);
    expect(
      screen.getByText(/ainda está em demonstração e não grava dados/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(demo!.id)).not.toBeInTheDocument();
    expect(screen.queryByText(/ambientes de demonstração/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/backend em desenvolvimento/i)).not.toBeInTheDocument();
  });
});
