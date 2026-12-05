import { signUpSchema, toBrazilianE164 } from "@/lib/auth/schemas";
import { createAuthRedirectUrl } from "@/lib/auth/redirect-url";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = signUpSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: "Revise os dados enviados para criar sua conta." }, { status: 400 });
  }

  let phone: string;
  try {
    phone = toBrazilianE164(parsed.data.phone);
  } catch (error) {
    return Response.json({
      error: error instanceof Error ? error.message : "Informe um telefone válido com DDD."
    }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const callback = createAuthRedirectUrl(request, "/auth/callback");
  callback.searchParams.set(
    "next",
    parsed.data.accountType === "professional" ? "/profissional" : "/cliente/pedidos"
  );
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    phone,
    options: {
      emailRedirectTo: callback.toString(),
      data: {
        account_type: parsed.data.accountType,
        display_name: parsed.data.displayName,
        ...(parsed.data.accountType === "professional"
          ? { business_name: parsed.data.businessName }
          : {})
      }
    }
  });

  if (error) {
    return Response.json({ error: "Não foi possível criar a conta. Verifique os dados e tente novamente." }, { status: 400 });
  }

  if (!data.user) {
    return Response.json({ error: "O serviço de autenticação não confirmou a criação da conta." }, { status: 502 });
  }

  return Response.json({
    message: "Conta criada. Confirme seu email para liberar o acesso."
  }, { status: 201 });
}
