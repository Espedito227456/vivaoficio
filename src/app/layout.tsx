import type { Metadata } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import type { ReactNode } from "react";
import "./globals.css";
import { DemoBanner } from "@/components/layout/demo-banner";
import { RequestDraftProvider } from "@/components/providers/request-draft-provider";

export const metadata: Metadata = {
  title: {
    default: "VivaOfício — serviços com clareza",
    template: "%s | VivaOfício"
  },
  description: "Uma demonstração de marketplace para aproximar clientes e profissionais de serviços."
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html data-scroll-behavior="smooth" lang="pt-BR">
      <body className="min-h-screen antialiased">
        <RequestDraftProvider>
          <a className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-3" href="#main-content">
            Pular para o conteúdo
          </a>
          <DemoBanner />
          {children}
        </RequestDraftProvider>
      </body>
    </html>
  );
}
