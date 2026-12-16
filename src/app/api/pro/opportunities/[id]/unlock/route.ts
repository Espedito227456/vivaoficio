import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getSessionProfile,
  requireProfessionalProfile
} from "@/lib/auth/session-profile";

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
  const session = requireProfessionalProfile(await getSessionProfile(supabase));
  if ("error" in session) {
    return Response.json({ error: session.error }, { status: session.status });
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
