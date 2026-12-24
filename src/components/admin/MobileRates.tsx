import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useActiveRates } from "@/hooks/use-active-rates";
import { useMobileSettings } from "@/hooks/use-mobile-rates";
import { useToast } from "@/hooks/use-toast";
import { mobileDiscount, type MaterialRate } from "@/lib/collections";
import { formatFC, formatNumber } from "@/lib/format";
import { normalizeUnit } from "@/lib/recycling";
import { parseQuantity } from "@/lib/simulator";

interface Price {
  material_id: string;
  quantity_per_fenix: number;
  fenix_per_unit: number;
  active: boolean;
}

const input = (value: number | string) => String(Number(value)).replace(".", ",");

const PriceRow = ({ rate, price }: { rate: MaterialRate; price: Price | undefined }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const accepted = !!price?.active;
  const [quantity, setQuantity] = useState(accepted ? input(price.quantity_per_fenix) : "");
  const [fenix, setFenix] = useState(accepted ? input(price.fenix_per_unit) : input(rate.fenix_per_unit));

  const save = useMutation({
    mutationFn: async (active: boolean) => {
      const { error } = active
        ? await supabase.from("mobile_material_rates").upsert({ material_id: rate.id, quantity_per_fenix: parseQuantity(quantity), fenix_per_unit: parseQuantity(fenix), active })
        : await supabase.from("mobile_material_rates").update({ active }).eq("material_id", rate.id);
      if (error) throw error;
    },
    onSuccess: (_data, active) => {
      if (!active) setQuantity("");
      queryClient.invalidateQueries({ queryKey: ["mobile-rates-admin"] });
      queryClient.invalidateQueries({ queryKey: ["material-rates"] });
      toast({ title: active ? "Preço salvo!" : `${rate.material} não é mais aceito na coleta em casa` });
    },
    onError: (error: Error) => toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }),
  });

  const typed = { quantity_per_fenix: parseQuantity(quantity), fenix_per_unit: parseQuantity(fenix) };
  const filled = typed.quantity_per_fenix > 0 && typed.fenix_per_unit > 0;
  const discount = filled ? mobileDiscount(rate, typed) : 0;
  const changed = !accepted || typed.quantity_per_fenix !== Number(price.quantity_per_fenix) || typed.fenix_per_unit !== Number(price.fenix_per_unit);
  const unit = normalizeUnit(rate.unit);

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-medium text-foreground">{rate.material}</p>
        <p className="text-xs text-muted-foreground">Ponto fixo: {formatNumber(rate.quantity_per_fenix)} {unit} = {formatFC(rate.fenix_per_unit)}</p>
      </div>
      <form className="flex flex-wrap items-center gap-2 text-sm" onSubmit={(e) => { e.preventDefault(); if (filled && discount > 0 && changed) save.mutate(true); }}>
        <Input className="w-20 text-right" inputMode="decimal" aria-label={`Quantidade de ${rate.material} na coleta móvel`} placeholder="—" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        <span className="text-muted-foreground">{unit} =</span>
        <Input className="w-20 text-right" inputMode="decimal" aria-label={`Fênix de ${rate.material} na coleta móvel`} value={fenix} onChange={(e) => setFenix(e.target.value)} />
        <span className="text-muted-foreground">FC</span>
        <Button type="submit" size="sm" disabled={!filled || discount <= 0 || !changed || save.isPending}>Salvar</Button>
        {accepted && <Button type="button" size="sm" variant="ghost" disabled={save.isPending} onClick={() => save.mutate(false)}>Não aceitar</Button>}
        <span className={`w-full text-xs ${filled && discount <= 0 ? "text-destructive" : "text-muted-foreground"}`}>
          {!filled ? "Sem preço: não é aceito na coleta em casa." : discount > 0 ? `${formatNumber(discount, 1)}% a menos que no ponto fixo` : "Precisa valer menos que no ponto fixo."}
        </span>
      </form>
    </li>
  );
};

const LIMITS = [
  { key: "min_request_fc", label: "Pedido mínimo (FC)", hint: "Valor estimado mínimo para pedir coleta. Zero desliga." },
  { key: "max_collection_fc", label: "Limite por coleta (FC)", hint: "Acima disso, um administrador precisa aprovar." },
  { key: "max_daily_fc", label: "Limite diário por coletor (FC)", hint: "Acima disso, um administrador precisa aprovar." },
] as const;

const Limits = ({ saved }: { saved: Record<(typeof LIMITS)[number]["key"], number> }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(LIMITS.map(({ key }) => [key, input(saved[key])])));
  const zeroOk = /^\s*0+([.,]0*)?\s*$/.test(values.min_request_fc);
  const valid = (zeroOk || parseQuantity(values.min_request_fc) > 0) && parseQuantity(values.max_collection_fc) > 0 && parseQuantity(values.max_daily_fc) > 0;

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("mobile_collection_settings").update({
        min_request_fc: parseQuantity(values.min_request_fc), max_collection_fc: parseQuantity(values.max_collection_fc), max_daily_fc: parseQuantity(values.max_daily_fc),
      }).eq("id", true);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mobile-settings"] });
      toast({ title: "Limites salvos!" });
    },
    onError: (error: Error) => toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }),
  });

  return (
    <form className="space-y-4 rounded-xl bg-card p-5 shadow-card" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
      <h3 className="font-semibold text-foreground">Mínimo e limites</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        {LIMITS.map(({ key, label, hint }) => (
          <div key={key} className="space-y-2">
            <Label htmlFor={key}>{label}</Label>
            <Input id={key} inputMode="decimal" value={values[key]} onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))} />
            <p className="text-xs text-muted-foreground">{hint}</p>
          </div>
        ))}
      </div>
      <Button type="submit" size="sm" disabled={!valid || save.isPending}>Salvar limites</Button>
    </form>
  );
};

/** Tabela de preços própria da coleta móvel, sempre abaixo da tabela do ponto fixo. */
const MobileRates = () => {
  const { data: rates = [], isLoading } = useActiveRates();
  const { data: settings } = useMobileSettings();
  const { data: prices } = useQuery({
    queryKey: ["mobile-rates-admin"],
    queryFn: async () => {
      const { data, error } = await supabase.from("mobile_material_rates").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <div className="space-y-4">
      <section className="rounded-xl bg-card p-5 shadow-card">
        <h3 className="font-semibold text-foreground">Preços da coleta em casa</h3>
        <p className="text-xs text-muted-foreground">Quanto maior a quantidade pedida por FC, menor o preço. Os preços do ponto fixo ficam em Taxas de Material.</p>
        {isLoading || !prices ? <p className="py-6 text-sm text-muted-foreground">Carregando preços...</p> : (
          <ul className="divide-y divide-border">
            {rates.map((r) => <PriceRow key={r.id} rate={r} price={prices.find((p) => p.material_id === r.id)} />)}
          </ul>
        )}
      </section>
      {settings && <Limits saved={settings} />}
    </div>
  );
};

export default MobileRates;
