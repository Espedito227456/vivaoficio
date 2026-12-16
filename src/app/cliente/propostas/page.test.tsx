import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn(async () => ({ error: null }));
const rows = [
  {
    id: "p1",
    price_minor: 15000,
    currency: "BRL",
    message: "Faço em dois dias, material incluso.",
    status: "sent",
    created_at: "2026-12-16T10:00:00Z",
    professional_details: {
      business_name: "Oficina Central",
      bio: "Reparos residenciais.",
      verification_state: "verified"
    }
  }
];

vi.mock("@/lib/supabase/client", () => ({
  useSupabase: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    rpc,
    from: () => ({
      select: () => ({
        eq: () => ({
          order: async () => ({ data: rows, error: null })
        })
      }),
      update: () => ({ eq: async () => ({ error: null }) })
    })
  })
}));

import PropostasPage from "./page";

afterEach(() => {
  cleanup();
  rpc.mockClear();
});

describe("propostas recebidas", () => {
  it("exibe preco em reais (centavos convertidos), status em portugues e selo verificado", async () => {
    render(<PropostasPage />);
    expect(await screen.findByText(/R\$\s?150,00/)).toBeInTheDocument();
    expect(screen.queryByText(/15\.000/)).not.toBeInTheDocument();
    expect(screen.getByText("Aguardando sua decisão")).toBeInTheDocument();
    expect(screen.queryByText(/Status: sent/)).not.toBeInTheDocument();
    expect(screen.getByText("Verificado")).toBeInTheDocument();
  });

  it("aceitar pede confirmacao e da feedback na tela, sem alert", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => undefined);
    render(<PropostasPage />);
    fireEvent.click(await screen.findByRole("button", { name: /aceitar proposta/i }));
    expect(screen.getByText(/deixam de valer/i)).toBeInTheDocument();
    expect(rpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /sim, aceitar/i }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("choose_proposal", { p_proposal_id: "p1" }));
    expect(await screen.findByText(/proposta de oficina central aceita/i)).toBeInTheDocument();
    expect(alertSpy).not.toHaveBeenCalled();
    alertSpy.mockRestore();
  });
});
