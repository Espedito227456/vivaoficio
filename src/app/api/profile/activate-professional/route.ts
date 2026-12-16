import { getSessionProfile } from "@/lib/auth/session-profile";
import { isRateLimitExceededError } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Ativa o perfil profissional minimo na mesma conta (conta dual).
// Idempotente: repetir a chamada devolve o perfil ja existente sem
// inserir de novo. O nome profissional nasce igual ao nome da conta e e
// editavel na Etapa 4. A verificacao nasce pendente no banco (policy,
// grant de colunas e trigger) e nunca e informada pelo cliente. O teto
// de criacoes e imposto no banco pelo mecanismo transacional de rate
// limiting, sem bypass via PostgREST.
export async function POST() {
  const supabase = await createSupabaseServerClient();
  const session = await getSessionProfile(supabase);
  if ("error" in session) {
    return Response.json({ error: session.error }, { status: session.status });
  }

  const profile = session.profile;
  if (profile.hasProfessionalProfile) {
    return Response.json({ activated: false, alreadyActive: true });
  }

  const { error } = await supabase
    .from("professional_details")
    .insert({
      profile_id: profile.id,
      business_name: profile.displayName.slice(0, 140)
    });

  if (isRateLimitExceededError(error)) {
    return Response.json(
      { error: "Limite de ativações excedido. Tente novamente mais tarde." },
      { status: 429 }
    );
  }

  // Corrida entre duas ativacoes simultaneas: a PK garante uma so linha;
  // a segunda chamada e tratada como ja ativa.
  if (error?.code === "23505") {
    return Response.json({ activated: false, alreadyActive: true });
  }

  if (error) {
    return Response.json(
      { error: "Não foi possível ativar o perfil profissional." },
      { status: 503 }
    );
  }

  return Response.json({ activated: true, alreadyActive: false }, { status: 201 });
}
