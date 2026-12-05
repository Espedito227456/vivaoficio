import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("cities")
    .select("id, name, state_code, time_zone")
    .eq("active", true)
    .order("state_code")
    .order("name")
    .limit(250);

  if (error) {
    return Response.json({ error: "Não foi possível carregar as cidades." }, { status: 503 });
  }

  return Response.json({ cities: data });
}
