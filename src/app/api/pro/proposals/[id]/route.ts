import { createSupabaseServerClient } from "@/lib/supabase/server";
import { z } from "zod";

const idSchema = z.uuid();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return Response.json({ error: "Identificador de proposta inválido." }, { status: 400 });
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

  if (profileError || !profile) {
    return Response.json({ error: "Não foi possível validar o perfil." }, { status: 503 });
  }

  // Get the proposal with request and customer details
  const { data: proposalData, error } = await supabase
    .from("proposals")
    .select(`
      *,
      service_requests!inner (description, category_id, city_id, status, customer_profile_id),
      professional_details!inner (business_name, bio, verification_state)
    `)
    .eq("id", id)
    .single();

  if (error || !proposalData) {
    return Response.json({ error: "Proposta não encontrada." }, { status: 404 });
  }

  // Check authorization
  if (proposalData.professional_profile_id !== profile.id &&
      !(profile.role === 'admin')) {
    // Check if user is the customer who created the request
    const { data: request } = await supabase
      .from("service_requests")
      .select("customer_profile_id")
      .eq("id", proposalData.request_id)
      .single();

    if (request?.customer_profile_id !== profile.id) {
      return Response.json({ error: "Não autorizado a visualizar esta proposta." }, { status: 403 });
    }
  }

  return Response.json({ proposal: proposalData });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return Response.json({ error: "Identificador de proposta inválido." }, { status: 400 });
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

  if (profileError || !profile) {
    return Response.json({ error: "Não foi possível validar o perfil." }, { status: 503 });
  }

  // Get proposal first for authorization checks
  const { data: proposalData } = await supabase
    .from("proposals")
    .select("id, professional_profile_id, request_id")
    .eq("id", id)
    .single();

  if (!proposalData) {
    return Response.json({ error: "Proposta não encontrada." }, { status: 404 });
  }

  const body = await request.json();
  const { action } = body; // 'accept', 'decline', 'withdraw'

  if (!action || !['accept', 'decline', 'withdraw'].includes(action)) {
    return Response.json({ error: "Ação inválida. Use: accept, decline, ou withdraw." }, { status: 400 });
  }

  if (action === 'accept') {
    // Customer accepting a proposal
    if (profile.role !== 'customer') {
      return Response.json({ error: "Apenas clientes podem aceitar propostas." }, { status: 403 });
    }

    // Use the existing choose_proposal RPC
    const { data: result, error: chooseError } = await supabase.rpc("choose_proposal", {
      p_proposal_id: id
    });

    if (chooseError) {
      return Response.json({ error: "Não foi possível aceitar a proposta." }, { status: 409 });
    }

    return Response.json({
      success: true,
      conversationId: result,
      message: "Proposta aceita! Conversa iniciada."
    });

  } else if (action === 'decline') {
    // Professional declining their own proposal
    if (profile.role !== 'professional' || profile.id !== proposalData.professional_profile_id) {
      return Response.json({ error: "Não autorizado a recusar esta proposta." }, { status: 403 });
    }

    const { error: updateError } = await supabase
      .from("proposals")
      .update({ status: 'declined' })
      .eq("id", id);

    if (updateError) {
      return Response.json({ error: "Não foi possível recusar a proposta." }, { status: 500 });
    }

    return Response.json({ success: true, message: "Proposta recusada." });

  } else if (action === 'withdraw') {
    // Professional withdrawing their proposal
    if (profile.role !== 'professional' || profile.id !== proposalData.professional_profile_id) {
      return Response.json({ error: "Não autorizado a retirar esta proposta." }, { status: 403 });
    }

    const { error: updateError } = await supabase
      .from("proposals")
      .update({ status: 'withdrawn' })
      .eq("id", id);

    if (updateError) {
      return Response.json({ error: "Não foi possível retirar a proposta." }, { status: 500 });
    }

    return Response.json({ success: true, message: "Proposta retirada." });
  }

  return Response.json({ error: "Ação não reconhecida." }, { status: 400 });
}