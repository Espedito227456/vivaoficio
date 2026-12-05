import { creditAdjustmentSchema } from "@/lib/marketplace/admin-schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = creditAdjustmentSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: "Revise os dados do ajuste e a chave de idempotência." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user) {
    return Response.json({ error: "Entre com uma conta administrativa." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role, status")
    .eq("auth_user_id", userData.user.id)
    .maybeSingle();

  if (profileError) {
    return Response.json({ error: "Não foi possível validar a autorização administrativa." }, { status: 503 });
  }
  if (!profile || profile.role !== "admin" || profile.status !== "active") {
    return Response.json({ error: "Ajustes de crédito exigem uma conta administrativa ativa." }, { status: 403 });
  }

  const input = parsed.data;
  const { data: balance, error } = await supabase.rpc("admin_adjust_credits", {
    p_professional_profile_id: input.professionalProfileId,
    p_credits_delta: input.creditsDelta,
    p_reason: input.reason,
    p_idempotency_key: input.idempotencyKey
  });

  if (error || balance === null) {
    return Response.json({ error: "O ajuste não foi aplicado. Confirme a carteira e a chave de idempotência." }, { status: 409 });
  }

  return Response.json({ balance });
}
