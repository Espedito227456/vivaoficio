import { createServiceRequestSchema } from "@/lib/marketplace/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user) {
    return Response.json({ error: "Entre na sua conta para consultar as solicitações." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role, status")
    .eq("auth_user_id", userData.user.id)
    .maybeSingle();

  if (profileError) {
    return Response.json({ error: "Não foi possível validar o perfil da conta." }, { status: 503 });
  }
  if (!profile || profile.role !== "customer" || profile.status !== "active") {
    return Response.json({ error: "Somente clientes ativos podem consultar solicitações." }, { status: 403 });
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

async function checkRateLimit(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  profileId: string,
  endpoint: string
) {
  const now = new Date();
  // Window: 5 minutes (300000 ms)
  const fiveMinAgo = new Date(now.getTime() - 300000);

  const { count, error } = await supabase
    .from("rate_limit_logs")
    .select("*", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .eq("endpoint", endpoint)
    .gt("created_at", fiveMinAgo.toISOString());

  if (error) {
    console.error("Rate limit check error:", error);
    return { allowed: true, count: 0 }; // Allow on error
  }

  const LIMIT = 10; // 10 requests per 5 minutes per user
  if ((count ?? 0) >= LIMIT) {
    return { allowed: false, count: count ?? 0 };
  }

  return { allowed: true, count: (count ?? 0) };
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = createServiceRequestSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: "Revise os dados da solicitação e tente novamente." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user) {
    return Response.json({ error: "Entre na sua conta para enviar uma solicitação." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role, status")
    .eq("auth_user_id", userData.user.id)
    .maybeSingle();

  if (profileError) {
    return Response.json({ error: "Não foi possível validar o perfil da conta." }, { status: 503 });
  }
  if (!profile || profile.role !== "customer" || profile.status !== "active") {
    return Response.json({ error: "Somente clientes ativos podem enviar solicitações." }, { status: 403 });
  }

  // Rate limit check
  const rateLimit = await checkRateLimit(supabase, profile.id, "create_service_request");
  if (!rateLimit.allowed) {
    return Response.json({ error: "Limite de solicitações excedido. Tente novamente em alguns minutos." }, { status: 429 });
  }

  // Log the rate limit attempt (best-effort; failure does not block the operation)
  try {
    await supabase.from("rate_limit_logs").insert({
      profile_id: profile.id,
      endpoint: "create_service_request"
    })
  } catch {
    // logging failure is non-fatal; execution continues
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

  if (error || !requestId) {
    return Response.json({ error: "Não foi possível publicar a solicitação com os dados informados." }, { status: 400 });
  }

  return Response.json({ id: requestId, status: "open" }, { status: 201 });
}
