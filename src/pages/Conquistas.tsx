import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Target, Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { useMaterialUnits } from "@/hooks/use-material-units";
import { useToast } from "@/hooks/use-toast";
import { achievements, recyclingFcInMonth } from "@/lib/achievements";
import { monthKey, monthLabel } from "@/lib/dates";
import { formatFC, formatNumber } from "@/lib/format";
import { levelProgress } from "@/lib/levels";
import { recycledTotals } from "@/lib/recycling";
import { parseQuantity } from "@/lib/simulator";
import { cn } from "@/lib/utils";

const Conquistas = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: units, isLoading: unitsLoading } = useMaterialUnits();
  const [goalInput, setGoalInput] = useState<string | null>(null);
  const [monthOnly, setMonthOnly] = useState(true);

  const { data: profile } = useQuery({
    queryKey: ["my-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("user_id", user!.id).single();
      if (error) throw error;
      return data;
    },
  });

  const { data: transactions, isLoading } = useQuery({
    queryKey: ["user-transactions", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("transactions").select("*").eq("user_id", user!.id);
      return data ?? [];
    },
  });

  const { data: ranking = [], isLoading: rankingLoading, isError: rankingError } = useQuery({
    queryKey: ["ranking", monthOnly, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("recycling_ranking", { _month_only: monthOnly });
      if (error) throw error;
      return data ?? [];
    },
  });

  const saveGoal = useMutation({
    mutationFn: async (goal: number) => {
      const { error } = await supabase.from("profiles").update({ monthly_goal_fc: goal }).eq("user_id", user!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      setGoalInput(null);
      toast({ title: "Meta salva!" });
    },
    onError: (error: Error) => toast({ title: "Não foi possível salvar a meta", description: error.message, variant: "destructive" }),
  });

  if (isLoading || unitsLoading) return <p className="py-20 text-center text-sm text-muted-foreground">Carregando...</p>;

  const txs = transactions ?? [];
  const materialUnits = units ?? new Map<string, string>();
  const level = levelProgress(recycledTotals(txs, materialUnits).kg ?? 0);
  const month = monthKey(new Date());
  const earned = recyclingFcInMonth(txs, month);
  const goal = profile?.monthly_goal_fc ? Number(profile.monthly_goal_fc) : null;
  const medals = achievements(txs, materialUnits);
  const newGoal = Math.round(parseQuantity(goalInput ?? "") * 100) / 100;
  const editing = goalInput !== null || !goal;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Metas e Conquistas</h1>
        <p className="text-sm text-muted-foreground">Seu progresso na reciclagem.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl bg-card p-6 shadow-card">
          <h2 className="flex items-center gap-2 font-semibold text-foreground"><Award className="h-5 w-5 text-primary" /> Nível: {level.current}</h2>
          <Progress value={level.percent} className="h-3" aria-label="Avanço até o próximo nível" />
          <p className="text-sm text-muted-foreground">
            {level.next ? `Faltam ${formatNumber(level.missingKg)} kg para ${level.next}.` : "Você chegou ao nível máximo!"}
          </p>
        </section>

        <section className="space-y-3 rounded-xl bg-card p-6 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold text-foreground"><Target className="h-5 w-5 text-primary" /> Meta de {monthLabel(month)}</h2>
            {goal && goalInput === null && <Button size="sm" variant="ghost" onClick={() => setGoalInput(formatNumber(goal).replace(/\./g, ""))}>Alterar</Button>}
          </div>
          {goal && (
            <>
              <Progress value={Math.min(100, (earned / goal) * 100)} className="h-3" aria-label="Avanço da meta do mês" />
              <p className="text-sm text-muted-foreground">
                {formatFC(earned)} de {formatFC(goal)} com reciclagem.{earned >= goal ? " Meta batida! 🎉" : ""}
              </p>
            </>
          )}
          {editing && (
            <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (newGoal > 0 && newGoal <= 100000) saveGoal.mutate(newGoal); }}>
              <Input className="w-32" inputMode="decimal" aria-label="Meta mensal em FC" placeholder="Ex.: 50" value={goalInput ?? ""} onChange={(e) => setGoalInput(e.target.value)} />
              <span className="text-sm text-muted-foreground">FC por mês</span>
              <Button type="submit" size="sm" disabled={!(newGoal > 0 && newGoal <= 100000) || saveGoal.isPending}>Salvar meta</Button>
              {goal && <Button type="button" size="sm" variant="ghost" onClick={() => setGoalInput(null)}>Cancelar</Button>}
            </form>
          )}
        </section>
      </div>

      <section className="space-y-3">
        <h2 className="font-semibold text-foreground">Medalhas ({medals.filter((m) => m.done).length} de {medals.length})</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {medals.map((m) => (
            <li key={m.id} className="rounded-xl bg-card p-4 shadow-card">
              <span aria-hidden className={cn("text-3xl", !m.done && "opacity-30 grayscale")}>{m.icon}</span>
              <p className="mt-2 text-sm font-semibold text-foreground">{m.title}</p>
              <p className="text-xs text-muted-foreground">{m.description}</p>
              {m.done ? (
                <p className="mt-2 text-xs font-medium text-primary">Conquistada</p>
              ) : (
                <>
                  <Progress value={(m.value / m.target) * 100} className="mt-3 h-1.5" aria-label={`Avanço de ${m.title}`} />
                  <p className="mt-1 text-xs tabular-nums text-muted-foreground">{formatNumber(m.value)} de {m.target}</p>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl bg-card p-6 shadow-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-semibold text-foreground"><Trophy className="h-5 w-5 text-primary" /> Ranking</h2>
          <div className="flex gap-2">
            <Button size="sm" variant={monthOnly ? "default" : "outline"} aria-pressed={monthOnly} onClick={() => setMonthOnly(true)}>Este mês</Button>
            <Button size="sm" variant={monthOnly ? "outline" : "default"} aria-pressed={!monthOnly} onClick={() => setMonthOnly(false)}>Geral</Button>
          </div>
        </div>
        {rankingLoading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Carregando ranking...</p>
        ) : rankingError ? (
          <p className="py-6 text-center text-sm text-destructive">Não foi possível carregar o ranking.</p>
        ) : ranking.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Ninguém reciclou neste período ainda. Que tal ser o primeiro?</p>
        ) : (
          <ol className="divide-y divide-border">
            {ranking.map((r, i) => (
              <li key={i} className={cn("flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-sm", r.is_me && "bg-accent font-semibold")}>
                <span className="flex min-w-0 items-center gap-3">
                  <span className="w-8 shrink-0 text-center tabular-nums">{["🥇", "🥈", "🥉"][Number(r.place) - 1] ?? `${r.place}º`}</span>
                  <span className="truncate text-foreground">{r.display_name}{r.is_me ? " (você)" : ""}</span>
                </span>
                <span className="shrink-0 tabular-nums text-primary">{formatFC(r.total_fc)}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-4 text-xs text-muted-foreground">
          Conta os FC ganhos com reciclagem. Seu nome {profile?.show_in_ranking ? "aparece" : "não aparece"} para outras pessoas.{" "}
          <Link to="/perfil" className="text-primary hover:underline">Alterar em Meu Perfil</Link>
        </p>
      </section>
    </div>
  );
};

export default Conquistas;
