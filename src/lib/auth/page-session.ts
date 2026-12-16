import "server-only";
import { cookies } from "next/headers";
import {
  contextCookieName,
  parseAccountContext,
  type AccountContext
} from "@/lib/auth/context";
import {
  getSessionProfile,
  type SessionProfile
} from "@/lib/auth/session-profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface PageSession {
  context: AccountContext;
  profile: SessionProfile | null;
}

// Estado para o shell mobile: contexto (preferencia de interface) e
// perfil da sessao quando houver conta ativa. Erro/anonimo vira perfil
// nulo; autorizacao de verdade continua nas rotas e no RLS.
export async function getPageSession(): Promise<PageSession> {
  const cookieStore = await cookies();
  const context = parseAccountContext(cookieStore.get(contextCookieName)?.value);
  try {
    const supabase = await createSupabaseServerClient();
    const session = await getSessionProfile(supabase);
    return {
      context,
      profile: "error" in session ? null : session.profile
    };
  } catch {
    return { context, profile: null };
  }
}
