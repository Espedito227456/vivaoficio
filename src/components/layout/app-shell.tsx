import Link from "next/link";
import { faArrowUpRightFromSquare, faBriefcase, faHammer, faHouse, faShieldHalved } from "@fortawesome/free-solid-svg-icons";
import { FaIcon } from "@/components/ui/icon";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import type { ReactNode } from "react";
import { DemoBanner } from "@/components/layout/demo-banner";
import { LogoutButton } from "@/components/layout/logout-button";
import { adminNavigation, customerNavigation, professionalNavigation } from "@/lib/screens";
import type { ScreenDefinition } from "@/lib/screens";

const areaLabels = {
  customer: "Cliente",
  professional: "Profissional",
  admin: "Administração"
};

const areaLinks = [
  { label: "Contratar serviços", href: "/", icon: faHouse, area: "customer" },
  { label: "Oferecer serviços", href: "/profissional", icon: faBriefcase, area: "professional" },
  { label: "Administração", href: "/admin", icon: faShieldHalved, area: "admin" }
];

function getNavigation(screen: ScreenDefinition) {
  if (screen.area === "professional") return professionalNavigation;
  if (screen.area === "admin") return adminNavigation;
  return customerNavigation;
}

interface AppShellProps {
  screen: ScreenDefinition;
  children: ReactNode;
}

export function AppShell({ screen, children }: AppShellProps) {
  const isHome = screen.kind === "home";
  const navigation = getNavigation(screen);
  const requiresSession = screen.path.startsWith("/cliente/")
    || screen.path === "/profissional"
    || screen.path.startsWith("/profissional/")
    || screen.path === "/admin"
    || screen.path.startsWith("/admin/");

  return (
    <>
      <DemoBanner />
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex min-h-16 max-w-content items-center justify-between gap-4 px-4 sm:px-6">
          <Link className="inline-flex shrink-0 items-center gap-2 rounded-md text-lg font-bold tracking-tight text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus" href="/">
            <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-accent text-on-accent"><FaIcon className="size-5" icon={faHammer} /></span>
            <span>VivaOfício</span>
          </Link>
          <nav aria-label="Ambientes de demonstração" className="hidden items-center gap-1 md:flex">
            {areaLinks.map(({ label, href, icon: Icon, area }) => (
              <Link
                aria-current={screen.area === area ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-semibold transition-colors hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${screen.area === area ? "text-accent" : "text-muted"}`}
                href={href}
                key={area}
              >
                <FaIcon className="size-4" icon={Icon} />
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            {requiresSession
              ? <LogoutButton />
            : (
              <Link className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-semibold text-accent hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus" href={screen.area === "admin" ? "/admin/entrar" : "/entrar"}>
                Entrar <FaIcon className="size-4" icon={faArrowUpRightFromSquare} />
              </Link>
              )}
          </div>
        </div>
        <nav aria-label="Acessar ambientes" className="flex gap-2 overflow-x-auto border-t border-border px-4 py-2 md:hidden">
          {areaLinks.map(({ label, href, area }) => (
            <Link
              aria-current={screen.area === area ? "page" : undefined}
              className={`min-h-10 shrink-0 rounded-full px-3 py-2 text-xs font-semibold ${screen.area === area ? "bg-accent text-on-accent" : "bg-surface-muted text-text"}`}
              href={href}
              key={area}
            >
              {label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="mx-auto min-h-[calc(100vh-9rem)] w-full max-w-content px-4 py-6 sm:px-6 sm:py-8" id="main-content">
        {!isHome ? (
          <>
            <div className="mb-6">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
                <Link className="rounded-sm hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus" href="/">Início</Link>
                <span aria-hidden="true">/</span>
                <span aria-current="page">{areaLabels[screen.area]}</span>
                <span aria-hidden="true">·</span>
                <span>{screen.id}</span>
              </div>
              <p className="mb-2 text-sm font-semibold text-accent">{screen.eyebrow}</p>
              <h1 className="max-w-4xl text-2xl font-bold leading-tight tracking-tight text-text sm:text-3xl">{screen.title}</h1>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-muted sm:text-base">{screen.description}</p>
            </div>
            <nav aria-label={`Navegação ${areaLabels[screen.area]}`} className="mb-6 flex gap-2 overflow-x-auto border-b border-border pb-3">
              {navigation.map((item) => {
                const active = item.href === screen.path;
                return (
                  <Link
                    aria-current={active ? "page" : undefined}
                    className={`min-h-10 shrink-0 rounded-full px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus sm:text-sm ${active ? "bg-accent text-on-accent" : "bg-surface text-muted hover:bg-surface-muted hover:text-text"}`}
                    href={item.href}
                    key={item.href}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </>
        ) : null}
        {children}
      </main>
      <footer className="border-t border-border bg-surface px-4 py-6 text-center text-xs leading-5 text-muted">
        VivaOfício · ambiente em desenvolvimento · compras e pagamentos reais desativados.
      </footer>
    </>
  );
}
