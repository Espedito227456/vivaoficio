import { z } from "zod";

// Rota intermediaria de geocodificacao por CEP (BrasilAPI CEP v2).
// Consulta de CEP nao e geocodificacao: so consideramos a localizacao
// pronta quando a resposta traz coordenadas validas. Sem coordenadas,
// devolvemos cidade/bairro para conferencia e latitude/longitude nulas;
// nunca inventamos um ponto nem usamos o centro da cidade.
// Privacidade: nao registramos CEP nem endereco em logs e a resposta
// omite a rua, que o funil nao precisa exibir.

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

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ cep: string }> }
) {
  const { cep: rawCep } = await params;
  const cep = rawCep.replace(/\D/g, "");
  if (cep.length !== 8) {
    return Response.json(
      { error: "Informe o CEP com 8 números." },
      { status: 400 }
    );
  }

  const cached = cache.get(cep);
  if (cached && cached.expiresAt > Date.now()) {
    return Response.json(cached.result, {
      headers: { "Cache-Control": "private, no-store" }
    });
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
    return Response.json(
      {
        error: timedOut
          ? "A consulta do CEP demorou demais. Tente de novo ou use sua localização."
          : "Não conseguimos consultar o CEP agora. Tente de novo ou use sua localização."
      },
      { status: timedOut ? 504 : 502 }
    );
  }

  if (upstream.status === 404) {
    return Response.json(
      { error: "Não encontramos esse CEP. Confira os números e tente de novo." },
      { status: 404 }
    );
  }
  if (!upstream.ok) {
    return Response.json(
      {
        error:
          "A consulta de CEP está indisponível agora. Tente de novo ou use sua localização."
      },
      { status: 502 }
    );
  }

  const parsed = brasilApiCepSchema.safeParse(
    await upstream.json().catch(() => null)
  );
  if (!parsed.success) {
    return Response.json(
      {
        error:
          "A consulta de CEP retornou dados inesperados. Tente de novo ou use sua localização."
      },
      { status: 502 }
    );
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

  return Response.json(result, {
    headers: { "Cache-Control": "private, no-store" }
  });
}
