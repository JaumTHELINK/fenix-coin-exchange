import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import CollectionCard from "@/components/collection/CollectionCard";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { isFinished, type CollectionRequest } from "@/lib/collections";
import { formatFC } from "@/lib/format";
import MobileCollectors from "./MobileCollectors";
import MobileRates from "./MobileRates";

type Action = "aprovar" | "cancelar" | "devolver";

const TEXT: Record<Action, { title: string; button: string; done: string }> = {
  aprovar: { title: "Aprovar e creditar?", button: "Aprovar", done: "Coleta aprovada e creditada" },
  cancelar: { title: "Cancelar esta coleta?", button: "Cancelar coleta", done: "Coleta cancelada" },
  devolver: { title: "Devolver para a fila?", button: "Devolver", done: "Coleta devolvida" },
};

const Requests = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<{ request: CollectionRequest; action: Action } | null>(null);

  const { data: requests = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-collections"],
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_collection_requests");
      if (error) throw error;
      return (data ?? []) as unknown as CollectionRequest[];
    },
  });

  const review = useMutation({
    mutationFn: async ({ request, action }: { request: CollectionRequest; action: Action }) => {
      const { error } = await supabase.rpc("admin_review_collection", { _request_id: request.id, _action: action, _expected_total: request.total_fc });
      if (error) throw error;
    },
    onSuccess: (_data, { action }) => {
      toast({ title: TEXT[action].done });
      if (action === "aprovar") for (const key of ["admin-profiles", "admin-transactions", "admin-reports-v3"]) queryClient.invalidateQueries({ queryKey: [key] });
    },
    onError: (error: Error) => toast({ title: "Não foi possível concluir", description: error.message, variant: "destructive" }),
    onSettled: () => {
      setPending(null);
      queryClient.invalidateQueries({ queryKey: ["admin-collections"] });
    },
  });

  if (isLoading) return <p className="py-8 text-center text-sm text-muted-foreground">Carregando coletas...</p>;
  if (isError) {
    return (
      <div className="space-y-3 py-8 text-center">
        <p className="text-sm text-destructive">Não foi possível carregar as coletas.</p>
        <Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button>
      </div>
    );
  }

  const groups = [
    { title: "Para aprovar", list: requests.filter((r) => r.status === "aguardando_aprovacao") },
    { title: "Em andamento", list: requests.filter((r) => !isFinished(r) && r.status !== "aguardando_aprovacao") },
    { title: "Encerradas", list: requests.filter(isFinished) },
  ];

  return (
    <div className="space-y-6">
      {groups.map(({ title, list }) => (
        <section key={title} className="space-y-3">
          <h3 className="font-semibold text-foreground">{title} ({list.length})</h3>
          {list.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma coleta.</p> : (
            <ul className="grid gap-4 lg:grid-cols-2">
              {list.map((r) => {
                const ask = (action: Action) => setPending({ request: r, action });
                return (
                  <CollectionCard key={r.id} request={r} title={r.resident_name || "Morador"}>
                    <p className="w-full text-xs text-muted-foreground">Coletor: {r.collector_name || "nenhum"}</p>
                    {["aguardando_aprovacao", "aguardando_confirmacao"].includes(r.status) && <Button size="sm" onClick={() => ask("aprovar")}>Aprovar {formatFC(r.total_fc)}</Button>}
                    {["aceito", "a_caminho"].includes(r.status) && r.origin === "pedido" && <Button size="sm" variant="outline" onClick={() => ask("devolver")}>Devolver à fila</Button>}
                    {!isFinished(r) && <Button size="sm" variant="outline" onClick={() => ask("cancelar")}>Cancelar</Button>}
                  </CollectionCard>
                );
              })}
            </ul>
          )}
        </section>
      ))}

      <AlertDialog open={!!pending} onOpenChange={(open) => { if (!open) setPending(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pending && TEXT[pending.action].title}</AlertDialogTitle>
            <AlertDialogDescription>
              {pending?.action === "aprovar" ? `${formatFC(pending.request.total_fc)} serão creditados para ${pending.request.resident_name || "o morador"}. Não dá para desfazer.`
                : pending?.action === "cancelar" ? "Nada será creditado. O morador e o coletor serão avisados."
                : "Outro coletor poderá aceitar. O morador será avisado."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={review.isPending}>Voltar</AlertDialogCancel>
            <Button disabled={review.isPending} onClick={() => pending && review.mutate(pending)}>{pending && TEXT[pending.action].button}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

const AdminMobileCollection = () => (
  <Tabs defaultValue="requests" className="space-y-4">
    <TabsList className="h-auto flex-wrap">
      <TabsTrigger value="requests">Coletas</TabsTrigger>
      <TabsTrigger value="collectors">Coletores</TabsTrigger>
      <TabsTrigger value="rates">Preços e limites</TabsTrigger>
    </TabsList>
    <TabsContent value="requests"><Requests /></TabsContent>
    <TabsContent value="collectors"><MobileCollectors /></TabsContent>
    <TabsContent value="rates"><MobileRates /></TabsContent>
  </Tabs>
);

export default AdminMobileCollection;
