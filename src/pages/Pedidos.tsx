import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, QrCode } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CodeCard from "@/components/codes/CodeCard";
import { formatFC } from "@/lib/format";
import { orderGroup } from "@/lib/orders";
import { cn } from "@/lib/utils";

const FILTERS = [
  { id: "all", label: "Todos" },
  { id: "pendente", label: "Pendentes" },
  { id: "entregue", label: "Entregues" },
  { id: "cancelado", label: "Cancelados" },
] as const;

const STATUS = {
  pendente: { label: "Aguardando retirada", variant: "secondary" },
  separacao: { label: "Em separação", variant: "secondary" },
  enviado: { label: "Enviado", variant: "secondary" },
  entregue: { label: "Entregue", variant: "default" },
  cancelado: { label: "Cancelado", variant: "destructive" },
} as const;

const Pedidos = () => {
  const { user } = useAuth();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const { data: orders = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["my-orders", user?.id],
    enabled: !!user,
    // Atualiza sozinho enquanto a pessoa espera a confirmação no balcão.
    refetchInterval: 15000,
    queryFn: async () => {
      const [store, system, codes, stores] = await Promise.all([
        supabase.from("orders").select("*").eq("customer_id", user!.id).order("created_at", { ascending: false }),
        supabase.from("system_orders").select("*").eq("customer_id", user!.id).order("created_at", { ascending: false }),
        supabase.from("order_pickup_codes").select("*").eq("customer_id", user!.id),
        supabase.from("stores").select("id, name, address"),
      ]);
      const error = store.error ?? system.error ?? codes.error ?? stores.error;
      if (error) throw error;
      const codeOf = new Map((codes.data ?? []).map((c) => [c.order_id ?? c.system_order_id, c.code]));
      const storeOf = new Map((stores.data ?? []).map((s) => [s.id, s]));
      return [
        ...(store.data ?? []).map((o) => ({
          ...o,
          seller: storeOf.get(o.store_id)?.name ?? "Loja parceira",
          place: storeOf.get(o.store_id)?.address ?? null,
          code: codeOf.get(o.id) ?? null,
        })),
        ...(system.data ?? []).map((o) => ({ ...o, seller: "Loja Ecoteiner", place: null, code: codeOf.get(o.id) ?? null })),
      ].sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
  });

  const visible = orders.filter((o) => filter === "all" || (filter === "pendente" ? orderGroup(o) === "pending" : o.status === filter));
  const selected = orders.find((o) => o.id === openId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Meus Pedidos</h1>
        <p className="text-sm text-muted-foreground">Acompanhe seus resgates e mostre o código na hora de retirar.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
              filter === f.id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Carregando pedidos...</p>
      ) : isError ? (
        <div className="space-y-3 py-12 text-center">
          <p className="text-sm text-destructive">Não foi possível carregar seus pedidos.</p>
          <Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl bg-card py-16 text-center shadow-card">
          <ClipboardList className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Nenhum pedido por aqui.</p>
          <Link to="/loja" className="text-sm font-medium text-primary hover:underline">Ver a loja</Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card p-4 shadow-card">
              <div className="min-w-0">
                <p className="font-medium text-foreground">{o.quantity}x {o.product_name}</p>
                <p className="text-xs text-muted-foreground">
                  {o.seller} · {new Date(o.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                </p>
                <p className="mt-1 text-sm font-bold tabular-nums text-primary">{formatFC(o.total_fc)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={STATUS[o.status].variant}>{STATUS[o.status].label}</Badge>
                {orderGroup(o) === "pending" && o.code && (
                  <Button size="sm" onClick={() => setOpenId(o.id)}>
                    <QrCode className="mr-2 h-4 w-4" /> Código de retirada
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setOpenId(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{selected?.status === "entregue" ? "Pedido entregue!" : "Código de retirada"}</DialogTitle>
            <DialogDescription>
              {selected?.quantity}x {selected?.product_name} · {selected?.seller}
              {selected?.place ? ` · ${selected.place}` : ""}
            </DialogDescription>
          </DialogHeader>
          {selected && orderGroup(selected) === "pending" && selected.code ? (
            <>
              <CodeCard kind="pickup" code={selected.code} />
              <p className="text-center text-xs text-muted-foreground">Mostre só quando estiver recebendo o produto. O código confirma a entrega.</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Este pedido não está mais aguardando retirada.</p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Pedidos;
