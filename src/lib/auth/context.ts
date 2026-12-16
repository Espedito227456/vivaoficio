// Contexto de uso da conta dual: Cliente ou Profissional.
//
// O contexto e apenas uma preferencia de interface, guardada em cookie
// legivel pelo cliente. Ele NUNCA autoriza nada: quem decide acesso e o
// servidor (RLS, policies e rotas API), a partir da sessao e do banco.
// Um cookie forjado muda no maximo o que a interface mostra primeiro.

export type AccountContext = "customer" | "professional";

export const contextCookieName = "vivaoficio_context";

export function parseAccountContext(value: string | null | undefined): AccountContext {
  return value === "professional" ? "professional" : "customer";
}

export function readAccountContextFromCookie(cookieHeader: string | null | undefined): AccountContext {
  if (!cookieHeader) return "customer";
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === contextCookieName) {
      return parseAccountContext(decodeURIComponent(rest.join("=") || ""));
    }
  }
  return "customer";
}

export function contextCookieValue(context: AccountContext): string {
  return `${contextCookieName}=${context}; Path=/; Max-Age=${60 * 60 * 24 * 180}; SameSite=Lax`;
}

// Destino pos-login: admin vai para a administracao; os demais seguem o
// contexto escolhido, sem porta separada por papel.
export function postLoginPath(input: { isAdmin: boolean; context: AccountContext }): string {
  if (input.isAdmin) return "/admin";
  return input.context === "professional" ? "/profissional" : "/cliente/pedidos";
}

// Grava a preferencia de contexto no navegador. Sem valor de
// autorizacao: o servidor nunca confia neste cookie para liberar acesso.
export function writeAccountContextCookie(context: AccountContext): void {
  document.cookie = contextCookieValue(context);
}
