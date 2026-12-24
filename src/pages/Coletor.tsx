import { useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Plus, Truck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import CollectionCard from "@/components/collection/CollectionCard";
import RecordCollection from "@/components/collection/RecordCollection";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import type { CollectionRequest } from "@/lib/collections";

interface Lists {
  available: CollectionRequest[];
  open: CollectionRequest[];
  history: CollectionRequest[];
}

const DONE_MESSAGE: Record<string, string> = {
  aceitar: "Coleta aceita! O endereço já está liberado.",
  a_caminho: "Morador avisado",
  devolver: "Coleta devolvida",
};

const Coletor = () => {
  const { user, isColetor, loading } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [recording, setRecording] = useState<{ request: CollectionRequest | null } | null>(null);

  const { data: collector } = useQuery({
    queryKey: ["my-collector", user?.id],
    enabled: !!user && isColetor,
    queryFn: async () => {
      const { data, error } = await supabase.from("mobile_collectors").select("*").eq("user_id", user!.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["collector-requests", user?.id],
    enabled: !!user && isColetor,
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("collector_requests");
      if (error) throw error;
      return data as unknown as Lists;
    },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["collector-requests"] });

  const update = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: string }) => {
      const { error } = await supabase.rpc("collector_update_request", { _request_id: id, _action: action });
      if (error) throw error;
    },
    onSuccess: (_data, { action }) => { refresh(); toast({ title: DONE_MESSAGE[action] }); },
    onError: (e: Error) => { refresh(); toast({ title: "Não foi possível concluir", description: e.message, variant: "destructive" }); },
  });

  if (loading) return null;
  if (!isColetor) return <Navigate to="/dashboard" replace />;
  const act = (id: string, action: string) => update.mutate({ id, action });

  const section = (title: string, list: CollectionRequest[], empty: string, actions?: (r: CollectionRequest) => ReactNode) => (
    <section className="space-y-3">
      <h2 className="font-semibold text-foreground">{title} ({list.length})</h2>
      {list.length === 0 ? <p className="rounded-xl bg-card p-5 text-sm text-muted-foreground shadow-card">{empty}</p> : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {list.map((r) => <CollectionCard key={r.id} request={r} title={r.resident_name || r.neighborhood}>{actions?.(r)}</CollectionCard>)}
        </ul>
      )}
    </section>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"><Truck className="h-6 w-6 text-muted-foreground" /> Coleta Móvel</h1>
          {collector && <p className="text-sm text-muted-foreground">Seus bairros: {collector.neighborhoods.join(", ")}</p>}
        </div>
        <Button onClick={() => setRecording({ request: null })} disabled={!collector || !data}><Plus className="mr-2 h-4 w-4" /> Coleta avulsa</Button>
      </div>

      {isLoading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Carregando coletas...</p>
      ) : error || !data ? (
        <div className="space-y-3 py-12 text-center">
          <p className="text-sm text-destructive">{error?.message ?? "Não foi possível carregar as coletas."}</p>
          <Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button>
        </div>
      ) : (
        <>
          {section("Minhas coletas", data.open, "Nenhuma coleta em andamento.", (r) => (
            <>
              {r.address && (
                <Button asChild size="sm" variant="outline">
                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${r.address}, ${r.neighborhood}`)}`} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="mr-1 h-3 w-3" /> Mapa
                  </a>
                </Button>
              )}
              {r.status === "aceito" && <Button size="sm" disabled={update.isPending} onClick={() => act(r.id, "a_caminho")}>Estou a caminho</Button>}
              <Button size="sm" variant={r.status === "a_caminho" ? "default" : "outline"} onClick={() => setRecording({ request: r })}>
                {r.status === "aguardando_confirmacao" ? "Corrigir registro" : "Registrar coleta"}
              </Button>
              {r.status !== "aguardando_confirmacao" && (
                <Button size="sm" variant="ghost" disabled={update.isPending} onClick={() => act(r.id, "devolver")}>{r.origin === "avulsa" ? "Cancelar" : "Não posso ir"}</Button>
              )}
            </>
          ))}
          {section("Disponíveis nos seus bairros", data.available, "Nenhum pedido novo agora.", (r) => (
            <Button size="sm" disabled={update.isPending} onClick={() => act(r.id, "aceitar")}>Aceitar coleta</Button>
          ))}
          {section("Últimas encerradas", data.history, "Nenhuma coleta encerrada ainda.")}
        </>
      )}

      {recording && collector && (
        <RecordCollection request={recording.request} neighborhoods={collector.neighborhoods} onClose={() => setRecording(null)} onDone={() => { setRecording(null); refresh(); }} />
      )}
    </div>
  );
};

export default Coletor;
