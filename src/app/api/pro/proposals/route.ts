import { createSupabaseServerClient } from "@/lib/supabase/server";
import { z } from "zod";

const proposalSchema = z.object({
  requestId: z.uuid(),
  professionalProfileId: z.uuid(),
  priceMinor: z.number().int().min(0).optional(),
  currency: z.string().length(3).default("BRL"),
  message: z.string().trim().min(1).max(3000)
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const professionalId = searchParams.get("professionalId");

  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user) {
    return Response.json({ error: "Entre na sua conta." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role, status")
    .eq("auth_user_id", userData.user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return Response.json({ error: "Não foi possível validar o perfil." }, { status: 503 });
  }

  let query = supabase
    .from("proposals")
    .select(`
      *,
      service_requests!inner (description, category_id, city_id, status),
      professional_details!inner (business_name, bio, verification_state)
    `)
    .eq("professional_profile_id", profile.id);

  // If filtering by professional ID parameter, use that instead
  if (professionalId && professionalId !== profile.id) {
    // Check if user is admin or has access
    const { data: adminProfile } = await supabase
      .from("profiles")
      .select("role")
      .eq("auth_user_id", userData.user.id)
      .single();

    if (adminProfile?.role === "admin") {
      query = query.eq("professional_profile_id", professionalId);
    } else {
      return Response.json({ error: "Não autorizado a visualizar propostas de outro profissional." }, { status: 403 });
    }
  }

  const { data, error } = await query.order("created_at", { ascending: false });

  if (error) {
    return Response.json({ error: "Não foi possível carregar as propostas." }, { status: 503 });
  }

  return Response.json({ proposals: data });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = proposalSchema.safeParse(body);

    if (!parsed.success) {
      return Response.json({ error: "Dados da proposta inválidos." }, { status: 400 });
    }

    const supabase = await createSupabaseServerClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();

    if (userError || !userData.user) {
      return Response.json({ error: "Entre na sua conta." }, { status: 401 });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, role, status")
      .eq("auth_user_id", userData.user.id)
      .maybeSingle();

    if (profileError || !profile || profile.role !== "professional" || profile.status !== "active") {
      return Response.json({ error: "Perfil profissional inválido ou inativo." }, { status: 403 });
    }

    const { requestId, professionalProfileId, priceMinor, currency, message } = parsed.data;

    // Verify the request exists and is open
    const { data: requestData, error: requestError } = await supabase
      .from("service_requests")
      .select("id, status, customer_profile_id")
      .eq("id", requestId)
      .single();

    if (requestError || !requestData || requestData.status !== "open") {
      return Response.json({ error: "Solicitação não disponível." }, { status: 404 });
    }

    // Check if professional already sent a proposal for this request
    const { data: existingProposal } = await supabase
      .from("proposals")
      .select("id")
      .eq("request_id", requestId)
      .eq("professional_profile_id", professionalProfileId)
      .maybeSingle();

    if (existingProposal) {
      return Response.json({ error: "Você já enviou uma proposta para esta solicitação." }, { status: 409 });
    }

    // Check if there's a contact unlock for this professional/request
    const { data: contactUnlock } = await supabase
      .from("contact_unlocks")
      .select("id")
      .eq("request_id", requestId)
      .eq("professional_profile_id", professionalProfileId)
      .maybeSingle();

    if (!contactUnlock) {
      return Response.json({ error: "Não é possível enviar proposta sem antes desbloquear o contato." }, { status: 403 });
    }

    // Insert the proposal
    const { data: proposal, error: proposalError } = await supabase
      .from("proposals")
      .insert({
        request_id: requestId,
        professional_profile_id: professionalProfileId,
        price_minor: priceMinor,
        currency: currency || "BRL",
        message,
        status: "sent"
      })
      .select()
      .single();

    if (proposalError) {
      return Response.json({ error: "Não foi possível enviar a proposta." }, { status: 500 });
    }

    return Response.json({
      id: proposal.id,
      status: proposal.status,
      message: "Proposta enviada com sucesso!"
    }, { status: 201 });

  } catch (err) {
    console.error("Error creating proposal:", err);
    return Response.json({ error: "Erro interno do servidor." }, { status: 500 });
  }
}