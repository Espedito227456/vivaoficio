import { lookupCep } from "@/lib/location/cep";

// Rota intermediaria de consulta de CEP para conferencia no funil.
// A logica (validacao, timeout, cache, privacidade) vive em
// src/lib/location/cep.ts e e a mesma usada na revalidacao do servidor
// ao publicar o pedido.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ cep: string }> }
) {
  const { cep } = await params;
  const outcome = await lookupCep(cep);
  if (!outcome.ok) {
    return Response.json({ error: outcome.error }, { status: outcome.status });
  }
  return Response.json(outcome.result, {
    headers: { "Cache-Control": "private, no-store" }
  });
}
