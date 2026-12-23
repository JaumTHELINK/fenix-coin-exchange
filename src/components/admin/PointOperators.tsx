import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, UserPlus, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

interface Props {
  point: { id: string; name: string } | null;
  onClose: () => void;
}

/** Pessoas autorizadas a registrar reciclagem em um ponto de coleta. */
const PointOperators = ({ point, onClose }: Props) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");

  const { data: profiles = [] } = useQuery({
    queryKey: ["admin-profiles"],
    enabled: !!point,
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("*").order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const { data: operatorIds = [] } = useQuery({
    queryKey: ["point-operators", point?.id],
    enabled: !!point,
    queryFn: async () => {
      const { data, error } = await supabase.from("collection_point_operators").select("user_id").eq("collection_point_id", point!.id);
      if (error) throw error;
      return (data ?? []).map((o) => o.user_id);
    },
  });

  const change = useMutation({
    mutationFn: async ({ userId, add }: { userId: string; add: boolean }) => {
      const table = supabase.from("collection_point_operators");
      const { error } = add
        ? await table.insert({ user_id: userId, collection_point_id: point!.id })
        : await table.delete().eq("user_id", userId).eq("collection_point_id", point!.id);
      if (error && error.code !== "23505") throw error;
    },
    onSuccess: (_data, { add }) => {
      queryClient.invalidateQueries({ queryKey: ["point-operators"] });
      setSearch("");
      toast({ title: add ? "Operador adicionado" : "Operador removido", description: add ? "A pessoa precisa recarregar a página para ver o menu." : undefined });
    },
    onError: (error: Error) => toast({ title: "Erro", description: error.message, variant: "destructive" }),
  });

  const term = search.trim().toLowerCase();
  const matches = term.length < 2 ? [] : profiles
    .filter((p) => p.is_active && !operatorIds.includes(p.user_id) && (p.full_name.toLowerCase().includes(term) || (p.cpf ?? "").includes(term)))
    .slice(0, 5);
  const operators = operatorIds.map((id) => ({ id, profile: profiles.find((p) => p.user_id === id) }));

  return (
    <Dialog open={!!point} onOpenChange={(open) => { if (!open) { setSearch(""); onClose(); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Operadores de {point?.name}</DialogTitle>
          <DialogDescription>Podem creditar reciclagem neste ponto e entregar pedidos da Loja Ecoteiner. Não acessam o painel admin.</DialogDescription>
        </DialogHeader>
        <ul className="divide-y divide-border rounded-lg border border-border">
          {operators.length === 0 && <li className="p-3 text-sm text-muted-foreground">Nenhum operador neste ponto.</li>}
          {operators.map(({ id, profile }) => (
            <li key={id} className="flex items-center justify-between gap-2 p-3 text-sm">
              <span className="min-w-0 truncate text-foreground">
                {profile?.full_name || profile?.cpf || "Usuário"}{profile && !profile.is_active ? " (inativo)" : ""}
              </span>
              <Button size="sm" variant="ghost" disabled={change.isPending} onClick={() => change.mutate({ userId: id, add: false })}>
                <X className="mr-1 h-3 w-3" /> Remover
              </Button>
            </li>
          ))}
        </ul>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-10" aria-label="Buscar pessoa" placeholder="Buscar pessoa por nome ou CPF" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {matches.map((p) => (
          <div key={p.user_id} className="flex items-center justify-between gap-2 text-sm">
            <span className="min-w-0 truncate text-foreground">{p.full_name || "Sem nome"} <span className="text-xs text-muted-foreground">{p.cpf}</span></span>
            <Button size="sm" variant="outline" disabled={change.isPending} onClick={() => change.mutate({ userId: p.user_id, add: true })}>
              <UserPlus className="mr-1 h-3 w-3" /> Adicionar
            </Button>
          </div>
        ))}
        {term.length >= 2 && matches.length === 0 && <p className="text-sm text-muted-foreground">Ninguém encontrado.</p>}
      </DialogContent>
    </Dialog>
  );
};

export default PointOperators;
