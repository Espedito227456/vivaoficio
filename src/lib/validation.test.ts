import { describe, expect, it } from "vitest";
import type { FieldSpec } from "@/lib/screens";
import { validateFields } from "@/lib/validation";

const requestFields: FieldSpec[] = [
  { name: "email", label: "Email", kind: "email", required: true },
  { name: "postalCode", label: "CEP", kind: "text", required: true },
  { name: "description", label: "Descrição", kind: "textarea", required: true, minLength: 10 }
];

describe("validateFields", () => {
  it("returns field-specific errors for missing and malformed values", () => {
    expect(validateFields(requestFields, {
      email: "not-an-email",
      postalCode: "123",
      description: "curto"
    })).toEqual({
      email: "Digite um email válido.",
      postalCode: "O CEP deve conter oito números.",
      description: "Informe pelo menos 10 caracteres."
    });
  });

  it("accepts valid Brazilian CEPs with or without a hyphen and preserves accented text", () => {
    expect(validateFields(requestFields, {
      email: "cliente@example.com",
      postalCode: "01310-100",
      description: "Instalar luminária na cozinha."
    })).toEqual({});
    expect(validateFields(requestFields, {
      email: "cliente@example.com",
      postalCode: "01310100",
      description: "Trocar o chuveiro elétrico."
    })).toEqual({});
  });

  it("rejects out-of-range professional service areas", () => {
    expect(validateFields([
      { name: "radius", label: "Raio", kind: "number", required: true }
    ], { radius: "501" })).toEqual({
      radius: "Use um raio entre 1 e 500 km."
    });
  });
});
