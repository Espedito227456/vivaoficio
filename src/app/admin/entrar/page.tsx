"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      const result = await response.json() as { error?: string; redirectTo?: string; isAdmin?: boolean };

      if (!response.ok) throw new Error(result.error ?? "Não foi possível iniciar a sessão.");
      // Login unificado: a conta entra sempre; a area administrativa so
      // abre para quem tem a capacidade is_admin no servidor.
      if (!result.isAdmin) {
        throw new Error("Esta conta não tem acesso administrativo.");
      }
      router.replace(result.redirectTo ?? "/admin");
      router.refresh();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Não foi possível iniciar a sessão.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-xl px-4 py-12 sm:px-6">
      <p className="text-sm font-semibold text-accent">Acesso restrito</p>
      <h1 className="mt-2 text-3xl font-bold text-text">Painel administrativo</h1>
      <p className="mt-3 text-muted">Somente contas promovidas por uma operação administrativa segura podem entrar.</p>
      <Card className="mt-8">
        {error ? <Alert role="alert" tone="danger">{error}</Alert> : null}
        <form className="mt-5 space-y-5" method="post" onSubmit={submit}>
          <Field
            field={{ name: "email", label: "Email administrativo", kind: "email", required: true }}
            onChange={(event) => setEmail(event.target.value)}
            value={email}
          />
          <Field
            field={{ name: "password", label: "Senha", kind: "password", required: true }}
            onChange={(event) => setPassword(event.target.value)}
            value={password}
          />
          <Button disabled={isSubmitting} type="submit">{isSubmitting ? "Validando…" : "Entrar"}</Button>
        </form>
      </Card>
    </main>
  );
}
