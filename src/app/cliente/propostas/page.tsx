"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Alert } from "@/components/ui/alert";
import { useSupabase } from "@/lib/supabase/client";

interface Proposal {
  id: string;
  price_minor: number | null;
  currency: string;
  message: string;
  status: "sent" | "accepted" | "declined" | "withdrawn";
  created_at: string;
  professional_name: string;
  professional_bio: string;
  professional_verification: "pending" | "verified" | "rejected";
}

export default function PropostasPage() {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const supabase = useSupabase();

  useEffect(() => {
    async function loadProposals() {
      if (!supabase) {
        setError("Erro ao inicializar Supabase client");
        setLoading(false);
        return;
      }

      const { data, error: supabaseError } = await supabase
        .from("proposals")
        .select(`
          *,
          professional_details!inner (business_name, bio, verification_state),
          service_requests!inner (description, city_id)
        `)
        .eq("status", "sent")
        .order("created_at", { ascending: false });

      if (supabaseError) {
        console.error("Error loading proposals:", supabaseError);
        setError("Não foi possível carregar propostas.");
        setLoading(false);
        return;
      }

      const transformed = (data || []).map((p: any) => ({
        id: p.id,
        price_minor: p.price_minor,
        currency: p.currency || "BRL",
        message: p.message || "",
        status: p.status,
        created_at: p.created_at?.toString() || new Date().toISOString(),
        professional_name: p.professional_details?.business_name || "Profissional anônimo",
        professional_bio: p.professional_details?.bio || "",
        professional_verification: p.professional_details?.verification_state || "pending",
      }));

      setProposals(transformed);
      setLoading(false);
    }

    loadProposals();
  }, [supabase]);

  if (loading) {
    return (
      <div className="min-h-[300px] flex items-center justify-center">
        <span>Carregando propostas...</span>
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

  if (proposals.length === 0) {
    return (
      <EmptyState
        title="Nenhuma proposta recebida"
        description="Não há propostas no momento. Quando profissionais enviarem propostas para o seu serviço, elas aparecerão aqui."
        action={<Button variant="outline">Ver solicitações</Button>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Minhas Propostas</h1>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Atualizar
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {proposals.map((prop) => (
          <Card key={prop.id} className="p-5 border p-0 hover:border-accent transition-colors">
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0">
                <Card className="bg-surface-muted p-3 rounded-lg">
                  <span className="text-xl">
                    R$ {Number(prop.price_minor).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })} / {prop.currency}
                  </span>
                </Card>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-medium text-lg">{prop.professional_name}</h3>
                <p className="text-sm text-muted mb-2">Status: {prop.status}</p>
                <p className="text-sm text-muted line-clamp-2">{prop.professional_bio?.slice(0, 100) ?? ""}</p>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-border">
              <p className="text-sm text-muted mb-2">Descrição:</p>
              <p className="mt-1 text-muted line-clamp-3">{prop.message?.slice(0, 200) ?? ""}</p>

              <div className="mt-3 flex gap-2">
                {prop.status === "sent" && (
                  <>
                    <Button
                      onClick={() => acceptProposal(prop.id)}
                      variant="primary"
                    >
                      Aceitar
                    </Button>
                    <Button
                      onClick={() => declineProposal(prop.id)}
                      variant="secondary"
                    >
                      Recusar
                    </Button>
                  </>
                )}
                {prop.status !== "sent" && (
                  <span className="text-xs text-muted">Status: {prop.status}</span>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

async function acceptProposal(proposalId: string) {
  const supabase = useSupabase();
  const { data: userData } = await supabase.auth.getUser();

  if (!userData?.user) return;

  try {
    const { error } = await supabase.rpc("choose_proposal", {
      p_proposal_id: proposalId
    });

    if (error) {
      alert("Não foi possível aceitar: " + error.message);
      return;
    }

    alert("Proposta aceita! Conversa iniciada.");
    window.location.reload();
  } catch (err) {
    console.error("Error accepting proposal:", err);
    alert("Erro ao aceitar proposta.");
  }
}

async function declineProposal(proposalId: string) {
  const supabase = useSupabase();
  const { data: userData } = await supabase.auth.getUser();

  if (!userData?.user) return;

  try {
    // Update proposal status to declined
    const { error } = await supabase
      .from("proposals")
      .update({ status: "declined" })
      .eq("id", proposalId);

    if (error) {
      alert("Não foi possível recusar: " + error.message);
      return;
    }

    alert("Proposta recusada.");
    window.location.reload();
  } catch (err) {
    console.error("Error declining proposal:", err);
    alert("Erro ao recusar proposta.");
  }
}