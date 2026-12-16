"use client";

import { faLocationDot, faRotateRight } from "@fortawesome/free-solid-svg-icons";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FaIcon } from "@/components/ui/icon";
import { useSupabase } from "@/lib/supabase/client";

interface Opportunity {
  id: string;
  category_name: string;
  city_name: string;
  state_code: string;
  description: string;
  distance_meters: number | null;
  credits_cost: number | null;
  offered_at: string;
}

interface OpportunityRow {
  id: string;
  distance_meters: number | null;
  credits_cost: number | null;
  offered_at: string;
  service_requests: {
    description: string | null;
    service_categories: { name: string | null } | null;
    cities: { name: string | null; state_code: string | null } | null;
  } | null;
}

function formatDistance(distanceMeters: number | null): string {
  if (distanceMeters === null) return "Distância não disponível";
  if (distanceMeters < 1000) return "Menos de 1 km de você";
  return `Cerca de ${Math.round(distanceMeters / 1000)} km de você`;
}

export default function OportunidadesPage() {
  const supabase = useSupabase();
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadOpportunities = useCallback(async (showLoading = true) => {
    if (showLoading) {
      setLoading(true);
      setError(null);
    }
    const {
      data: { user }
    } = await supabase.auth.getUser();
    if (!user) {
      setError("Sua sessão expirou. Entre novamente para ver suas oportunidades.");
      setLoading(false);
      return;
    }
    // Categoria e cidade vivem no pedido; opportunity_matches nao tem FK
    // direta para elas (a consulta antiga pedia joins inexistentes e
    // sempre falhava no PostgREST).
    const { data, error: supabaseError } = await supabase
      .from("opportunity_matches")
      .select(
        "id, distance_meters, credits_cost, offered_at, service_requests!inner (description, service_categories (name), cities (name, state_code))"
      )
      .eq("professional_profile_id", user.id)
      .eq("status", "offered")
      .order("offered_at", { ascending: false });

    if (supabaseError) {
      setError("Não foi possível carregar suas oportunidades. Confira sua conexão e tente de novo.");
      setLoading(false);
      return;
    }

    setOpportunities(
      ((data ?? []) as unknown as OpportunityRow[]).map((row) => ({
        id: row.id,
        category_name: row.service_requests?.service_categories?.name || "Serviço",
        city_name: row.service_requests?.cities?.name || "Cidade não informada",
        state_code: row.service_requests?.cities?.state_code || "",
        description: row.service_requests?.description || "Sem descrição",
        distance_meters: row.distance_meters,
        credits_cost: row.credits_cost,
        offered_at: row.offered_at
      }))
    );
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    // Carga inicial fora do corpo sincrono do efeito (padrao do funil).
    const timer = window.setTimeout(() => void loadOpportunities(false), 0);
    return () => window.clearTimeout(timer);
  }, [loadOpportunities]);

  async function unlockContact(opportunity: Opportunity) {
    const matchId = opportunity.id;
    setBusyId(opportunity.id);
    setFeedback(null);
    try {
      const response = await fetch(`/api/pro/opportunities/${matchId}/unlock`, { method: "POST" });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setFeedback({
          tone: "danger",
          text: data?.error ?? "Não foi possível desbloquear agora. Tente novamente em instantes."
        });
        return;
      }
      setOpportunities((current) => current.filter((item) => item.id !== opportunity.id));
      setFeedback({ tone: "success", text: "Contato desbloqueado. Bom trabalho!" });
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
          <h1 className="font-display text-3xl font-bold tracking-tight text-text">Oportunidades para você</h1>
          <p className="mt-1 text-sm leading-6 text-muted">
            Pedidos compatíveis com suas categorias e sua área de atendimento.
          </p>
        </div>
        <Button onClick={() => void loadOpportunities()} variant="outline">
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
        <div aria-busy="true" aria-label="Carregando oportunidades" className="grid gap-4">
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
          <Button className="justify-self-start" onClick={() => void loadOpportunities()} variant="outline">
            Tentar de novo
          </Button>
        </div>
      ) : opportunities.length === 0 ? (
        <EmptyState
          action={
            <Button onClick={() => void loadOpportunities()} variant="outline">
              Atualizar lista
            </Button>
          }
          description="Nenhum pedido compatível no momento. Confira suas categorias e área de atendimento; novos pedidos aparecem aqui."
          title="Nenhuma oportunidade agora"
        />
      ) : (
        <ul className="grid gap-4">
          {opportunities.map((opportunity) => (
            <li key={opportunity.id}>
              <Card className="grid gap-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="text-lg font-bold text-text">{opportunity.category_name}</h2>
                  <Badge tone="info">
                    {new Date(opportunity.offered_at).toLocaleDateString("pt-BR", {
                      day: "2-digit",
                      month: "short"
                    })}
                  </Badge>
                </div>
                <p className="text-base leading-7 text-text">{opportunity.description}</p>
                <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <FaIcon className="size-4 text-coral-text" icon={faLocationDot} />
                    {opportunity.city_name}
                    {opportunity.state_code ? `/${opportunity.state_code}` : ""}
                  </span>
                  <span>{formatDistance(opportunity.distance_meters)}</span>
                </p>
                <Button
                  className="w-full sm:w-auto sm:justify-self-start"
                  disabled={busyId === opportunity.id}
                  onClick={() => void unlockContact(opportunity)}
                >
                  {busyId === opportunity.id
                    ? "Desbloqueando..."
                    : `Desbloquear contato (${opportunity.credits_cost ?? 2} créditos)`}
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
