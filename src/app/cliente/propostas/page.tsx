"use client";

import { faCircleCheck, faRotateRight } from "@fortawesome/free-solid-svg-icons";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ActionLink, Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FaIcon } from "@/components/ui/icon";
import { useSupabase } from "@/lib/supabase/client";

type ProposalStatus = "sent" | "accepted" | "declined" | "withdrawn";

interface Proposal {
  id: string;
  price_minor: number | null;
  currency: string;
  message: string;
  status: ProposalStatus;
  created_at: string;
  professional_name: string;
  professional_bio: string;
  professional_verification: "pending" | "verified" | "rejected";
}

interface ProposalRow {
  id: string;
  price_minor: number | null;
  currency: string | null;
  message: string | null;
  status: ProposalStatus;
  created_at: string;
  professional_details: {
    business_name: string | null;
    bio: string | null;
    verification_state: Proposal["professional_verification"] | null;
  } | null;
}

const statusLabel: Record<ProposalStatus, string> = {
  sent: "Aguardando sua decisão",
  accepted: "Aceita",
  declined: "Recusada",
  withdrawn: "Retirada pelo profissional"
};

function formatPrice(priceMinor: number | null, currency: string): string {
  if (priceMinor === null) return "Valor a combinar";
  // price_minor guarda centavos: 15000 = R$ 150,00 (antes exibia 100x).
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: currency || "BRL"
  }).format(priceMinor / 100);
}

