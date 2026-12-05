import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const idSchema = z.uuid();

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return Response.json({ error: "O identificador da oportunidade é inválido." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return Response.json({ error: "Entre na sua conta profissional." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role, status")
    .eq("auth_user_id", userData.user.id)
    .maybeSingle();

  if (profileError) {
    return Response.json({ error: "Não foi possível validar o perfil profissional." }, { status: 503 });
  }
  if (!profile || profile.role !== "professional" || profile.status !== "active") {
    return Response.json({ error: "Somente profissionais ativos podem desbloquear oportunidades." }, { status: 403 });
  }

  const { data: unlocks, error: unlockError } = await supabase.rpc("unlock_opportunity", {
    p_match_id: id
  });

  if (unlockError || !unlocks?.length) {
    return Response.json({ error: "A oportunidade está indisponível ou o saldo é insuficiente." }, { status: 409 });
  }

  const unlock = unlocks[0];
  const { data: contactUnlock, error: contactUnlockError } = await supabase
    .from("contact_unlocks")
    .select("request_id")
    .eq("id", unlock.contact_unlock_id)
    .maybeSingle();

  if (contactUnlockError || !contactUnlock) {
    return Response.json({ error: "O desbloqueio foi registrado, mas o contato não pôde ser carregado. Tente novamente." }, { status: 503 });
  }

  const { data: contact, error: contactError } = await supabase.rpc("get_unlocked_customer_contact", {
    p_request_id: contactUnlock.request_id
  });

  if (contactError || !contact?.length) {
    return Response.json({ error: "O desbloqueio foi registrado, mas o contato não pôde ser carregado. Tente novamente." }, { status: 503 });
  }

  return Response.json({
    unlockId: unlock.contact_unlock_id,
    remainingCredits: unlock.remaining_credits,
    contact: contact[0]
  });
}
