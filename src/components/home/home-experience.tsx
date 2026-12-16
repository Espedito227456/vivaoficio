"use client";

import {
  faArrowRight,
  faChampagneGlasses,
  faGraduationCap,
  faHammer,
  faLaptopCode,
  faLocationDot,
  faMagnifyingGlass,
  faPenNib,
  faScrewdriverWrench,
  faUsers,
  faXmark
} from "@fortawesome/free-solid-svg-icons";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { FaIcon, type IconDefinition } from "@/components/ui/icon";

export interface HomeCategory {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
}

export interface HomeCity {
  id: string;
  name: string;
  state_code: string;
}

// Icone e selo por slug REAL cadastrado; categoria nova sem mapa cai no
// icone generico, sem inventar categoria.
const categoryVisual: Record<string, { icon: IconDefinition; seal: string }> = {
  "casa-reparos": { icon: faHammer, seal: "bg-secondary-soft" },
  aulas: { icon: faGraduationCap, seal: "bg-warning-surface" },
  tecnologia: { icon: faLaptopCode, seal: "bg-info-surface" },
  eventos: { icon: faChampagneGlasses, seal: "bg-secondary-soft" },
  design: { icon: faPenNib, seal: "bg-accent-soft" }
};

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

// Nova Home do conceito aprovado. Busca honesta: filtra as categorias
// REAIS cadastradas (o catalogo publico de profissionais ainda nao esta
// conectado, Etapa 4); nunca simula profissionais ou resultados.
export function HomeExperience({
  categories,
  cities,
  isAuthenticated,
  firstName
}: {
  categories: HomeCategory[];
  cities: HomeCity[];
  isAuthenticated: boolean;
  firstName: string | null;
}) {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const publishHref = "/pedido/novo";

  const results = useMemo(() => {
    const term = normalize(submitted);
    if (!term) return null;
    return categories.filter(
      (category) =>
        normalize(category.name).includes(term) ||
        normalize(category.description ?? "").includes(term) ||
        normalize(category.slug ?? "").includes(term)
    );
  }, [categories, submitted]);

  function onSearch(event: FormEvent) {
    event.preventDefault();
    setSubmitted(query);
  }

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-2">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-success">
        {firstName ? `Oi, ${firstName}` : "Oi, bem-vindo"}
      </p>
      <h1 className="font-display text-[2.6rem] font-bold leading-[1.02] tracking-tight text-text sm:text-6xl">
        O que você precisa{" "}
        <em className="italic text-coral-text">resolver</em> hoje?
      </h1>
      <p className="mt-2 max-w-xl text-base leading-6 text-muted">
        Descreva com suas palavras. A gente encontra quem faz, perto de você.
      </p>

      <form
        className="mt-5 flex items-center gap-2 rounded-full border-2 border-text bg-surface p-1.5 shadow-[5px_5px_0_var(--color-sun)]"
        method="post"
        onSubmit={onSearch}
        role="search"
      >
        <label className="sr-only" htmlFor="home-busca">
          Buscar serviços
        </label>
        <input
          className="min-h-12 min-w-0 flex-1 bg-transparent px-4 text-base text-text outline-none placeholder:text-muted"
          id="home-busca"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar serviços..."
          type="search"
          value={query}
        />
        {query ? (
          <button
            aria-label="Limpar busca"
            className="grid size-12 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
            onClick={() => {
              setQuery("");
              setSubmitted("");
            }}
            type="button"
          >
            <FaIcon className="size-4" icon={faXmark} />
          </button>
        ) : null}
        <button
          className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-secondary px-5 text-base font-bold text-on-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
          type="submit"
        >
          <FaIcon className="size-4" icon={faMagnifyingGlass} />
          Buscar
        </button>
      </form>

      {categories.length ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-muted">Populares:</span>
          {categories.map((category) => (
            <button
              className="inline-flex min-h-11 items-center rounded-full border border-border-input bg-surface px-4 text-sm font-bold text-text hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
              key={category.id}
              onClick={() => {
                setQuery(category.name);
                setSubmitted(category.name);
              }}
              type="button"
            >
              {category.name}
            </button>
          ))}
        </div>
      ) : null}

      {results ? (
        <section aria-live="polite" className="mt-4 grid gap-3">
          {results.length ? (
            <>
              <h2 className="text-lg font-bold text-text">
                Categorias para “{submitted}”
              </h2>
              <ul className="grid gap-2">
                {results.map((category) => (
                  <li
                    className="flex items-center gap-3 border-b border-border py-3"
                    key={category.id}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-text">{category.name}</p>
                      {category.description ? (
                        <p className="text-sm text-muted">{category.description}</p>
                      ) : null}
                    </div>
                    <Link
                      className="inline-flex min-h-12 shrink-0 items-center gap-1 rounded-full bg-accent px-4 text-sm font-bold text-on-accent"
                      href={`/pedido/novo?categoria=${category.slug ?? ""}`}
                    >
                      Pedir
                      <FaIcon className="size-3.5" icon={faArrowRight} />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="rounded-3xl bg-surface-muted p-5">
              <h2 className="font-bold text-text">
                Nenhuma categoria para “{submitted}” ainda
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted">
                A busca por profissionais chega com o catálogo. Por enquanto,
                publique um pedido e receba propostas.
              </p>
              <Link
                className="mt-3 inline-flex min-h-12 items-center rounded-full bg-secondary px-5 font-bold text-on-secondary"
                href={publishHref}
              >
                Publicar um pedido
              </Link>
            </div>
          )}
        </section>
      ) : null}

      <section aria-labelledby="categorias-titulo" className="mt-6">
        <h2 className="sr-only" id="categorias-titulo">
          Categorias de serviços
        </h2>
        {categories.length ? (
          <ul className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:-mx-6 sm:px-6">
            {categories.map((category) => {
              const visual = categoryVisual[category.slug ?? ""] ?? {
                icon: faScrewdriverWrench,
                seal: "bg-surface-muted"
              };
              return (
                <li className="shrink-0" key={category.id}>
                  <Link
                    className="grid w-[4.5rem] justify-items-center gap-1.5 text-center text-xs font-bold text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
                    href={`/pedido/novo?categoria=${category.slug ?? ""}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`grid size-16 place-items-center rounded-[1.25rem] text-text ${visual.seal}`}
                    >
                      <FaIcon className="size-6" icon={visual.icon} />
                    </span>
                    {category.name}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-3xl bg-surface-muted p-5 text-sm leading-6 text-muted">
            As categorias reais aparecem aqui assim que o banco responder.
          </p>
        )}
      </section>

      <section aria-labelledby="profissionais-titulo" className="mt-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-xl font-bold tracking-tight text-text" id="profissionais-titulo">
            Profissionais perto de você
          </h2>
        </div>
        <div className="mt-3 grid justify-items-center gap-2 rounded-3xl border border-dashed border-border-input bg-surface px-5 py-8 text-center">
          <span
            aria-hidden="true"
            className="grid size-16 place-items-center rounded-[1.25rem] bg-accent-soft text-text"
          >
            <FaIcon className="size-7" icon={faUsers} />
          </span>
          <p className="font-bold text-text">O catálogo está a caminho</p>
          <p className="max-w-sm text-sm leading-6 text-muted">
            Ainda não há profissionais para mostrar aqui. Publique um pedido
            para receber propostas, ou ofereça seus serviços na mesma conta.
          </p>
          <Link
            className="mt-2 inline-flex min-h-12 items-center rounded-full bg-secondary px-5 font-bold text-on-secondary"
            href={publishHref}
          >
            Publicar um pedido
          </Link>
        </div>
      </section>

      <section className="mt-6 rounded-3xl bg-nav-bg p-6 text-white">
        <h2 className="font-display text-2xl font-bold leading-tight">
          Prefere receber propostas?
        </h2>
        <p className="mt-1 text-sm leading-6 text-nav-text">
          Publique uma vez e compare orçamentos grátis, sem taxa da plataforma.
        </p>
        <Link
          className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-sun px-5 font-bold text-on-sun"
          href={publishHref}
        >
          Publicar um pedido
          <FaIcon className="size-4" icon={faArrowRight} />
        </Link>
        <p className="mt-3 text-xs leading-5 text-nav-text">
          {isAuthenticated
            ? "Uma pergunta por vez, sem formulário longo."
            : "Comece agora; você entra ou cria sua conta só na hora de publicar."}
        </p>
      </section>

      <section aria-labelledby="como-funciona-titulo" className="mt-6">
        <h2 className="text-xl font-bold tracking-tight text-text" id="como-funciona-titulo">
          Como funciona
        </h2>
        <ol className="mt-3 grid gap-3 sm:grid-cols-3">
          {[
            ["1", "Conte o que precisa", "Responda no seu ritmo, com foto se quiser."],
            ["2", "Receba propostas", "Profissionais da sua região enviam orçamentos grátis."],
            ["3", "Escolha e combine", "Compare, converse e pague direto ao profissional."]
          ].map(([step, title, text]) => (
            <li className="rounded-3xl bg-surface p-5 shadow-card" key={step}>
              <span
                aria-hidden="true"
                className="grid size-10 place-items-center rounded-full bg-sun font-black text-on-sun"
              >
                {step}
              </span>
              <p className="mt-3 font-bold text-text">{title}</p>
              <p className="mt-1 text-sm leading-6 text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {cities.length ? (
        <section aria-labelledby="cidades-titulo" className="mt-6">
          <h2 className="text-base font-bold text-text" id="cidades-titulo">
            Cidades atendidas
          </h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {cities.map((city) => (
              <li
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface px-3 text-sm font-semibold text-text"
                key={city.id}
              >
                <FaIcon className="size-4 text-coral-text" icon={faLocationDot} />
                {city.name}/{city.state_code}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
