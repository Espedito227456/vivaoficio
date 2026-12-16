"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { publishDraftStorageKey } from "@/lib/publish-draft";

// Formulario real de cadastro/login da conta dual. Uma porta so: nao
// pergunta tipo de conta. method="post" no HTML e preventDefault +
// fetch POST JSON no comportamento: nome, celular, e-mail e senha nunca
// aparecem na URL, nem sem JavaScript.
export function AuthForm({ mode }: { mode: "signup" | "login" }) {
  const router = useRouter();
  const [values, setValues] = useState({ name: "", email: "", phone: "", password: "" });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isSignup = mode === "signup";

  function update(name: keyof typeof values) {
    return (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      setValues((current) => ({ ...current, [name]: event.target.value }));
    };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setIsSubmitting(true);

    const endpoint = isSignup ? "/api/auth/signup" : "/api/auth/login";
    const body = isSignup
      ? {
          displayName: values.name,
          email: values.email,
          phone: values.phone,
          password: values.password
        }
      : { email: values.email, password: values.password };

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const result = await response.json() as {
        error?: string;
        message?: string;
        redirectTo?: string;
      };

      if (!response.ok) {
        throw new Error(result.error ?? "Não foi possível concluir a solicitação.");
      }

      if (isSignup) {
        setMessage(result.message ?? "Conta criada. Confirme seu email para liberar o acesso.");
        return;
      }

      // Quem comecou um pedido deslogado volta direto a revisao do
      // funil, com as respostas guardadas na sessao.
      let hasPublishDraft = false;
      try {
        hasPublishDraft = Boolean(window.sessionStorage.getItem(publishDraftStorageKey));
      } catch {
        hasPublishDraft = false;
      }
      router.replace(hasPublishDraft ? "/pedido/novo" : result.redirectTo ?? "/cliente/pedidos");
      router.refresh();
    } catch (submissionError) {
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "Não foi possível concluir a solicitação."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="mx-auto w-full max-w-xl">
      <p className="text-sm font-semibold text-accent">
        {isSignup ? "Uma conta para contratar e oferecer serviços" : "Bem-vindo de volta"}
      </p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-text">
        {isSignup ? "Crie sua conta" : "Entre na sua conta"}
      </h1>
      <p className="mt-2 text-sm leading-6 text-muted">
        {isSignup
          ? "Sem escolher tipo de conta: você contrata e, quando quiser, oferece seus serviços na mesma conta."
          : "Acesse seus pedidos e conversas em um só lugar."}
      </p>

      <div className="mt-5 grid gap-3">
        {error ? <Alert role="alert" tone="danger">{error}</Alert> : null}
        {message ? <Alert role="status" tone="success">{message}</Alert> : null}
      </div>

      <form
        className="mt-5 space-y-5"
        id={isSignup ? "form-criar-conta" : "form-entrar"}
        method="post"
        noValidate
        onSubmit={handleSubmit}
      >
        {isSignup ? (
          <>
            <Field
              field={{ name: "name", label: "Nome completo", kind: "text", required: true, minLength: 2, maxLength: 100 }}
              onChange={update("name")}
              value={values.name}
            />
            <Field
              field={{ name: "phone", label: "Celular", kind: "tel", required: true, minLength: 10, hint: "Formato com DDD." }}
              onChange={update("phone")}
              value={values.phone}
            />
          </>
        ) : null}
        <Field
          field={{ name: "email", label: "Email", kind: "email", required: true }}
          onChange={update("email")}
          value={values.email}
        />
        <Field
          field={{
            name: "password",
            label: "Senha",
            kind: "password",
            required: true,
            minLength: isSignup ? 8 : undefined,
            hint: isSignup ? "Use pelo menos 8 caracteres." : undefined
          }}
          onChange={update("password")}
          value={values.password}
        />
        <Button className="w-full" disabled={isSubmitting} type="submit">
          {isSubmitting
            ? "Enviando…"
            : isSignup
              ? "Criar conta"
              : "Entrar"}
        </Button>
      </form>

      <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
        {isSignup ? (
          <Link className="inline-flex min-h-11 items-center text-accent hover:underline" href="/entrar">
            Já tenho conta
          </Link>
        ) : (
          <>
            <Link className="inline-flex min-h-11 items-center text-accent hover:underline" href="/criar-conta">
              Criar conta
            </Link>
            <Link className="inline-flex min-h-11 items-center text-accent hover:underline" href="/recuperar-senha">
              Esqueci minha senha
            </Link>
          </>
        )}
      </div>
    </Card>
  );
}
