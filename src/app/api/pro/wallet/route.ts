import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getSessionProfile,
  requireProfessionalProfile
} from "@/lib/auth/session-profile";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const session = requireProfessionalProfile(await getSessionProfile(supabase));
  if ("error" in session) {
    return Response.json({ error: session.error }, { status: session.status });
  }
  const profile = session.profile;

  const [{ data: wallet, error: walletError }, { data: transactions, error: transactionsError }] = await Promise.all([
    supabase
      .from("credit_wallets")
      .select("balance, updated_at")
      .eq("professional_profile_id", profile.id)
      .maybeSingle(),
    supabase
      .from("credit_transactions")
      .select("id, transaction_type, credits_delta, balance_after, reference_type, reason, created_at")
      .eq("professional_profile_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(50)
  ]);

  if (walletError || transactionsError) {
    return Response.json({ error: "Não foi possível carregar a carteira e o extrato." }, { status: 503 });
  }
  if (!wallet) {
    return Response.json({ error: "A carteira profissional ainda não foi provisionada." }, { status: 404 });
  }

  return Response.json({ wallet, transactions });
}
