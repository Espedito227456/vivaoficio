import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const row = {
  id: "m1",
  distance_meters: 3400,
  credits_cost: 2,
  offered_at: "2026-12-16T10:00:00Z",
  service_requests: {
    description: "Trocar a torneira da cozinha.",
    service_categories: { name: "Casa e reparos" },
    cities: { name: "Assis", state_code: "SP" }
  }
};

const select = vi.fn((...args: unknown[]) => {
  void args;
  return {
    eq: () => ({
      eq: () => ({
        order: async () => ({ data: [row], error: null })
      })
    })
  };
});

vi.mock("@/lib/supabase/client", () => ({
  useSupabase: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: () => ({ select })
  })
}));

import OportunidadesPage from "./page";

afterEach(() => cleanup());

describe("oportunidades", () => {
  it("busca categoria e cidade aninhadas no pedido e exibe distancia amigavel", async () => {
    render(<OportunidadesPage />);
    expect(await screen.findByText("Casa e reparos")).toBeInTheDocument();
    expect(screen.getByText(/Assis\/SP/)).toBeInTheDocument();
    expect(screen.getByText(/cerca de 3 km de você/i)).toBeInTheDocument();
    const query = String(select.mock.calls[0]?.[0] ?? "");
    expect(query).toContain("service_requests!inner");
    expect(query).toContain("service_categories (name)");
    expect(query).not.toMatch(/,\s*service_categories!inner/);
  });
});