export default function PropostasPage() {
  const supabase = useSupabase();
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [confirming, setConfirming] = useState<{ id: string; action: "accept" | "decline" } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadProposals = useCallback(async (showLoading = true) => {
    if (showLoading) {
      setLoading(true);
      setError(null);
    }
    const { data, error: supabaseError } = await supabase
      .from("proposals")
      .select(
        "id, price_minor, currency, message, status, created_at, professional_details!inner (business_name, bio, verification_state), service_requests!inner (description, city_id)"
      )
      .eq("status", "sent")
      .order("created_at", { ascending: false });

    if (supabaseError) {
      setError("Não foi possível carregar suas propostas. Confira sua conexão e tente de novo.");
      setLoading(false);
      return;
    }

    setProposals(
      ((data ?? []) as unknown as ProposalRow[]).map((row) => ({
        id: row.id,
        price_minor: row.price_minor,
        currency: row.currency || "BRL",
        message: row.message || "",
        status: row.status,
        created_at: row.created_at,
        professional_name: row.professional_details?.business_name || "Profissional",
        professional_bio: row.professional_details?.bio || "",
        professional_verification: row.professional_details?.verification_state || "pending"
      }))
    );
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    // Carga inicial fora do corpo sincrono do efeito (padrao do funil).
    const timer = window.setTimeout(() => void loadProposals(false), 0);
    return () => window.clearTimeout(timer);
  }, [loadProposals]);

  async function act(proposal: Proposal, action: "accept" | "decline") {
    setBusyId(proposal.id);
    setFeedback(null);
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user) {
        setFeedback({ tone: "danger", text: "Sua sessão expirou. Entre novamente para decidir." });
        return;
      }
      const { error: actionError } =
        action === "accept"
          ? await supabase.rpc("choose_proposal", { p_proposal_id: proposal.id })
          : await supabase.from("proposals").update({ status: "declined" }).eq("id", proposal.id);
      if (actionError) {
        setFeedback({
          tone: "danger",
          text:
            action === "accept"
              ? "Não foi possível aceitar agora. Tente novamente em instantes."
              : "Não foi possível recusar agora. Tente novamente em instantes."
        });
        return;
      }
      setProposals((current) => current.filter((item) => item.id !== proposal.id));
      setConfirming(null);
      setFeedback({
        tone: "success",
        text:
          action === "accept"
            ? `Proposta de ${proposal.professional_name} aceita. A conversa foi iniciada.`
            : `Proposta de ${proposal.professional_name} recusada.`
      });
    } catch {
      setFeedback({ tone: "danger", text: "Algo falhou na conexão. Tente novamente." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-text">Propostas recebidas</h1>
          <p className="mt-1 text-sm leading-6 text-muted">
            Compare valor e mensagem. Aceitar vincula o pedido ao profissional escolhido.
          </p>
        </div>
        <Button onClick={() => void loadProposals()} variant="outline">
          <FaIcon className="size-4" icon={faRotateRight} />
          Atualizar
        </Button>
      </header>

      {feedback ? (
        <Alert role="status" tone={feedback.tone}>
          {feedback.text}
        </Alert>
      ) : null}

      {loading ? (
        <div aria-busy="true" aria-label="Carregando propostas" className="grid gap-4">
          {[0, 1].map((item) => (
            <div className="animate-pulse rounded-3xl bg-surface-muted p-5" key={item}>
              <div className="h-5 w-1/2 rounded bg-border" />
              <div className="mt-3 h-4 w-3/4 rounded bg-border" />
              <div className="mt-2 h-4 w-2/3 rounded bg-border" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="grid gap-3">
          <Alert role="alert" tone="danger">
            {error}
          </Alert>
          <Button className="justify-self-start" onClick={() => void loadProposals()} variant="outline">
            Tentar de novo
          </Button>
        </div>
      ) : proposals.length === 0 ? (
        <EmptyState
          action={<ActionLink href="/pedido/novo">Publicar um pedido</ActionLink>}
          description="Quando profissionais enviarem propostas para os seus pedidos, elas aparecem aqui para você comparar."
          title="Nenhuma proposta por enquanto"
        />
      ) : (
        <ul className="grid gap-4">
          {proposals.map((proposal) => (
            <li key={proposal.id}>
              <Card className="grid gap-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold text-text">
                      {proposal.professional_name}
                      {proposal.professional_verification === "verified" ? (
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-success">
                          <FaIcon className="size-4" icon={faCircleCheck} />
                          Verificado
                        </span>
                      ) : null}
                    </h2>
                    <p className="mt-0.5 text-sm text-muted">
                      {new Date(proposal.created_at).toLocaleDateString("pt-BR", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric"
                      })}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-black tracking-tight text-text">
                      {formatPrice(proposal.price_minor, proposal.currency)}
                    </p>
                    <Badge tone="warning">{statusLabel[proposal.status]}</Badge>
                  </div>
                </div>

                {proposal.professional_bio ? (
                  <p className="text-sm leading-6 text-muted">{proposal.professional_bio}</p>
                ) : null}
                {proposal.message ? (
                  <blockquote className="rounded-2xl bg-surface-muted p-4 text-base leading-7 text-text">
                    {proposal.message}
                  </blockquote>
                ) : null}

                {confirming?.id === proposal.id ? (
                  <div className="grid gap-3 rounded-2xl border border-border bg-surface p-4" role="group" aria-label="Confirmar decisão">
                    <p className="font-semibold text-text">
                      {confirming.action === "accept"
                        ? `Aceitar a proposta de ${proposal.professional_name}? As outras propostas deste pedido deixam de valer.`
                        : `Recusar a proposta de ${proposal.professional_name}?`}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        disabled={busyId === proposal.id}
                        onClick={() => void act(proposal, confirming.action)}
                        variant={confirming.action === "accept" ? "primary" : "danger"}
                      >
                        {busyId === proposal.id
                          ? "Enviando..."
                          : confirming.action === "accept"
                            ? "Sim, aceitar"
                            : "Sim, recusar"}
                      </Button>
                      <Button disabled={busyId === proposal.id} onClick={() => setConfirming(null)} variant="ghost">
                        Voltar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button className="flex-1 sm:flex-none" onClick={() => setConfirming({ id: proposal.id, action: "accept" })}>
                      Aceitar proposta
                    </Button>
                    <Button
                      className="flex-1 sm:flex-none"
                      onClick={() => setConfirming({ id: proposal.id, action: "decline" })}
                      variant="outline"
                    >
                      Recusar
                    </Button>
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
