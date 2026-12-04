import { z } from "zod";
import type { FieldSpec } from "@/lib/screens";

export function validateFields(fields: FieldSpec[], values: Record<string, string>) {
  const schema = z.record(z.string(), z.string()).superRefine((formValues, context) => {
    for (const field of fields) {
      if (field.kind === "file") continue;
      const value = (formValues[field.name] ?? "").trim();

      if (field.required && !value) {
        context.addIssue({
          code: "custom",
          path: [field.name],
          message: "Preencha este campo para continuar."
        });
        continue;
      }

      if (!value) continue;

      if (field.kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        context.addIssue({ code: "custom", path: [field.name], message: "Digite um email válido." });
      } else if (field.kind === "tel" && value.replace(/\D/g, "").length < 10) {
        context.addIssue({ code: "custom", path: [field.name], message: "Informe o número com DDD." });
      } else if (field.name === "postalCode" && value.replace(/\D/g, "").length !== 8) {
        context.addIssue({ code: "custom", path: [field.name], message: "O CEP deve conter oito números." });
      } else if (field.kind === "password" && value.length < (field.minLength ?? 8)) {
        context.addIssue({ code: "custom", path: [field.name], message: `Use pelo menos ${field.minLength ?? 8} caracteres.` });
      } else if (field.kind === "number" && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
        context.addIssue({ code: "custom", path: [field.name], message: "Informe um número válido." });
      } else if (field.minLength && field.kind !== "number" && value.length < field.minLength) {
        context.addIssue({ code: "custom", path: [field.name], message: `Informe pelo menos ${field.minLength} caracteres.` });
      } else if (field.maxLength && value.length > field.maxLength) {
        context.addIssue({ code: "custom", path: [field.name], message: `Use no máximo ${field.maxLength} caracteres.` });
      } else if (field.name === "radius" && (Number(value) < 1 || Number(value) > 500)) {
        context.addIssue({ code: "custom", path: [field.name], message: "Use um raio entre 1 e 500 km." });
      }
    }
  });

  const result = schema.safeParse(values);
  if (result.success) return {};

  return result.error.issues.reduce<Record<string, string>>((errors, issue) => {
    const fieldName = String(issue.path[0] ?? "");
    if (fieldName && !errors[fieldName]) errors[fieldName] = issue.message;
    return errors;
  }, {});
}
