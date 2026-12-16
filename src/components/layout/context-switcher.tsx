"use client";

import { faBriefcase, faHouse } from "@fortawesome/free-solid-svg-icons";
import { FaIcon, type IconDefinition } from "@/components/ui/icon";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  writeAccountContextCookie,
  type AccountContext
} from "@/lib/auth/context";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

// Alternador Cliente/Profissional da conta dual. Trocar de contexto e
// apenas preferencia de interface (cookie sem valor de autorizacao);
// nenhuma permissao muda aqui. Quem ainda nao tem perfil profissional ve
// a acao principal "Oferecer meus servicos", que ativa o perfil minimo
// na mesma conta.
export function ContextSwitcher({
  context,
  hasProfessionalProfile
}: {
  context: AccountContext;
  hasProfessionalProfile: boolean;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState<AccountContext>(context);
  const [isActivating, setIsActivating] = useState(false);
  const [error, setError] = useState("");

  function switchContext(next: AccountContext) {
    setCurrent(next);
    writeAccountContextCookie(next);
    router.push(next === "professional" ? "/profissional" : "/cliente/pedidos");
    router.refresh();
  }

  async function activateProfessional() {
    setError("");
    setIsActivating(true);
    try {
      const response = await fetch("/api/profile/activate-professional", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        throw new Error(result.error ?? "Não foi possível ativar o perfil profissional.");
      }
      writeAccountContextCookie("professional");
      setCurrent("professional");
      router.push("/profissional");
      router.refresh();
    } catch (activationError) {
      setError(
        activationError instanceof Error
          ? activationError.message
          : "Não foi possível ativar o perfil profissional."
      );
    } finally {
      setIsActivating(false);
    }
  }

  const options: { value: AccountContext; label: string; icon: IconDefinition }[] = [
    { value: "customer", label: "Cliente", icon: faHouse },
    { value: "professional", label: "Profissional", icon: faBriefcase }
  ];

  return (
    <div className="grid gap-3">
      <div
        aria-label="Contexto de uso"
        className="grid grid-cols-2 rounded-full border border-border bg-surface-muted p-1"
        role="group"
      >
        {options.map(({ value, label, icon: Icon }) => {
          const active = current === value;
          return (
            <button
              aria-pressed={active}
              className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${active ? "bg-accent text-on-accent" : "text-muted hover:text-text"}`}
              key={value}
              onClick={() => switchContext(value)}
              type="button"
            >
              <FaIcon className="size-4" icon={Icon} />
              {label}
            </button>
          );
        })}
      </div>
      {current === "professional" && !hasProfessionalProfile ? (
        <div className="grid gap-2">
          {error ? <Alert role="alert" tone="danger">{error}</Alert> : null}
          <Button disabled={isActivating} onClick={activateProfessional} type="button">
            {isActivating ? "Ativando…" : "Oferecer meus serviços"}
          </Button>
          <p className="text-center text-xs leading-5 text-muted">
            Ativa seu perfil profissional nesta mesma conta, sem novo cadastro.
          </p>
        </div>
      ) : null}
    </div>
  );
}
