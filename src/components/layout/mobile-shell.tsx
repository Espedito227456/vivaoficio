"use client";

import {
  ClipboardList,
  House,
  MessageCircle,
  UserRound
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { AccountContext } from "@/lib/auth/context";
import { ContextSwitcher } from "@/components/layout/context-switcher";
import { LogoutButton } from "@/components/layout/logout-button";

// Base mobile-first da Etapa 1: cabecalho enxuto, uma acao principal por
// tela no conteudo e navegacao inferior simples para quem esta logado.
// As telas de destino que ainda sao demonstracao continuam marcadas como
// demonstracao nelas mesmas; o shell nao finge que sao reais.
const bottomNavigation = [
  { label: "Início", href: "/", icon: House },
  { label: "Pedidos", href: "/cliente/pedidos", icon: ClipboardList },
  { label: "Conversas", href: "/conversas/demo", icon: MessageCircle },
  { label: "Perfil", href: "/cliente/configuracoes", icon: UserRound }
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

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-surface">
        <div className="mx-auto flex min-h-16 w-full max-w-content items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            className="inline-flex shrink-0 items-center gap-2 rounded-md text-lg font-bold tracking-tight text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
            href="/"
          >
            <span
              aria-hidden="true"
              className="grid size-9 place-items-center rounded-md bg-accent text-sm font-bold text-on-accent"
            >
              V
            </span>
            <span>VivaOfício</span>
          </Link>
          {isAuthenticated ? (
            <LogoutButton />
          ) : (
            <nav aria-label="Acesso" className="flex items-center gap-1">
              <Link
                className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-accent hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
                href="/entrar"
              >
                Entrar
              </Link>
              <Link
                className="inline-flex min-h-11 items-center rounded-md bg-accent px-3 text-sm font-semibold text-on-accent hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
                href="/criar-conta"
              >
                Criar conta
              </Link>
            </nav>
          )}
        </div>
        {isAuthenticated ? (
          <div className="mx-auto w-full max-w-content px-4 pb-3 sm:px-6">
            <ContextSwitcher
              context={context}
              hasProfessionalProfile={hasProfessionalProfile}
            />
          </div>
        ) : null}
      </header>

      <main
        className={`mx-auto w-full max-w-content flex-1 px-4 py-6 sm:px-6 sm:py-8 ${isAuthenticated ? "pb-28" : ""}`}
        id="main-content"
      >
        {children}
      </main>

      {isAuthenticated ? (
        <nav
          aria-label="Navegação principal"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]"
        >
          <ul className="mx-auto grid max-w-content grid-cols-4">
            {bottomNavigation.map(({ label, href, icon: Icon }) => {
              const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-14 flex-col items-center justify-center gap-1 px-2 py-2 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${active ? "text-accent" : "text-muted hover:text-text"}`}
                    href={href}
                  >
                    <Icon aria-hidden="true" className="size-5" />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
