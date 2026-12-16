import { z } from "zod";

const emailSchema = z.email().max(320);
const passwordSchema = z.string().min(8).max(128);
// Conta dual: o cadastro nao pergunta tipo de conta. A mesma conta atua
// como cliente e, ao ativar o perfil profissional, tambem como
// profissional. Campos extras de clientes antigos (ex.: accountType) sao
// ignorados e nunca chegam ao metadata.
export const signUpSchema = z.object({
  displayName: z.string().trim().min(2).max(100),
  email: emailSchema,
  phone: z.string().trim().min(10).max(24),
  password: passwordSchema
});

// Uma porta so: login nao recebe tipo de conta e ninguem e recusado por
// "ambiente errado". Admin e capacidade da conta, verificada no servidor.
export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128)
});

export const passwordResetSchema = z.object({ email: emailSchema });
export const updatePasswordSchema = z.object({ password: passwordSchema });

export function toBrazilianE164(value: string) {
  const digits = value.replace(/\D/g, "");
  const number = value.trim().startsWith("+") ? `+${digits}` : `+55${digits}`;

  if (!/^\+[1-9]\d{7,14}$/.test(number)) {
    throw new Error("Informe um telefone válido com DDD.");
  }

  return number;
}
