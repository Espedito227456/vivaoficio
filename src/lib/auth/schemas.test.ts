import { describe, expect, it } from "vitest";
import { signInSchema, signUpSchema, toBrazilianE164 } from "@/lib/auth/schemas";
import { creditAdjustmentSchema } from "@/lib/marketplace/admin-schemas";
import { createAuthRedirectUrl } from "@/lib/auth/redirect-url";
import { createServiceRequestSchema } from "@/lib/marketplace/schemas";
import { detectRequestImageType } from "@/lib/storage/image";

describe("authentication input schemas", () => {
  it("signs up one dual account without asking account type", () => {
    const shared = {
      displayName: "Pessoa de teste",
      email: "test@example.com",
      phone: "(11) 99999-1234",
      password: "senha-segura"
    };

    expect(signUpSchema.safeParse(shared).success).toBe(true);
    // Tipo de conta enviado por cliente antigo e ignorado, nunca vira
    // privilegio: o schema nao o carrega adiante.
    const parsed = signUpSchema.safeParse({ ...shared, accountType: "admin" });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).not.toHaveProperty("accountType");
  });

  it("logs in through a single door, without account type", () => {
    expect(signInSchema.safeParse({
      email: "pessoa@example.com",
      password: "senha-segura"
    }).success).toBe(true);
    const parsed = signInSchema.safeParse({
      accountType: "admin",
      email: "pessoa@example.com",
      password: "senha-segura"
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).not.toHaveProperty("accountType");
  });

  it("normalizes Brazilian phones and rejects numbers without a valid country code", () => {
    expect(toBrazilianE164("(11) 99999-1234")).toBe("+5511999991234");
    expect(toBrazilianE164("+55 11 99999-1234")).toBe("+5511999991234");
    expect(() => toBrazilianE164("123")).toThrow("Informe um telefone válido com DDD.");
  });

  it("validates request coordinates and refuses non-finite values", () => {
    const request = {
      categoryId: "11111111-1111-4111-8111-111111111111",
      description: "Preciso instalar uma luminária na sala.",
      requestedTimeframe: "within_7_days",
      postalCode: "01310-100",
      locationSource: "gps",
      latitude: -23.5614,
      longitude: -46.6559
    };

    expect(createServiceRequestSchema.safeParse(request).success).toBe(true);
    // Sem cityId: cidade e resolvida no servidor a partir do CEP.
    const cepOnly = { ...request, locationSource: "cep", latitude: undefined, longitude: undefined };
    expect(createServiceRequestSchema.safeParse(cepOnly).success).toBe(true);
    expect(createServiceRequestSchema.safeParse({ ...request, latitude: Number.NaN }).success).toBe(false);
    expect(createServiceRequestSchema.safeParse({ ...request, longitude: 181 }).success).toBe(false);
    // GPS sem coordenadas do aparelho nao passa.
    expect(createServiceRequestSchema.safeParse({ ...request, latitude: undefined }).success).toBe(false);
  });

  it("uses the configured site origin rather than a request-supplied host", () => {
    const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    process.env.NEXT_PUBLIC_SITE_URL = "https://marketplace.example.test/base";
    try {
      expect(createAuthRedirectUrl(new Request("https://attacker.example.test"), "/auth/callback").toString())
        .toBe("https://marketplace.example.test/auth/callback");
    } finally {
      if (originalSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
      else process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
    }
  });

  it("requires a non-zero, bounded, auditable admin credit adjustment", () => {
    const adjustment = {
      professionalProfileId: "11111111-1111-4111-8111-111111111111",
      creditsDelta: 10,
      reason: "Correção autorizada",
      idempotencyKey: "adjustment-test-001"
    };

    expect(creditAdjustmentSchema.safeParse(adjustment).success).toBe(true);
    expect(creditAdjustmentSchema.safeParse({ ...adjustment, creditsDelta: 0 }).success).toBe(false);
    expect(creditAdjustmentSchema.safeParse({ ...adjustment, idempotencyKey: "short" }).success).toBe(false);
  });

  it("recognizes only allowed image signatures for private request uploads", () => {
    expect(detectRequestImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0x00]))).toEqual({
      mimeType: "image/jpeg",
      extension: "jpg"
    });
    expect(detectRequestImageType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
      .toEqual({ mimeType: "image/png", extension: "png" });
    expect(detectRequestImageType(new Uint8Array([0x00, 0x01, 0x02]))).toBeNull();
  });
});
