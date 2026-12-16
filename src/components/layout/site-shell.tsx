import type { ReactNode } from "react";
import { MobileShell } from "@/components/layout/mobile-shell";
import { getPageSession } from "@/lib/auth/page-session";

// Casca unica do aplicativo: toda rota (home, auth, funil real, telas
// reais e telas de demonstracao restantes) passa pela mesma estrutura
// com cabecalho compacto, tema lua/sol, contexto da conta dual e
// navegacao inferior flutuante. A antiga casca de painel nao existe
// mais na experiencia.
export async function SiteShell({ children }: { children: ReactNode }) {
  const { context, profile } = await getPageSession();
  return (
    <MobileShell
      context={context}
      hasProfessionalProfile={profile?.hasProfessionalProfile ?? false}
      isAuthenticated={Boolean(profile)}
    >
      {children}
    </MobileShell>
  );
}
