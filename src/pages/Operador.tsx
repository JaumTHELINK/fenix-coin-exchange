import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Recycle, UserRound, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import CodeInput from "@/components/codes/CodeInput";
import PickupConfirm from "@/components/codes/PickupConfirm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useActiveRates } from "@/hooks/use-active-rates";
import { useToast } from "@/hooks/use-toast";
import { formatCode } from "@/lib/codes";
import { formatFC, formatNumber } from "@/lib/format";
import { normalizeUnit } from "@/lib/recycling";
import { parseQuantity, simulateFC } from "@/lib/simulator";

interface Recycler {
  user_id: string;
  full_name: string;
  member_code: string;
}

const Operador = () => {
  const { user, isOperador, loading } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [recycler, setRecycler] = useState<Recycler | null>(null);
  const [chosenPoint, setChosenPoint] = useState("");
  const [materialId, setMaterialId] = useState("");
  const [quantity, setQuantity] = useState("");

  const { data: points = [], isLoading: pointsLoading } = useQuery({
    queryKey: ["operator-points", user?.id],
    enabled: !!user && isOperador,
    queryFn: async () => {
      const { data: links, error } = await supabase.from("collection_point_operators").select("collection_point_id").eq("user_id", user!.id);
      if (error) throw error;
      const { data, error: pointsError } = await supabase.from("collection_points").select("id, name")
        .in("id", (links ?? []).map((l) => l.collection_point_id)).eq("active", true).order("name");
      if (pointsError) throw pointsError;
      return data ?? [];
    },
  });

  const { data: rates = [] } = useActiveRates();

  const { data: records = [] } = useQuery({
    queryKey: ["operator-records", user?.id],
    enabled: !!user && isOperador,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("operator_recent_records");
      if (error) throw error;
      return data ?? [];
    },
  });

  const find = useMutation({
    mutationFn: async (code: string) => {
      const { data, error } = await supabase.rpc("find_recycler", { _code: code });
      if (error) throw error;
      return data as unknown as Recycler;
    },
    onSuccess: setRecycler,
    onError: (error: Error) => toast({ title: "Reciclador não identificado", description: error.message, variant: "destructive" }),
  });

  const pointId = points.some((p) => p.id === chosenPoint) ? chosenPoint : points[0]?.id ?? "";
  const rate = rates.find((r) => r.id === materialId);
  const amount = parseQuantity(quantity);
  const fc = rate ? simulateFC(amount, rate) : 0;

  const record = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("operator_record_recycling", {
        _user_id: recycler!.user_id, _material_id: materialId, _quantity: amount, _collection_point_id: pointId,
      });
      if (error) throw error;
      return data as unknown as { amount: number };
    },
    onSuccess: ({ amount: credited }) => {
      toast({ title: `${formatFC(credited)} creditados`, description: `Para ${recycler?.full_name}. Você pode registrar outro material.` });
      setMaterialId("");
      setQuantity("");
      queryClient.invalidateQueries({ queryKey: ["operator-records"] });
    },
    onError: (error: Error) => toast({ title: "Não foi possível registrar", description: error.message, variant: "destructive" }),
  });

  if (loading) return null;
  if (!isOperador) return <Navigate to="/dashboard" replace />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Registrar Coleta</h1>
        <p className="text-sm text-muted-foreground">Registre materiais recebidos e entregue pedidos da Loja Ecoteiner.</p>
      </div>

      {!pointsLoading && points.length === 0 ? (
        <p className="rounded-xl bg-card p-6 text-sm text-muted-foreground shadow-card">Nenhum ponto de coleta ativo está vinculado a você. Fale com um administrador.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-4 rounded-xl bg-card p-5 shadow-card">
            <h2 className="flex items-center gap-2 font-semibold text-foreground"><Recycle className="h-5 w-5 text-primary" /> Registrar reciclagem</h2>

            <div className="space-y-2">
              <Label>Ponto de coleta</Label>
              <Select value={pointId} onValueChange={setChosenPoint}>
                <SelectTrigger aria-label="Ponto de coleta"><SelectValue placeholder="Selecione o ponto" /></SelectTrigger>
                <SelectContent>{points.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            {!recycler ? (
              <div className="space-y-2">
                <Label>Reciclador</Label>
                <CodeInput kind="recycler" placeholder="Código ou CPF/CNPJ" loading={find.isPending} onCode={(code) => find.mutate(code)} />
                <p className="text-xs text-muted-foreground">O código fica em Meu Perfil, no celular da pessoa.</p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 rounded-lg bg-accent p-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <UserRound className="h-5 w-5 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{recycler.full_name || "Sem nome"}</p>
                      <p className="font-mono text-xs text-muted-foreground">{formatCode(recycler.member_code)}</p>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => { setRecycler(null); setMaterialId(""); setQuantity(""); }} disabled={record.isPending}>
                    <X className="mr-1 h-4 w-4" /> Trocar
                  </Button>
                </div>
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (fc > 0 && pointId && !record.isPending) record.mutate(); }}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Material</Label>
                      <Select value={materialId} onValueChange={setMaterialId}>
                        <SelectTrigger aria-label="Material"><SelectValue placeholder="Selecione" /></SelectTrigger>
                        <SelectContent>{rates.map((r) => <SelectItem key={r.id} value={r.id}>{r.material}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="quantity">Quantidade{rate ? ` (${normalizeUnit(rate.unit)})` : ""}</Label>
                      <Input id="quantity" inputMode="decimal" placeholder="Ex.: 5,5" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
                    </div>
                  </div>
                  <Button type="submit" className="w-full" disabled={fc <= 0 || !pointId || record.isPending}>
                    {record.isPending ? "Registrando..." : fc > 0 ? `Creditar ${formatFC(fc)}` : "Creditar"}
                  </Button>
                </form>
              </>
            )}
          </section>

          <PickupConfirm />
        </div>
      )}

      <section className="rounded-xl bg-card p-5 shadow-card">
        <h2 className="mb-3 font-semibold text-foreground">Meus últimos registros</h2>
        {records.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum registro ainda.</p>
        ) : (
          <ul className="divide-y divide-border">
            {records.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{r.recycler_name || "Sem nome"}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatNumber(r.quantity)} {normalizeUnit(r.unit)} de {r.material} · {r.point_name} · {new Date(r.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                  </p>
                </div>
                <span className="shrink-0 font-bold tabular-nums text-primary">+{formatFC(r.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default Operador;
