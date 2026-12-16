import { z } from "zod";

// Contrato de publicacao independente do catalogo de cidades: o cliente
// informa o CEP e a fonte das coordenadas; cidade/UF e, no caminho CEP,
// as coordenadas sao derivadas no servidor a partir de fonte confiavel.
// cityId nao faz parte do contrato (campos extras sao descartados): a
// referencia a cidade catalogada e resolvida no servidor quando existe.
export const createServiceRequestSchema = z
  .object({
    categoryId: z.uuid(),
    description: z.string().trim().min(10).max(5000),
    requestedTimeframe: z.enum(["urgent", "within_7_days", "within_15_days", "within_30_days", "undecided"]),
    serviceContext: z.string().trim().max(500).optional(),
    postalCode: z.string().regex(/^\d{5}-?\d{3}$/),
    locationSource: z.enum(["gps", "cep"]).default("cep"),
    // Coordenadas so sao aceitas como ponto do aparelho no caminho GPS e
    // passam por checagem de coerencia com o CEP no servidor.
    latitude: z.number().finite().min(-90).max(90).optional(),
    longitude: z.number().finite().min(-180).max(180).optional(),
    street: z.string().trim().max(200).optional(),
    streetNumber: z.string().trim().max(40).optional(),
    complement: z.string().trim().max(100).optional(),
    neighborhood: z.string().trim().max(120).optional()
  })
  .refine(
    (input) =>
      input.locationSource !== "gps" ||
      (input.latitude !== undefined && input.longitude !== undefined),
    { message: "Coordenadas do aparelho sao obrigatorias no caminho GPS." }
  );
