import { describe, expect, it } from "vitest";
import { getScreen, getStaticScreenParams, screens } from "@/lib/screens";

describe("screen registry", () => {
  it("defines the remaining demo views with unique routes, without migrated auth/home", () => {
    expect(screens).toHaveLength(42);
    expect(new Set(screens.map((screen) => screen.id)).size).toBe(42);
    expect(new Set(screens.map((screen) => screen.path)).size).toBe(42);
    expect(screens.filter((screen) => screen.area === "customer")).toHaveLength(15);
    expect(screens.filter((screen) => screen.area === "professional")).toHaveLength(15);
    expect(screens.filter((screen) => screen.area === "admin")).toHaveLength(12);
  });

  it("resolves normalized routes and emits static parameters for every non-home page", () => {
    expect(getScreen("/profissional/creditos/")).toMatchObject({ id: "P13", path: "/profissional/creditos" });
    expect(getScreen("/rota-inexistente")).toBeUndefined();
    expect(getStaticScreenParams()).toHaveLength(42);
  });
});
