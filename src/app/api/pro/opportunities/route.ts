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
