"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, ActionLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";

export function PasswordForm() {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/update-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password })
      });
      const result = await response.json() as { error?: string; message?: string };

      if (!response.ok) throw new Error(result.error ?? "Não foi possível atualizar a senha.");
      setMessage(result.message ?? "Senha atualizada.");
      setPassword("");
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Falha ao atualizar a senha.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="mx-auto max-w-xl">
      {error ? <Alert role="alert" tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}
      <form className="mt-5 space-y-5" method="post" onSubmit={submit}>
        <Field
          field={{ name: "password", label: "Nova senha", kind: "password", required: true, minLength: 8 }}
          onChange={(event) => setPassword(event.target.value)}
          value={password}
        />
        <Button disabled={isSubmitting} type="submit">
          {isSubmitting ? "Atualizando…" : "Atualizar senha"}
        </Button>
      </form>
      <div className="mt-4"><ActionLink href="/entrar" variant="ghost">Voltar para entrar</ActionLink></div>
    </Card>
  );
}
