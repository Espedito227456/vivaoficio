import { describe, expect, it } from "vitest";
import {
  parseAccountContext,
  postLoginPath,
  readAccountContextFromCookie
} from "@/lib/auth/context";

describe("account context (interface preference, never authorization)", () => {
  it("defaults to customer and only accepts the two known contexts", () => {
    expect(parseAccountContext(undefined)).toBe("customer");
    expect(parseAccountContext("professional")).toBe("professional");
    expect(parseAccountContext("admin")).toBe("customer");
    expect(parseAccountContext("qualquer-coisa")).toBe("customer");
  });

  it("reads the context cookie without trusting other values", () => {
    expect(readAccountContextFromCookie("vivaoficio_context=professional"))
      .toBe("professional");
    expect(readAccountContextFromCookie("outro=1; vivaoficio_context=admin"))
      .toBe("customer");
    expect(readAccountContextFromCookie(null)).toBe("customer");
  });

  it("sends admins to admin and everyone else by context, no wrong door", () => {
    expect(postLoginPath({ isAdmin: true, context: "customer" })).toBe("/admin");
    expect(postLoginPath({ isAdmin: false, context: "professional" }))
      .toBe("/profissional");
    expect(postLoginPath({ isAdmin: false, context: "customer" }))
      .toBe("/cliente/pedidos");
  });
});
