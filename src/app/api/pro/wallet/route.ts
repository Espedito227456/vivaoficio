import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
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
    return Response.json({ error: "Somente profissionais ativos podem consultar a carteira." }, { status: 403 });
  }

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
