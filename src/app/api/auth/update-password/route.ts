import { updatePasswordSchema } from "@/lib/auth/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = updatePasswordSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: "Use uma senha com pelo menos oito caracteres." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user) {
    return Response.json({ error: "Sua sessão de recuperação expirou. Solicite novas instruções." }, { status: 401 });
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });

  if (error) {
    return Response.json({ error: "Não foi possível atualizar a senha. Solicite novas instruções." }, { status: 400 });
  }

  return Response.json({ message: "Senha atualizada. Você já pode entrar com a nova senha." });
}
