import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import CodeInput from "@/components/codes/CodeInput";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMobileRates } from "@/hooks/use-mobile-rates";
import { useToast } from "@/hooks/use-toast";
import { toItems, totalFC, type CollectionRequest, type Quantities } from "@/lib/collections";
import { formatFC } from "@/lib/format";
import QuantityFields from "./QuantityFields";

interface Props {
  /** Sem pedido, registra uma coleta avulsa. */
  request: CollectionRequest | null;
  neighborhoods: string[];
  onClose: () => void;
  onDone: () => void;
}

/** Pesagem na casa do morador. Montado só enquanto aberto, para começar sempre limpo. */
const RecordCollection = ({ request, neighborhoods, onClose, onDone }: Props) => {
  const { toast } = useToast();
  const { data: rates = [] } = useMobileRates();
  const [quantities, setQuantities] = useState<Quantities>(() =>
    Object.fromEntries((request?.items ?? []).filter((i) => i.collected_quantity !== null).map((i) => [i.material_id, String(i.collected_quantity).replace(".", ",")])));
  const [withoutPhone, setWithoutPhone] = useState(false);
  const [code, setCode] = useState("");
  const [resident, setResident] = useState<{ code: string; name: string } | null>(null);
  const [neighborhood, setNeighborhood] = useState(neighborhoods[0] ?? "");

  const find = useMutation({
    mutationFn: async (value: string) => {
      const { data, error } = await supabase.rpc("find_recycler", { _code: value });
      if (error) throw error;
      return { code: value, name: (data as unknown as { full_name: string }).full_name || "Sem nome" };
    },
    onSuccess: setResident,
    onError: (error: Error) => toast({ title: "Morador não identificado", description: error.message, variant: "destructive" }),
  });

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("collector_record_collection", {
        _request_id: request?.id ?? null, _items: toItems(rates, quantities), _without_phone: withoutPhone,
        _code: request ? (withoutPhone ? code : null) : resident!.code, _neighborhood: request ? null : neighborhood,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Coleta registrada!", description: withoutPhone ? "O valor será creditado depois da aprovação do administrador." : "Peça ao morador para confirmar em Coleta em Casa." });
      onDone();
    },
    onError: (error: Error) => toast({ title: "Não foi possível registrar", description: error.message, variant: "destructive" }),
  });

  const total = totalFC(rates, quantities);
  const ready = total > 0 && (request ? !withoutPhone || !!code.trim() : !!resident && !!neighborhood);

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{request ? "Registrar coleta" : "Coleta avulsa"}</DialogTitle>
          <DialogDescription>{request ? `${request.resident_name || "Morador"} · ${request.neighborhood}` : "Para quem não fez pedido pelo sistema."}</DialogDescription>
        </DialogHeader>

        {!request && (
          <div className="space-y-4">
            {resident ? (
              <div className="flex items-center justify-between gap-3 rounded-lg bg-accent p-3">
                <span className="flex min-w-0 items-center gap-2 font-medium text-foreground"><UserRound className="h-5 w-5 shrink-0 text-primary" /> <span className="truncate">{resident.name}</span></span>
                <Button size="sm" variant="ghost" onClick={() => setResident(null)}>Trocar</Button>
              </div>
            ) : (
              <CodeInput kind="recycler" placeholder="Código ou CPF/CNPJ" loading={find.isPending} onCode={(value) => find.mutate(value)} />
            )}
            <Select value={neighborhood} onValueChange={setNeighborhood}>
              <SelectTrigger aria-label="Bairro"><SelectValue placeholder="Bairro" /></SelectTrigger>
              <SelectContent>{neighborhoods.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        )}

        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ready && !save.isPending) save.mutate(); }}>
          <QuantityFields rates={rates} value={quantities} onChange={setQuantities} />
          <div className="flex items-start gap-2">
            <Checkbox id="without-phone" checked={withoutPhone} onCheckedChange={(checked) => setWithoutPhone(checked === true)} />
            <Label htmlFor="without-phone" className="leading-snug">O morador está sem celular. O crédito vai depender do administrador.</Label>
          </div>
          {request && withoutPhone && (
            <Input aria-label="CPF/CNPJ do morador" placeholder="CPF/CNPJ do morador" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
          )}
          <Button type="submit" className="w-full" disabled={!ready || save.isPending}>{save.isPending ? "Registrando..." : `Registrar ${formatFC(total)}`}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default RecordCollection;
