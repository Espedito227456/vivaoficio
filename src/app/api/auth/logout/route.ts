import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut({ scope: "global" });

  if (error) {
    return Response.json({ error: "Não foi possível encerrar todas as sessões." }, { status: 503 });
  }

  return Response.json({ message: "Sessões encerradas." });
}
