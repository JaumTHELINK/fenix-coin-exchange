import { Calculator, ClipboardList, Trophy, Coins, Scale, TrendingUp, Award, ShoppingBag, MapPin, ArrowRight, Receipt, Megaphone } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAvailableStores } from "@/hooks/use-available-stores";
import { useMaterialUnits } from "@/hooks/use-material-units";
import { productAvailable } from "@/lib/catalog";
import { formatCoins, formatFC, formatNumber } from "@/lib/format";
import { levelProgress } from "@/lib/levels";
import { formatRecycled, recycledTotals } from "@/lib/recycling";

const Dashboard = () => {
  const { user } = useAuth();
  const { data: availableStores = [] } = useAvailableStores();
  const { data: units, isLoading: unitsLoading } = useMaterialUnits();

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", user!.id)
        .single();
      return data;
    },
    enabled: !!user,
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ["user-transactions", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("transactions")
        .select("*")
        .eq("user_id", user!.id);
      return data ?? [];
    },
    enabled: !!user,
  });

  const { data: products } = useQuery({
    queryKey: ["featured-products"],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("*")
        .eq("featured", true)
        .eq("active", true)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
    enabled: !!user,
  });

  const { data: promotions = [] } = useQuery({
    queryKey: ["active-promotions"],
    queryFn: async () => {
      const { data } = await supabase
        .from("promotions")
        .select("*")
        .eq("active", true)
        .order("created_at", { ascending: false })
        .limit(3);
      return data ?? [];
    },
    enabled: !!user,
  });

  const displayName = profile?.full_name || user?.email?.split("@")[0] || "Usuário";
  const balance = Number(profile?.balance ?? 0);

  const featuredProducts = (products ?? []).filter((p) => productAvailable(p, availableStores)).slice(0, 3);

  const materialUnits = units ?? new Map<string, string>();
  const totals = recycledTotals(transactions, materialUnits);
  const [totalMain, ...totalOthers] = formatRecycled(totals);

  const now = new Date();
  const [monthMain, ...monthOthers] = formatRecycled(recycledTotals(
    transactions.filter(t => {
      const d = new Date(t.created_at);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }),
    materialUnits,
  ));
  const monthName = now.toLocaleString("pt-BR", { month: "long", year: "numeric" });
  const withOthers = (others: string[], text: string) =>
    [others.length ? `+ ${others.join(" + ")}` : "", text].filter(Boolean).join(" · ");

  const totalTransactions = transactions.length;
  const level = levelProgress(totals.kg ?? 0);

  const statsCards = [
    { label: "Saldo Atual", value: formatCoins(balance), subtitle: "Fênix Coins", icon: Coins, highlight: true },
    { label: "Total Reciclado", value: unitsLoading ? "…" : totalMain, subtitle: withOthers(totalOthers, `${totalTransactions} transações`), icon: Scale },
    { label: "Este Mês", value: unitsLoading ? "…" : monthMain, subtitle: withOthers(monthOthers, monthName), icon: TrendingUp },
    { label: "Nível", value: unitsLoading ? "…" : level.current, subtitle: unitsLoading ? "" : level.next ? `Faltam ${formatNumber(level.missingKg)} kg para ${level.next}` : "Nível máximo!", icon: Award },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Olá, {displayName}! 👋
        </h1>
        <p className="text-sm text-muted-foreground">Bem-vindo ao seu painel do Ecoteiner</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statsCards.map((card) => (
          <div
            key={card.label}
            className={`rounded-xl p-5 shadow-card transition-shadow hover:shadow-card-hover ${
              card.highlight
                ? "bg-gradient-to-br from-primary to-primary/80 text-primary-foreground"
                : "bg-card text-card-foreground"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-sm font-medium ${card.highlight ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                {card.label}
              </span>
              <card.icon className={`h-4 w-4 ${card.highlight ? "text-primary-foreground/60" : "text-muted-foreground"}`} />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums">{card.value}</p>
            <p className={`mt-1 text-xs ${card.highlight ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
              {card.subtitle}
            </p>
          </div>
        ))}
      </div>

      {/* Promotions Banner */}
      {promotions.length > 0 && (
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 font-semibold text-foreground">
            <Megaphone className="h-5 w-5 text-muted-foreground" /> Promoções
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {promotions.map((promo: any) => (
              <div key={promo.id} className="rounded-xl border border-border bg-card overflow-hidden shadow-card hover:shadow-card-hover transition-shadow">
                {promo.image_url && (
                  <img src={promo.image_url} alt={promo.title} className="h-32 w-full object-cover" />
                )}
                <div className="p-4">
                  <h3 className="font-semibold text-foreground">{promo.title}</h3>
                  {promo.description && <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{promo.description}</p>}
                  {promo.link_url && (
                    <a href={promo.link_url} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline mt-2 inline-block">
                      Saiba mais →
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl bg-card p-6 shadow-card">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-muted-foreground" />
              <div>
                <h2 className="font-semibold text-foreground">Produtos em Destaque</h2>
                <p className="text-xs text-muted-foreground">Conheça os produtos disponíveis na loja</p>
              </div>
            </div>
            <Link to="/loja" className="flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              Ver todos <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {featuredProducts.map((product) => (
              <Link key={product.id} to={`/loja/${product.id}`} className="rounded-lg border border-border bg-background p-4 transition-shadow hover:shadow-card">
                <div className="mb-3 flex h-28 items-center justify-center overflow-hidden rounded-md bg-muted">
                  {product.image_url ? (
                    <img src={product.image_url} alt={product.name} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <ShoppingBag className="h-8 w-8 text-muted-foreground" />
                  )}
                </div>
                <p className="text-sm font-medium text-foreground">{product.name}</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-primary tabular-nums">{formatFC(product.price_fc)}</span>
                  {product.stock !== null && product.stock <= 0 && <span className="text-xs text-destructive">Esgotado</span>}
                </div>
              </Link>
            ))}
            {products && featuredProducts.length === 0 && (
              <p className="text-sm text-muted-foreground sm:col-span-3">Nenhum produto em destaque no momento.</p>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl bg-card p-6 shadow-card">
            <h3 className="mb-4 flex items-center gap-2 font-semibold text-foreground">
              <span className="text-muted-foreground">⚡</span> Ações Rápidas
            </h3>
            <div className="space-y-2">
              <Link to="/loja" className="flex items-center gap-3 rounded-lg border border-border px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-accent">
                <ShoppingBag className="h-4 w-4 text-muted-foreground" /> Ver Loja
              </Link>
              <Link to="/pontos" className="flex items-center gap-3 rounded-lg border border-border px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-accent">
                <MapPin className="h-4 w-4 text-muted-foreground" /> Pontos de Coleta
              </Link>
              <Link to="/pedidos" className="flex items-center gap-3 rounded-lg border border-border px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-accent">
                <ClipboardList className="h-4 w-4 text-muted-foreground" /> Meus Pedidos
              </Link>
              <Link to="/simulador" className="flex items-center gap-3 rounded-lg border border-border px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-accent">
                <Calculator className="h-4 w-4 text-muted-foreground" /> Simular ganhos
              </Link>
              <Link to="/conquistas" className="flex items-center gap-3 rounded-lg border border-border px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-accent">
                <Trophy className="h-4 w-4 text-muted-foreground" /> Metas e Conquistas
              </Link>
            </div>
          </div>

          <div className="rounded-xl bg-accent p-6">
            <h3 className="mb-2 font-semibold text-accent-foreground">Dica Eco</h3>
            <p className="text-sm text-accent-foreground/80">
              🌿 Leve seus materiais recicláveis aos pontos de coleta para ganhar Fênix Coins!
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
