import { passwordResetSchema } from "@/lib/auth/schemas";
import { createAuthRedirectUrl } from "@/lib/auth/redirect-url";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = passwordResetSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: "Informe um email válido." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const callback = createAuthRedirectUrl(request, "/auth/callback");
  callback.searchParams.set("next", "/redefinir-senha");
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: callback.toString()
  });

  if (error) {
    return Response.json({ error: "Não foi possível iniciar a recuperação. Tente novamente mais tarde." }, { status: 503 });
  }

  return Response.json({
    message: "Se houver uma conta com este email, as instruções de recuperação serão enviadas."
  });
}
