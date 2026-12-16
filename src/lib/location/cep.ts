import "server-only";
import { z } from "zod";

// Consulta de CEP no servidor (BrasilAPI CEP v2), compartilhada entre a
// rota GET /api/cep/[cep] (conferencia no funil) e a publicacao do pedido
// (revalidacao independente: cidade/UF/coordenadas derivam daqui, nunca
// do que o navegador enviou).
// Consulta de CEP nao e geocodificacao: so ha localizacao pronta quando a
// resposta traz coordenadas validas. Sem coordenadas, latitude/longitude
// vem nulas; nunca inventamos um ponto nem usamos o centro da cidade.
// Privacidade: nao registramos CEP nem endereco em logs e o resultado
// omite a rua.

const brasilApiCepSchema = z.object({
  cep: z.string(),
  state: z.string().min(2).max(2),
  city: z.string().min(1).max(120),
  neighborhood: z.string().max(120).nullable().optional(),
  location: z
    .object({
      coordinates: z
        .object({
          longitude: z.union([z.string(), z.number()]).nullable().optional(),
          latitude: z.union([z.string(), z.number()]).nullable().optional()
        })
        .nullable()
        .optional()
    })
    .nullable()
    .optional()
});

export interface CepLookupResult {
  cep: string;
  city: string;
  state: string;
  neighborhood: string;
  latitude: number | null;
  longitude: number | null;
}

export type CepLookupOutcome =
  | { ok: true; result: CepLookupResult }
  | { ok: false; status: number; error: string };

const cacheTtlMs = 24 * 60 * 60 * 1000;
const cacheMaxEntries = 500;
const cache = new Map<string, { expiresAt: number; result: CepLookupResult }>();

function parseCoordinate(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function validCoordinates(
  latitude: number | null,
  longitude: number | null
): { latitude: number; longitude: number } | null {
  if (latitude === null || longitude === null) return null;
  if (latitude < -90 || latitude > 90) return null;
  if (longitude < -180 || longitude > 180) return null;
  // 0,0 e o "ponto nulo" de bases incompletas, nao um local no Brasil.
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude };
}

export function normalizeCityName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

// Distancia aproximada entre dois pontos, para a checagem de coerencia
// entre GPS do aparelho e o ponto do CEP informado.
export function distanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
): number {
  const earthRadiusKm = 6371;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const deltaLat = toRadians(b.latitude - a.latitude);
  const deltaLng = toRadians(b.longitude - a.longitude);
  const haversine =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) *
      Math.cos(toRadians(b.latitude)) *
      Math.sin(deltaLng / 2) ** 2;
  return 2 * earthRadiusKm * Math.asin(Math.sqrt(haversine));
}

export async function lookupCep(rawCep: string): Promise<CepLookupOutcome> {
  const cep = rawCep.replace(/\D/g, "");
  if (cep.length !== 8) {
    return { ok: false, status: 400, error: "Informe o CEP com 8 números." };
  }

  const cached = cache.get(cep);
  if (cached && cached.expiresAt > Date.now()) {
    return { ok: true, result: cached.result };
  }

  let upstream: Response;
  try {
    upstream = await fetch(`https://brasilapi.com.br/api/cep/v2/${cep}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000)
    });
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    return {
      ok: false,
      status: timedOut ? 504 : 502,
      error: timedOut
        ? "A consulta do CEP demorou demais. Tente de novo ou use sua localização."
        : "Não conseguimos consultar o CEP agora. Tente de novo ou use sua localização."
    };
  }

  if (upstream.status === 404) {
    return {
      ok: false,
      status: 404,
      error: "Não encontramos esse CEP. Confira os números e tente de novo."
    };
  }
  if (!upstream.ok) {
    return {
      ok: false,
      status: 502,
      error:
        "A consulta de CEP está indisponível agora. Tente de novo ou use sua localização."
    };
  }

  const parsed = brasilApiCepSchema.safeParse(
    await upstream.json().catch(() => null)
  );
  if (!parsed.success) {
    return {
      ok: false,
      status: 502,
      error:
        "A consulta de CEP retornou dados inesperados. Tente de novo ou use sua localização."
    };
  }

  const coordinates = validCoordinates(
    parseCoordinate(parsed.data.location?.coordinates?.latitude),
    parseCoordinate(parsed.data.location?.coordinates?.longitude)
  );

  const result: CepLookupResult = {
    cep,
    city: parsed.data.city,
    state: parsed.data.state,
    neighborhood: parsed.data.neighborhood ?? "",
    latitude: coordinates?.latitude ?? null,
    longitude: coordinates?.longitude ?? null
  };

  if (cache.size >= cacheMaxEntries) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(cep, { expiresAt: Date.now() + cacheTtlMs, result });

  return { ok: true, result };
}
