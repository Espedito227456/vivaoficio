import { PublishFunnel } from "@/components/publish/publish-funnel";
import { getPageSession } from "@/lib/auth/page-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Funil real de publicacao: categorias e cidades reais do banco
// (mesmas consultas existentes da Home). Deslogado pode comecar; a
// conta e exigida na hora de publicar, sem perder as respostas.
export default async function NewRequestPage({
  searchParams
}: {
  searchParams: Promise<{ categoria?: string }>;
}) {
  const [{ profile }, params] = await Promise.all([getPageSession(), searchParams]);

  let categories: {
    id: string;
    name: string;
    slug: string | null;
    description: string | null;
  }[] = [];
  let cities: { id: string; name: string; state_code: string }[] = [];
  try {
    const supabase = await createSupabaseServerClient();
    const [categoriesResult, citiesResult] = await Promise.all([
      supabase
        .from("service_categories")
        .select("id, name, slug, description")
        .eq("active", true)
        .order("sort_order")
        .limit(100),
      supabase
        .from("cities")
        .select("id, name, state_code")
        .eq("active", true)
        .order("state_code")
        .order("name")
        .limit(250)
    ]);
    categories = categoriesResult.data ?? [];
    cities = citiesResult.data ?? [];
  } catch {
    categories = [];
    cities = [];
  }

  return (
    <PublishFunnel
      categories={categories}
      cities={cities}
      initialCategorySlug={params.categoria ?? null}
      isAuthenticated={Boolean(profile)}
    />
  );
}
