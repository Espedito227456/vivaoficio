import { HomeExperience } from "@/components/home/home-experience";
import { MobileShell } from "@/components/layout/mobile-shell";
import { getPageSession } from "@/lib/auth/page-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Nova Home do conceito aprovado: categorias e cidades reais do banco
// (mesmas consultas existentes). Sem catalogo conectado, profissionais
// aparecem como estado vazio honesto dentro do componente.
export default async function HomePage() {
  const { context, profile } = await getPageSession();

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
    <MobileShell
      context={context}
      hasProfessionalProfile={profile?.hasProfessionalProfile ?? false}
      isAuthenticated={Boolean(profile)}
    >
      <HomeExperience
        categories={categories}
        cities={cities}
        firstName={profile?.displayName?.trim().split(/\s+/)[0] ?? null}
        isAuthenticated={Boolean(profile)}
      />
    </MobileShell>
  );
}
