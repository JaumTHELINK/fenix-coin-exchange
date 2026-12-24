import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import CollectorPhoto from "@/components/collection/CollectorPhoto";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMobileRates } from "@/hooks/use-mobile-rates";
import { useToast } from "@/hooks/use-toast";
import { compressImage } from "@/lib/compress-image";

interface Collector {
  user_id: string;
  neighborhoods: string[];
  material_ids: string[];
  schedule: string;
  photo_path: string | null;
  active: boolean;
}

interface Person { user_id: string; full_name: string; cpf: string | null; is_active: boolean }

const splitNeighborhoods = (text: string) => {
  const seen = new Set<string>();
  return text.split(/[,\n;]/).map((n) => n.trim()).filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()));
};

/** Montado só enquanto aberto, para carregar sempre os dados atuais. */
const CollectorForm = ({ collector, people, onClose, onSaved }: { collector: Collector | null; people: Person[]; onClose: () => void; onSaved: () => void }) => {
  const { toast } = useToast();
  const { data: rates = [] } = useMobileRates();
  const [person, setPerson] = useState<Person | null>(collector ? people.find((p) => p.user_id === collector.user_id) ?? null : null);
  const [search, setSearch] = useState("");
  const [neighborhoods, setNeighborhoods] = useState(collector?.neighborhoods.join(", ") ?? "");
  const [schedule, setSchedule] = useState(collector?.schedule ?? "");
  const [materials, setMaterials] = useState<string[]>(collector?.material_ids ?? []);
  const [photo, setPhoto] = useState<File | null>(null);
  const userId = collector?.user_id ?? person?.user_id;
  const list = splitNeighborhoods(neighborhoods);

  const save = useMutation({
    mutationFn: async () => {
      let photo_path = collector?.photo_path ?? null;
      if (photo) {
        const { file } = await compressImage(photo);
        photo_path = `${crypto.randomUUID()}.${file.type.split("/")[1]}`;
        const { error } = await supabase.storage.from("collector-photos").upload(photo_path, file);
        if (error) throw error;
      }
      const values = { neighborhoods: list, schedule: schedule.trim(), material_ids: materials, photo_path };
      const { error } = collector
        ? await supabase.from("mobile_collectors").update(values).eq("user_id", collector.user_id)
        : await supabase.from("mobile_collectors").insert({ ...values, user_id: userId! });
      if (error) {
        if (photo && photo_path) await supabase.storage.from("collector-photos").remove([photo_path]);
        throw error;
      }
      if (photo && collector?.photo_path) await supabase.storage.from("collector-photos").remove([collector.photo_path]);
    },
    onSuccess: () => {
      toast({ title: "Coletor salvo!", description: collector ? undefined : "A pessoa precisa recarregar a página para ver o menu Coleta Móvel." });
      onSaved();
    },
    onError: (error: Error) => toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }),
  });

  const term = search.trim().toLowerCase();
  const matches = term.length < 2 ? [] : people.filter((p) => p.is_active && (p.full_name.toLowerCase().includes(term) || (p.cpf ?? "").includes(term))).slice(0, 5);

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{collector ? "Editar coletor" : "Novo coletor"}</DialogTitle>
          <DialogDescription>Coletores buscam recicláveis nas casas. Não acessam o painel admin.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (userId && list.length) save.mutate(); }}>
          {userId ? (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-accent p-3 text-sm">
              <span className="min-w-0 truncate font-medium text-foreground">{person?.full_name || person?.cpf || "Usuário"}</span>
              {!collector && <Button type="button" size="sm" variant="ghost" onClick={() => setPerson(null)}>Trocar</Button>}
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="collector-search">Pessoa</Label>
              <Input id="collector-search" placeholder="Buscar por nome ou CPF" value={search} onChange={(e) => setSearch(e.target.value)} />
              {matches.map((p) => (
                <Button key={p.user_id} type="button" variant="outline" className="w-full justify-between" onClick={() => setPerson(p)}>
                  <span className="truncate">{p.full_name || "Sem nome"}</span> <span className="text-xs text-muted-foreground">{p.cpf}</span>
                </Button>
              ))}
              {term.length >= 2 && matches.length === 0 && <p className="text-sm text-muted-foreground">Ninguém encontrado. A pessoa precisa ter conta e não ser coletora ainda.</p>}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="collector-areas">Bairros atendidos</Label>
            <Textarea id="collector-areas" rows={2} placeholder="Centro, Vila Nova, Jardim América" value={neighborhoods} onChange={(e) => setNeighborhoods(e.target.value)} />
            <p className="text-xs text-muted-foreground">Separe por vírgula. Use a mesma escrita para todos os coletores.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="collector-schedule">Dias e horários</Label>
            <Input id="collector-schedule" maxLength={120} placeholder="Seg a sex, 8h às 17h" value={schedule} onChange={(e) => setSchedule(e.target.value)} />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Materiais aceitos</legend>
            <p className="text-xs text-muted-foreground">{rates.length ? "Sem nada marcado, aceita todos." : "Defina antes os preços da coleta em casa."}</p>
            {rates.map((r) => (
              <div key={r.id} className="flex items-center gap-2">
                <Checkbox id={`mat-${r.id}`} checked={materials.includes(r.id)} onCheckedChange={(c) => setMaterials((m) => (c === true ? [...m, r.id] : m.filter((id) => id !== r.id)))} />
                <Label htmlFor={`mat-${r.id}`} className="font-normal">{r.material}</Label>
              </div>
            ))}
          </fieldset>
          <div className="space-y-2">
            <Label htmlFor="collector-photo">Foto</Label>
            <Input id="collector-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            <p className="text-xs text-muted-foreground">Só aparece para o morador que o coletor está atendendo.</p>
          </div>
          <Button type="submit" className="w-full" disabled={!userId || !list.length || save.isPending}>{save.isPending ? "Salvando..." : "Salvar"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

const MobileCollectors = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<{ collector: Collector | null } | null>(null);

  const { data: people = [] } = useQuery({
    queryKey: ["admin-profiles"],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("*").order("created_at", { ascending: false });
      return data ?? [];
    },
  });
  const { data: collectors = [], isLoading, isError } = useQuery({
    queryKey: ["mobile-collectors"],
    queryFn: async () => {
      const { data, error } = await supabase.from("mobile_collectors").select("*").order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const refresh = () => {
    for (const key of ["mobile-collectors", "admin-collections", "mobile-areas"]) queryClient.invalidateQueries({ queryKey: [key] });
  };

  const toggle = useMutation({
    mutationFn: async (c: Collector) => {
      const { error } = await supabase.from("mobile_collectors").update({ active: !c.active }).eq("user_id", c.user_id);
      if (error) throw error;
    },
    onSuccess: (_data, c) => {
      refresh();
      toast({ title: c.active ? "Coletor pausado" : "Coletor reativado", description: c.active ? "As coletas que ele tinha aceitado voltaram para a fila." : undefined });
    },
    onError: (error: Error) => toast({ title: "Erro", description: error.message, variant: "destructive" }),
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button onClick={() => setEditing({ collector: null })}><Plus className="mr-2 h-4 w-4" /> Novo coletor</Button></div>
      {isLoading ? <p className="text-sm text-muted-foreground">Carregando coletores...</p>
        : isError ? <p className="text-sm text-destructive">Não foi possível carregar os coletores.</p>
        : collectors.length === 0 ? <p className="rounded-xl bg-card p-6 text-sm text-muted-foreground shadow-card">Nenhum coletor cadastrado.</p> : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {collectors.map((c) => {
            const person = people.find((p) => p.user_id === c.user_id);
            const name = person?.full_name || person?.cpf || "Usuário";
            return (
              <li key={c.user_id} className="flex gap-4 rounded-xl bg-card p-5 shadow-card">
                <CollectorPhoto path={c.photo_path} name={name} />
                <div className="min-w-0 flex-1 space-y-1 text-sm">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
                    {name} <Badge variant={c.active && person?.is_active !== false ? "default" : "secondary"}>{person?.is_active === false ? "Conta inativa" : c.active ? "Ativo" : "Pausado"}</Badge>
                  </p>
                  <p className="text-muted-foreground">{c.neighborhoods.join(", ")}</p>
                  {c.schedule && <p className="text-muted-foreground">{c.schedule}</p>}
                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button size="sm" variant="outline" onClick={() => setEditing({ collector: c })}><Pencil className="mr-1 h-3 w-3" /> Editar</Button>
                    <Button size="sm" variant="ghost" disabled={toggle.isPending} onClick={() => toggle.mutate(c)}>{c.active ? "Pausar" : "Reativar"}</Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <CollectorForm
          collector={editing.collector}
          people={editing.collector ? people : people.filter((p) => !collectors.some((c) => c.user_id === p.user_id))}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); refresh(); }}
        />
      )}
    </div>
  );
};

export default MobileCollectors;
