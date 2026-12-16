import { PublishFunnel } from "@/components/publish/publish-funnel";
import { getPageSession } from "@/lib/auth/page-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Funil real de publicacao: categorias reais do banco. A cidade e
// identificada pelo CEP, sem depender do catalogo de cidades.
// Deslogado pode comecar; a conta e exigida na hora de publicar, sem
// perder as respostas.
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
  try {
    const supabase = await createSupabaseServerClient();
    const categoriesResult = await supabase
      .from("service_categories")
      .select("id, name, slug, description")
      .eq("active", true)
      .order("sort_order")
      .limit(100);
    categories = categoriesResult.data ?? [];
  } catch {
    categories = [];
  }

  return (
    <PublishFunnel
      categories={categories}
      initialCategorySlug={params.categoria ?? null}
      isAuthenticated={Boolean(profile)}
    />
  );
}
