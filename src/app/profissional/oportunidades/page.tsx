"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Alert } from "@/components/ui/alert";
import { useSupabase } from "@/lib/supabase/client";

interface Opportunity {
  id: string;
  request_id: string;
  category_name: string;
  city_name: string;
  state_code: string;
  description: string;
  distance_meters?: number;
  credits_cost?: number;
  offered_at: string;
  status: string;
}

export default function OportunidadesPage() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const supabase = useSupabase();

  useEffect(() => {
    async function loadOpportunities() {
      if (!supabase) {
        setError("Erro ao inicializar Supabase client");
        setLoading(false);
        return;
      }

      const { data, error: supabaseError } = await supabase
        .from("opportunity_matches")
        .select(`
          *,
          service_requests!inner (description, category_id),
          service_categories!inner (name, slug),
          cities!inner (name, state_code)
        `)
        .eq("professional_profile_id", (await supabase.auth.getUser()).data.user?.id)
        .eq("status", "offered")
        .order("offered_at", { ascending: false });

      if (supabaseError) {
        console.error("Error loading opportunities:", supabaseError);
        setError("Não foi possível carregar oportunidades.");
        setLoading(false);
        return;
      }

      const transformed = (data || []).map((m: any) => ({
        id: m.id,
        request_id: m.request_id,
        category_name: m.service_categories?.name || "Não informada",
        city_name: m.cities?.name || "Não informada",
        state_code: m.cities?.state_code || "",
        description: m.service_requests?.description || "Sem descrição",
        distance_meters: m.distance_meters,
        credits_cost: m.credits_cost,
        offered_at: m.offered_at?.toString() || new Date().toISOString(),
        status: m.status,
      }));

      setOpportunities(transformed);
      setLoading(false);
    }

    loadOpportunities();
  }, [supabase]);

  if (loading) {
    return (
      <div className="min-h-[300px] flex items-center justify-center">
        <span>Carregando oportunidades...</span>
      </div>
    );
  }

  if (error) {
    return (
      <Alert tone="danger">
        {error}
      </Alert>
    );
  }

  if (opportunities.length === 0) {
    return (
      <EmptyState
        title="Nenhuma oportunidade disponível"
        description="Não há oportunidades correspondentes no momento. Verifique suas especialidades e área de atendimento."
        action={<Button variant="outline">Atualizar</Button>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Minhas Oportunidades</h1>
        <Button
          variant="outline"
          onClick={() => window.location.reload()}
          className="min-h-11"
        >
          Atualizar
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {opportunities.map((opp) => (
          <Card
            key={opp.id}
            className="h-full border p-5 shadow-sm hover:border-accent transition-colors"
          >
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0">
                <Card className="bg-surface-muted p-3 rounded-lg">
                  <span className="text-2xl">{opp.credits_cost?.toString() ?? "?"}</span>
                </Card>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-medium text-lg line-clamp-2">
                  {opp.category_name} em {opp.city_name}
                </h3>
                <p className="text-sm text-muted line-clamp-3 mt-1">
                  {opp.description.substring(0, 150) ?? ""}
                </p>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-border">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted">
                  {opp.distance_meters ? `${Math.round(opp.distance_meters / 1000)} km` : "Distância não disponível"}
                </span>
                <span className="text-xs text-muted">
                  {new Date(opp.offered_at).toLocaleDateString("pt-BR")}
                </span>
              </div>

              <Button
                onClick={() => handleUnlockContact(opp.request_id, opp.id)}
                className="w-full mt-2 min-h-11"
              >
                Desbloquear contato ({opp.credits_cost ?? 2} créditos)
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

async function handleUnlockContact(requestId: string, matchId: string) {
  const supabase = useSupabase();
  const { data: userData } = await supabase.auth.getUser();

  if (!userData?.user) return;

  try {
    const { error } = await supabase.rpc("unlock_opportunity", {
      p_match_id: matchId
    });

    if (error) {
      alert("Não foi possível desbloquear: " + error.message);
      return;
    }

    alert("Contato desbloqueado com sucesso!");
    window.location.reload();
  } catch (err) {
    console.error("Error unlocking opportunity:", err);
    alert("Erro ao desbloquear oportunidade.");
  }
}