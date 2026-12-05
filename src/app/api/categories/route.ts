import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("service_categories")
    .select("id, name, slug, description, parent_id")
    .eq("active", true)
    .order("sort_order")
    .limit(100);

  if (error) {
    return Response.json({ error: "Não foi possível carregar as categorias." }, { status: 503 });
  }

  return Response.json({ categories: data });
}
