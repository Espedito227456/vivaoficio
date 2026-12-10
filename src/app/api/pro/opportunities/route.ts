import { createServiceRequestSchema } from "@/lib/marketplace/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { z } from "zod";

const limitSchema = z.coerce.number().int().min(1).max(100).default(25);

async function getActiveProfessional(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>) {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return { error: "Entre na sua conta profissional.", status: 401 as const };

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, role, status")
    .eq("auth_user_id", userData.user.id)
    .maybeSingle();

  if (error) return { error: "Não foi possível validar o perfil profissional.", status: 503 as const };
  if (!profile || profile.role !== "professional" || profile.status !== "active") {
    return { error: "Somente profissionais ativos podem consultar oportunidades.", status: 403 as const };
  }

  return { profile };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsedLimit = limitSchema.safeParse(url.searchParams.get("limit") ?? undefined);
  if (!parsedLimit.success) {
    return Response.json({ error: "O limite deve estar entre 1 e 100." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const access = await getActiveProfessional(supabase);
  if ("error" in access) {
    return Response.json({ error: access.error }, { status: access.status });
  }

  const { data, error } = await supabase.rpc("list_my_opportunities", {
    p_limit: parsedLimit.data
  });

  if (error) {
    return Response.json({ error: "Não foi possível carregar as oportunidades." }, { status: 503 });
  }

  return Response.json({ opportunities: data });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const supabase = await createSupabaseServerClient();

    const { professionalProfileId, requestId } = body as { professionalProfileId: string; requestId: string };

    if (!professionalProfileId || !requestId) {
      return Response.json({ error: "professionalProfileId e requestId são obrigatórios." }, { status: 400 });
    }

    // Verify the professional is active
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, role, status")
      .eq("auth_user_id", (await supabase.auth.getUser()).data.user?.id ?? '')
      .maybeSingle();

    if (profileError || !profile || profile.role !== "professional" || profile.status !== "active") {
      return Response.json({ error: "Perfil profissional inválido." }, { status: 403 });
    }

    // Check if there's already a contact unlock for this professional/request combination
    const { data: existingUnlock } = await supabase
      .from("contact_unlocks")
      .select("id")
      .eq("request_id", requestId)
      .eq("professional_profile_id", professionalProfileId)
      .maybeSingle();

    if (existingUnlock) {
      return Response.json({ error: "Contato já foi desbloqueado para esta solicitação e profissional." }, { status: 409 });
    }

    // Unlock the opportunity and create contact
    const { data: unlockResult, error: unlockError } = await supabase.rpc("unlock_opportunity", {
      p_match_id: requestId  // Using requestId as match_id for now
    });

    if (unlockError) {
      return Response.json({ error: "Não foi possível desbloquear a oportunidade." }, { status: 409 });
    }

    // Create contact unlock record if not exists
    if (!existingUnlock) {
      const { error: insertError } = await supabase
        .from("contact_unlocks")
        .insert({
          opportunity_match_id: requestId,
          request_id: requestId,
          professional_profile_id: professionalProfileId,
          credits_spent: 1  // Will be updated based on actual cost
        });

      if (insertError) {
        console.error("Error inserting contact_unlock:", insertError);
      }
    }

    // Get the customer contact
    const { data: contact, error: contactError } = await supabase.rpc("get_unlocked_customer_contact", {
      p_request_id: requestId
    });

    if (contactError) {
      return Response.json({ error: "Não foi possível carregar o contato." }, { status: 503 });
    }

    return Response.json({
      success: true,
      contact: contact?.[0] || null,
      message: "Contato desbloqueado com sucesso!"
    });

  } catch (err) {
    console.error("Error in opportunity unlock POST:", err);
    return Response.json({ error: "Erro interno do servidor." }, { status: 500 });
  }
}