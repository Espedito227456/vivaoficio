"use client";

import {
  faClipboardList,
  faComments,
  faHouse,
  faPlus,
  faUser
} from "@fortawesome/free-solid-svg-icons";
import { FaIcon } from "@/components/ui/icon";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { AccountContext } from "@/lib/auth/context";
import { ContextSwitcher } from "@/components/layout/context-switcher";
import { LogoutButton } from "@/components/layout/logout-button";

// Casca do novo conceito aprovado: cabecalho compacto com logo em texto
// e tema lua/sol, navegacao inferior FLUTUANTE em pilula azul-tinta com
// botao central coral elevado para publicar pedido. Destinos sao os
// reais ja existentes; Conversas/Perfil/Servicos ainda levam as telas
// atuais (demonstracao marcada nelas mesmas). O botao central abre o
// funil real de publicacao; deslogado pode comecar e entra na hora de
// publicar, sem perder as respostas.
const sideNavigation = [
  { label: "Início", href: "/", icon: faHouse },
  { label: "Conversas", href: "/conversas/demo", icon: faComments },
  { label: "Serviços", href: "/cliente/pedidos", icon: faClipboardList },
  { label: "Perfil", href: "/cliente/configuracoes", icon: faUser }
];

export function MobileShell({
  context,
  isAuthenticated,
  hasProfessionalProfile,
  children
}: {
  context: AccountContext;
  isAuthenticated: boolean;
  hasProfessionalProfile: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const publishHref = "/pedido/novo";
  const publishActive = pathname.startsWith("/pedido/novo");

  function navLink(item: (typeof sideNavigation)[number]) {
    const active =
      item.href === "/"
        ? pathname === "/"
        : item.href === "/cliente/pedidos"
          ? pathname.startsWith("/cliente/pedidos") ||
            pathname.startsWith("/cliente/propostas")
          : item.href === "/cliente/configuracoes"
            ? pathname.startsWith("/cliente/configuracoes") ||
              pathname.startsWith("/profissional")
            : pathname.startsWith(item.href);
    return (
      <li key={item.href}>
        <Link
          aria-current={active ? "page" : undefined}
          className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full px-2 py-1 text-[0.65rem] font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${
            active ? "text-nav-active" : "text-nav-text hover:text-white"
          }`}
          href={item.href}
        >
          <FaIcon className="size-5" icon={item.icon} />
          {item.label}
        </Link>
      </li>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto w-full max-w-content px-4 pt-4 sm:px-6">
        <div className="flex min-h-12 items-center justify-between gap-3">
          <Link
            aria-label="VivaOfício — início"
            className="shrink-0 rounded-md text-xl font-black tracking-tight text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
            href="/"
          >
            viva<span className="text-coral-text">ofício</span>
          </Link>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            {isAuthenticated ? (
              <LogoutButton />
            ) : (
              <nav aria-label="Acesso" className="flex items-center gap-1">
                <Link
                  className="inline-flex min-h-12 items-center rounded-full px-3 text-sm font-bold text-text hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
                  href="/entrar"
                >
                  Entrar
                </Link>
                <Link
                  className="inline-flex min-h-12 items-center rounded-full bg-accent px-4 text-sm font-bold text-on-accent hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
                  href="/criar-conta"
                >
                  Criar conta
                </Link>
              </nav>
            )}
          </div>
        </div>
        {isAuthenticated ? (
          <div className="pt-3">
            <ContextSwitcher
              context={context}
              hasProfessionalProfile={hasProfessionalProfile}
            />
          </div>
        ) : null}
      </header>

      <main
        className="mx-auto w-full max-w-content flex-1 px-4 pb-36 pt-6 sm:px-6 sm:pt-8"
        id="main-content"
      >
        {children}
      </main>

      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-full bg-nav-bg px-2 py-1.5 shadow-pop"
      >
        <ul className="grid grid-cols-5 items-center">
          {navLink(sideNavigation[0])}
          {navLink(sideNavigation[1])}
          <li className="flex justify-center">
            <Link
              aria-current={publishActive ? "page" : undefined}
              aria-label="Publicar pedido"
              className="-mt-8 grid size-14 place-items-center rounded-full border-4 border-bg bg-secondary text-on-secondary shadow-pop focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
              href={publishHref}
            >
              <FaIcon className="size-6" icon={faPlus} />
            </Link>
          </li>
          {navLink(sideNavigation[2])}
          {navLink(sideNavigation[3])}
        </ul>
      </nav>
    </div>
  );
}
