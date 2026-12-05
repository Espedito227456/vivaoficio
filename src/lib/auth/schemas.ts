import { z } from "zod";

const emailSchema = z.email().max(320);
const passwordSchema = z.string().min(8).max(128);
const accountTypeSchema = z.enum(["customer", "professional"]);

export const signUpSchema = z.object({
  accountType: accountTypeSchema,
  displayName: z.string().trim().min(2).max(100),
  businessName: z.string().trim().min(2).max(140).optional(),
  email: emailSchema,
  phone: z.string().trim().min(10).max(24),
  password: passwordSchema
}).superRefine((value, context) => {
  if (value.accountType === "professional" && !value.businessName) {
    context.addIssue({
      code: "custom",
      path: ["businessName"],
      message: "Informe o nome profissional."
    });
  }
});

export const signInSchema = z.object({
  accountType: z.enum(["customer", "professional", "admin"]),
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
