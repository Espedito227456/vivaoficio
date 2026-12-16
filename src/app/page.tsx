import { faArrowRight, faLocationDot } from "@fortawesome/free-solid-svg-icons";
import { FaIcon } from "@/components/ui/icon";
import Link from "next/link";
import { MobileShell } from "@/components/layout/mobile-shell";
import { ActionLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getPageSession } from "@/lib/auth/page-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Home real e simples da Etapa 1: categorias e cidades vem do banco
// (mesmas consultas das APIs publicas existentes) e a acao principal e
// honesta. O catalogo publico de profissionais chega na Etapa 4; nada
// aqui promete busca que ainda nao existe nem usa dado de demonstracao.
export default async function HomePage() {
  const { context, profile } = await getPageSession();

  let categories: { id: string; name: string; description: string | null }[] = [];
  let cities: { id: string; name: string; state_code: string }[] = [];
  try {
    const supabase = await createSupabaseServerClient();
    const [categoriesResult, citiesResult] = await Promise.all([
      supabase
        .from("service_categories")
        .select("id, name, description")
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
      <div className="grid gap-8">
        <section className="grid gap-4">
          <p className="text-sm font-semibold text-accent">
            Serviços com clareza, perto de você
          </p>
          <h1 className="max-w-2xl text-3xl font-bold leading-tight tracking-tight text-text sm:text-4xl">
            Conte o que você precisa e receba propostas de profissionais da sua região.
          </h1>
          <p className="max-w-2xl text-sm leading-6 text-muted sm:text-base">
            Uma conta só para contratar e oferecer serviços. Propostas gratuitas,
            conversa direta e pagamento combinado entre vocês, sem taxa da plataforma.
          </p>
          <div>
            <ActionLink className="w-full sm:w-auto" href={profile ? "/pedido/novo" : "/criar-conta"}>
              {profile ? "Pedir um serviço" : "Criar minha conta"}
              <FaIcon className="size-4" icon={faArrowRight} />
            </ActionLink>
          </div>
        </section>

        <section aria-labelledby="categorias-titulo" className="grid gap-3">
          <h2 className="text-lg font-bold text-text" id="categorias-titulo">
            Categorias de serviços
          </h2>
          {categories.length ? (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((category) => (
                <li key={category.id}>
                  <Card className="h-full">
                    <h3 className="text-base font-semibold text-text">{category.name}</h3>
                    {category.description ? (
                      <p className="mt-1 text-sm leading-6 text-muted">{category.description}</p>
                    ) : null}
                  </Card>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              description="As categorias reais aparecem aqui assim que o banco responder."
              title="Categorias indisponíveis no momento"
            />
          )}
        </section>

        <section aria-labelledby="cidades-titulo" className="grid gap-3">
          <h2 className="text-lg font-bold text-text" id="cidades-titulo">
            Cidades atendidas
          </h2>
          {cities.length ? (
            <ul className="flex flex-wrap gap-2">
              {cities.map((city) => (
                <li
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface px-3 text-sm font-semibold text-text"
                  key={city.id}
                >
                  <FaIcon className="size-4 text-accent" icon={faLocationDot} />
                  {city.name}/{city.state_code}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm leading-6 text-muted">
              As cidades reais aparecem aqui assim que o banco responder.
            </p>
          )}
        </section>

        {!profile ? (
          <p className="text-sm leading-6 text-muted">
            Já tem conta?{" "}
            <Link className="font-semibold text-accent hover:underline" href="/entrar">
              Entrar
            </Link>
          </p>
        ) : null}
      </div>
    </MobileShell>
  );
}
