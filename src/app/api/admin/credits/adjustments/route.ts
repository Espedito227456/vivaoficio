import { creditAdjustmentSchema } from "@/lib/marketplace/admin-schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionProfile, requireAdmin } from "@/lib/auth/session-profile";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = creditAdjustmentSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: "Revise os dados do ajuste e a chave de idempotência." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const session = requireAdmin(await getSessionProfile(supabase));
  if ("error" in session) {
    return Response.json({ error: session.error }, { status: session.status });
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
