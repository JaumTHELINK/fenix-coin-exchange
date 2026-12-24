import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Truck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import CollectionCard from "@/components/collection/CollectionCard";
import CollectorPhoto from "@/components/collection/CollectorPhoto";
import QuantityFields from "@/components/collection/QuantityFields";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useMobileRates, useMobileSettings } from "@/hooks/use-mobile-rates";
import { useToast } from "@/hooks/use-toast";
import { canCancel, localDay, PERIOD_LABEL, toItems, totalFC, type CollectionRequest, type Quantities } from "@/lib/collections";
import { formatFC } from "@/lib/format";
import { formatPhone, validatePhone } from "@/lib/validation";

type Answer = { request: CollectionRequest; action: "cancelar" | "contestar" };

const ColetaEmCasa = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: rates = [], isLoading: ratesLoading } = useMobileRates();
  const { data: settings } = useMobileSettings();
  const [quantities, setQuantities] = useState<Quantities>({});
  const [form, setForm] = useState({ neighborhood: "", address: "", phone: "", date: localDay(1), period: "qualquer", notes: "" });
  const [answer, setAnswer] = useState<Answer | null>(null);

  const { data: areas = [], isLoading: areasLoading, isError: areasError } = useQuery({
    queryKey: ["mobile-areas", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("mobile_collection_areas");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: requests = [], isError, refetch } = useQuery({
    queryKey: ["my-collections", user?.id],
    enabled: !!user,
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_collection_requests");
      if (error) throw error;
      return (data ?? []) as unknown as CollectionRequest[];
    },
  });

  const { data: profile } = useQuery({
    queryKey: ["my-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("user_id", user!.id).single();
      if (error) throw error;
      return data;
    },
  });
  const savedPhone = profile?.phone;
  useEffect(() => {
    if (savedPhone) setForm((f) => (f.phone ? f : { ...f, phone: savedPhone }));
  }, [savedPhone]);

  const refresh = () => {
    for (const key of ["my-collections", "profile", "my-profile", "user-transactions", "notifications"]) queryClient.invalidateQueries({ queryKey: [key] });
  };
  const onError = (error: Error) => {
    refresh();
    toast({ title: "Não foi possível concluir", description: error.message, variant: "destructive" });
  };

  const send = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("request_collection", {
        _neighborhood: form.neighborhood, _address: form.address, _phone: form.phone, _preferred_date: form.date,
        _period: form.period, _notes: form.notes, _items: toItems(rates, quantities),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setQuantities({});
      setForm((f) => ({ ...f, notes: "" }));
      refresh();
      toast({ title: "Coleta pedida!", description: "Você recebe um aviso quando um coletor aceitar." });
    },
    onError,
  });

  const confirm = useMutation({
    mutationFn: async ({ request, accept }: { request: CollectionRequest; accept: boolean }) => {
      const { data, error } = await supabase.rpc("confirm_collection", { _request_id: request.id, _accept: accept, _expected_total: request.total_fc! });
      if (error) throw error;
      return data;
    },
    onSuccess: (status, { request }) => {
      setAnswer(null);
      refresh();
      toast(status === "concluido"
        ? { title: `Você ganhou ${formatFC(request.total_fc)}!` }
        : status === "aguardando_aprovacao"
          ? { title: "Coleta confirmada", description: "O valor será creditado depois da análise do administrador." }
          : { title: "Coletor avisado", description: "Ele vai conferir e registrar de novo." });
    },
    onError,
  });

  const cancel = useMutation({
    mutationFn: async (request: CollectionRequest) => {
      const { error } = await supabase.rpc("cancel_collection", { _request_id: request.id });
      if (error) throw error;
    },
    onSuccess: () => {
      setAnswer(null);
      refresh();
      toast({ title: "Coleta cancelada" });
    },
    onError,
  });

  const total = totalFC(rates, quantities);
  const minimum = Number(settings?.min_request_fc ?? 0);
  const schedules = areas.find((a) => a.neighborhood === form.neighborhood)?.schedules ?? [];
  const missing = !form.neighborhood ? "Escolha o bairro."
    : form.address.trim().length < 5 ? "Informe o endereço completo."
    : !validatePhone(form.phone) ? "Informe um telefone com DDD."
    : !form.date ? "Escolha uma data."
    : total <= 0 ? "Informe a quantidade de ao menos um material."
    : total < minimum ? `O pedido mínimo é de ${formatFC(minimum)}. Faltam ${formatFC(minimum - total)}.` : null;
  const available = areas.length > 0 && rates.length > 0;
  const busy = confirm.isPending || cancel.isPending;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground"><Truck className="h-6 w-6 text-muted-foreground" /> Coleta em Casa</h1>
        <p className="text-sm text-muted-foreground">
          Um coletor busca seus recicláveis. Os valores são menores que os do ponto de coleta. <Link to="/pontos" className="text-primary hover:underline">Comparar preços</Link>
        </p>
      </div>

      {isError ? (
        <div className="space-y-3 rounded-xl bg-card p-6 text-center shadow-card">
          <p className="text-sm text-destructive">Não foi possível carregar suas coletas.</p>
          <Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button>
        </div>
      ) : requests.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold text-foreground">Minhas coletas</h2>
          <ul className="grid gap-4 lg:grid-cols-2">
            {requests.map((r) => (
              <CollectionCard key={r.id} request={r} title={r.status === "aguardando_confirmacao" ? "Confira e confirme" : "Coleta em casa"}>
                {r.collector_name && ["aceito", "a_caminho", "aguardando_confirmacao"].includes(r.status) && (
                  <div className="flex w-full items-center gap-3 rounded-lg bg-accent p-3">
                    <CollectorPhoto path={r.collector_photo} name={r.collector_name} />
                    <p className="text-sm text-accent-foreground">Seu coletor é <strong>{r.collector_name}</strong>.</p>
                  </div>
                )}
                {r.status === "aguardando_confirmacao" && (
                  <>
                    <Button size="sm" disabled={busy} onClick={() => confirm.mutate({ request: r, accept: true })}>Confirmar {formatFC(r.total_fc)}</Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => setAnswer({ request: r, action: "contestar" })}>Está errado</Button>
                  </>
                )}
                {canCancel(r) && <Button size="sm" variant="outline" disabled={busy} onClick={() => setAnswer({ request: r, action: "cancelar" })}>Cancelar coleta</Button>}
              </CollectionCard>
            ))}
          </ul>
        </section>
      )}

      {ratesLoading || areasLoading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Carregando...</p>
      ) : !available ? (
        <p className="rounded-xl bg-card p-6 text-sm text-muted-foreground shadow-card">
          {areasError ? "Não foi possível carregar os bairros atendidos." : "Ainda não há coletores atendendo em casa."}{" "}
          <Link to="/pontos" className="text-primary hover:underline">Ver pontos de coleta</Link>
        </p>
      ) : (
        <form className="grid gap-6 lg:grid-cols-2" onSubmit={(e) => { e.preventDefault(); if (!missing && !send.isPending) send.mutate(); }}>
          <section className="rounded-xl bg-card p-5 shadow-card">
            <h2 className="font-semibold text-foreground">O que você tem?</h2>
            <p className="text-xs text-muted-foreground">Quantidade aproximada. O coletor pesa na hora.</p>
            <QuantityFields rates={rates} value={quantities} onChange={setQuantities} />
          </section>
          <section className="space-y-4 rounded-xl bg-card p-5 shadow-card">
            <h2 className="font-semibold text-foreground">Onde e quando?</h2>
            <div className="space-y-2">
              <Label>Bairro</Label>
              <Select value={form.neighborhood} onValueChange={(neighborhood) => setForm((f) => ({ ...f, neighborhood }))}>
                <SelectTrigger aria-label="Bairro"><SelectValue placeholder="Escolha o bairro" /></SelectTrigger>
                <SelectContent>{areas.map((a) => <SelectItem key={a.neighborhood} value={a.neighborhood}>{a.neighborhood}</SelectItem>)}</SelectContent>
              </Select>
              {schedules.length > 0 && <p className="text-xs text-muted-foreground">Horários dos coletores: {schedules.join("; ")}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">Endereço</Label>
              <Input id="address" autoComplete="street-address" maxLength={300} placeholder="Rua, número e complemento" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
              <p className="text-xs text-muted-foreground">Só aparece para o coletor depois que ele aceitar.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="phone">Telefone</Label>
                <Input id="phone" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: formatPhone(e.target.value) }))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="date">Data</Label>
                <Input id="date" type="date" min={localDay()} max={localDay(30)} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Período</Label>
                <Select value={form.period} onValueChange={(period) => setForm((f) => ({ ...f, period }))}>
                  <SelectTrigger aria-label="Período"><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(PERIOD_LABEL).map(([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Observação (opcional)</Label>
              <Textarea id="notes" maxLength={500} rows={2} placeholder="Ex.: portão azul, tocar a campainha" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            </div>
            <div className="flex items-center justify-between rounded-lg bg-accent p-3" aria-live="polite">
              <span className="text-sm text-accent-foreground">Estimativa</span>
              <span className="font-bold tabular-nums text-primary">{formatFC(total)}</span>
            </div>
            {missing && <p className="text-xs text-muted-foreground">{missing}</p>}
            <Button type="submit" className="w-full" disabled={!!missing || send.isPending}>{send.isPending ? "Enviando..." : "Pedir coleta"}</Button>
          </section>
        </form>
      )}

      <AlertDialog open={!!answer} onOpenChange={(open) => { if (!open) setAnswer(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{answer?.action === "cancelar" ? "Cancelar esta coleta?" : "O registro está errado?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {answer?.action === "cancelar" ? "O coletor será avisado, se já tiver aceitado." : "O coletor será avisado para conferir e registrar de novo. Nada é creditado até você confirmar."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Voltar</AlertDialogCancel>
            <Button disabled={busy} onClick={() => answer && (answer.action === "cancelar" ? cancel.mutate(answer.request) : confirm.mutate({ request: answer.request, accept: false }))}>
              {answer?.action === "cancelar" ? "Cancelar coleta" : "Pedir correção"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ColetaEmCasa;
