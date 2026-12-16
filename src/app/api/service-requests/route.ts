import { createServiceRequestSchema } from "@/lib/marketplace/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isRateLimitExceededError } from "@/lib/rate-limit";
import { getSessionProfile } from "@/lib/auth/session-profile";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const session = await getSessionProfile(supabase);
  if ("error" in session) {
    return Response.json({ error: session.error }, { status: session.status });
  }

  const { data, error } = await supabase
    .from("service_requests")
    .select("id, category_id, city_id, status, description, requested_timeframe, created_at, published_at")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return Response.json({ error: "Não foi possível carregar suas solicitações." }, { status: 503 });
  }

  return Response.json({ requests: data });
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = createServiceRequestSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: "Revise os dados da solicitação e tente novamente." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const session = await getSessionProfile(supabase);
  if ("error" in session) {
    return Response.json({ error: session.error }, { status: session.status });
  }

  const input = parsed.data;
  const { data: requestId, error } = await supabase.rpc("create_service_request", {
    p_category_id: input.categoryId,
    p_city_id: input.cityId,
    p_description: input.description,
    p_requested_timeframe: input.requestedTimeframe,
    p_service_context: input.serviceContext ?? null,
    p_postal_code: input.postalCode,
    p_latitude: input.latitude,
    p_longitude: input.longitude,
    p_street: input.street ?? null,
    p_street_number: input.streetNumber ?? null,
    p_complement: input.complement ?? null,
    p_neighborhood: input.neighborhood ?? null
  });

  if (isRateLimitExceededError(error)) {
    return Response.json({ error: "Limite de solicitações excedido. Tente novamente em alguns minutos." }, { status: 429 });
  }
  if (error || !requestId) {
    return Response.json({ error: "Não foi possível publicar a solicitação com os dados informados." }, { status: 400 });
  }

  return Response.json({ id: requestId, status: "open" }, { status: 201 });
}
