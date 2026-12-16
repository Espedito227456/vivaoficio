import type { Metadata } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import type { ReactNode } from "react";
import "@fortawesome/fontawesome-svg-core/styles.css";
import "./globals.css";
import { themeInitScript } from "@/lib/theme";
import { RequestDraftProvider } from "@/components/providers/request-draft-provider";
import { SiteShell } from "@/components/layout/site-shell";

export const metadata: Metadata = {
  title: {
    default: "VivaOfício — serviços com clareza",
    template: "%s | VivaOfício"
  },
  description: "Contrate e ofereça serviços com clareza: propostas gratuitas, conversa direta e pagamento combinado entre as partes."
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html
      data-scroll-behavior="smooth"
      data-theme="light"
      lang="pt-BR"
      suppressHydrationWarning
    >
      <head>
        {/* Aplica o tema salvo antes da primeira pintura: sem flash e
            sem divergencia de hidratacao. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen antialiased">
        <RequestDraftProvider>
          <a className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-3" href="#main-content">
            Pular para o conteúdo
          </a>
          <SiteShell>{children}</SiteShell>
        </RequestDraftProvider>
      </body>
    </html>
  );
}
