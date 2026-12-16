import "server-only";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export interface SessionProfile {
  id: string;
  displayName: string;
  isAdmin: boolean;
  status: string;
  hasProfessionalProfile: boolean;
}

export type SessionProfileResult =
  | { profile: SessionProfile }
  | { error: string; status: 401 | 403 | 503 };

// Resolve a conta da sessao no modelo de conta dual: uma conta ativa pode
// atuar como cliente sempre, e como profissional quando existe
// professional_details. is_admin e capacidade adicional, nunca papel
// exclusivo. A coluna legada profiles.role nao e consultada.
export async function getSessionProfile(
  supabase: SupabaseServerClient
): Promise<SessionProfileResult> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return { error: "Entre na sua conta para continuar.", status: 401 };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, display_name, is_admin, status")
    .eq("auth_user_id", userData.user.id)
    .maybeSingle();

  if (profileError) {
    return { error: "Não foi possível validar o perfil da conta.", status: 503 };
  }
  if (!profile || profile.status !== "active") {
    return { error: "Esta conta não está ativa.", status: 403 };
  }

  const { data: professional, error: professionalError } = await supabase
    .from("professional_details")
    .select("profile_id")
    .eq("profile_id", profile.id)
    .maybeSingle();

  if (professionalError) {
    return { error: "Não foi possível validar o perfil da conta.", status: 503 };
  }

  return {
    profile: {
      id: profile.id,
      displayName: profile.display_name,
      isAdmin: profile.is_admin === true,
      status: profile.status,
      hasProfessionalProfile: Boolean(professional)
    }
  };
}

export function requireProfessionalProfile(
  result: SessionProfileResult
): SessionProfileResult {
  if ("error" in result) return result;
  if (!result.profile.hasProfessionalProfile) {
    return {
      error: "Ative seu perfil profissional para usar esta área.",
      status: 403
    };
  }
  return result;
}

export function requireAdmin(result: SessionProfileResult): SessionProfileResult {
  if ("error" in result) return result;
  if (!result.profile.isAdmin) {
    return { error: "Esta área exige uma conta administrativa ativa.", status: 403 };
  }
  return result;
}
