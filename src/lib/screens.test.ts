import { describe, expect, it } from "vitest";
import { getScreen, getStaticScreenParams, screens } from "@/lib/screens";

describe("screen registry", () => {
  it("defines the remaining demo views with unique routes, without migrated auth/home", () => {
    expect(screens).toHaveLength(37);
    expect(new Set(screens.map((screen) => screen.id)).size).toBe(37);
    expect(new Set(screens.map((screen) => screen.path)).size).toBe(37);
    expect(screens.filter((screen) => screen.area === "customer")).toHaveLength(10);
    expect(screens.filter((screen) => screen.area === "professional")).toHaveLength(15);
    expect(screens.filter((screen) => screen.area === "admin")).toHaveLength(12);
  });

  it("wizard demo de publicacao saiu do registro; /pedido/novo e rota real", () => {
    expect(getScreen("/pedido/novo")).toBeUndefined();
    expect(getScreen("/pedido/novo/descricao")).toBeUndefined();
  });

  it("resolves normalized routes and emits static parameters for every non-home page", () => {
    expect(getScreen("/profissional/creditos/")).toMatchObject({ id: "P13", path: "/profissional/creditos" });
    expect(getScreen("/rota-inexistente")).toBeUndefined();
    expect(getStaticScreenParams()).toHaveLength(37);
  });
});
