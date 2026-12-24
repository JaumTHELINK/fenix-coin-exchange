import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Calculator, MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useActiveRates } from "@/hooks/use-active-rates";
import { useMobileRates } from "@/hooks/use-mobile-rates";
import QuantityFields from "@/components/collection/QuantityFields";
import { Button } from "@/components/ui/button";
import { useAvailableStores } from "@/hooks/use-available-stores";
import { productAvailable } from "@/lib/catalog";
import { formatCoins, formatFC } from "@/lib/format";
import { parseQuantity, simulateFC } from "@/lib/simulator";

const Simulador = () => {
  const { user } = useAuth();
  const { data: pointRates = [], isLoading } = useActiveRates();
  const { data: mobileRates = [] } = useMobileRates();
  const [atHome, setAtHome] = useState(false);
  const rates = atHome ? mobileRates : pointRates;
  const { data: availableStores = [] } = useAvailableStores();
  const [quantities, setQuantities] = useState<Record<string, string>>({});

  const { data: products = [] } = useQuery({
    queryKey: ["products"],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("products").select("*").order("featured", { ascending: false });
      return data ?? [];
    },
  });

  const total = rates.reduce((sum, r) => sum + simulateFC(parseQuantity(quantities[r.id] ?? ""), r), 0);
  const affordable = total <= 0 ? [] : products
    .filter((p) => productAvailable(p, availableStores) && Number(p.price_fc) <= total && (p.stock === null || p.stock > 0))
    .sort((a, b) => Number(b.price_fc) - Number(a.price_fc))
    .slice(0, 4);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
          <Calculator className="h-6 w-6 text-muted-foreground" /> Simulador
        </h1>
        <p className="text-sm text-muted-foreground">Informe o que você tem em casa e veja quanto pode ganhar.</p>
      </div>

      {mobileRates.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={atHome ? "outline" : "default"} aria-pressed={!atHome} onClick={() => setAtHome(false)}>Levar ao ponto</Button>
          <Button size="sm" variant={atHome ? "default" : "outline"} aria-pressed={atHome} onClick={() => setAtHome(true)}>Coleta em casa</Button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl bg-card p-5 shadow-card lg:col-span-2">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando materiais...</p>
          ) : rates.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum material disponível no momento.</p>
          ) : (
            <QuantityFields rates={rates} value={quantities} onChange={setQuantities} />
          )}
        </section>

        <div className="space-y-4">
          <section className="rounded-xl bg-gradient-to-br from-primary to-primary/80 p-5 text-primary-foreground" aria-live="polite">
            <p className="text-sm text-primary-foreground/80">Você ganharia</p>
            <p className="text-3xl font-bold tabular-nums">{formatCoins(total)}</p>
            <p className="text-sm text-primary-foreground/80">Fênix Coins</p>
          </section>
          {affordable.length > 0 && (
            <section className="rounded-xl bg-card p-5 shadow-card">
              <h2 className="mb-2 text-sm font-semibold text-foreground">Daria para resgatar um destes</h2>
              <ul className="space-y-2">
                {affordable.map((p) => (
                  <li key={p.id}>
                    <Link to={`/loja/${p.id}`} className="flex justify-between gap-3 text-sm text-foreground hover:text-primary">
                      <span className="min-w-0 truncate">{p.name}</span>
                      <span className="shrink-0 tabular-nums">{formatFC(p.price_fc)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Link to={atHome ? "/coleta" : "/pontos"} className="flex items-center gap-2 rounded-xl bg-accent p-4 text-sm font-medium text-accent-foreground hover:underline">
            <MapPin className="h-4 w-4" /> {atHome ? "Pedir coleta em casa" : "Ver onde entregar"}
          </Link>
          <p className="text-xs text-muted-foreground">Estimativa pelas taxas de hoje. Vale a medição feita na entrega.</p>
        </div>
      </div>
    </div>
  );
};

export default Simulador;
