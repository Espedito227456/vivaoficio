import { signInSchema } from "@/lib/auth/schemas";
import {
  postLoginPath,
  readAccountContextFromCookie
} from "@/lib/auth/context";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = signInSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: "Informe um email e uma senha válidos." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password
  });

  if (error || !data.user) {
    return Response.json({ error: "Email ou senha inválidos, ou email ainda não confirmado." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("is_admin, status")
    .eq("auth_user_id", data.user.id)
    .maybeSingle();

  if (profileError) {
    await supabase.auth.signOut({ scope: "local" });
    return Response.json({ error: "Não foi possível validar o perfil da conta." }, { status: 503 });
  }

  // Sem porta errada: qualquer conta ativa entra. Conta suspensa ou sem
  // perfil continua recusada.
  if (!profile || profile.status !== "active") {
    await supabase.auth.signOut({ scope: "local" });
    return Response.json({ error: "Esta conta não está ativa." }, { status: 403 });
  }

  const isAdmin = profile.is_admin === true;
  const context = readAccountContextFromCookie(request.headers.get("cookie"));

  return Response.json({
    redirectTo: postLoginPath({ isAdmin, context }),
    isAdmin
  });
}
