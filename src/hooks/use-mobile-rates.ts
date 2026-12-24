import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { MaterialRate } from "@/lib/collections";

/** Tabela de preços da coleta em casa: só materiais ativos nas duas tabelas. */
export function useMobileRates() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["material-rates", "mobile"],
    enabled: !!user,
    queryFn: async (): Promise<MaterialRate[]> => {
      const [fixed, mobile] = await Promise.all([
        supabase.from("material_rates").select("*").eq("active", true).order("material"),
        supabase.from("mobile_material_rates").select("*").eq("active", true),
      ]);
      if (fixed.error) throw fixed.error;
      if (mobile.error) throw mobile.error;
      const prices = new Map(mobile.data.map((m) => [m.material_id, m]));
      return fixed.data.flatMap((r) => {
        const price = prices.get(r.id);
        return price ? [{ ...r, quantity_per_fenix: price.quantity_per_fenix, fenix_per_unit: price.fenix_per_unit }] : [];
      });
    },
  });
}

export function useMobileSettings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["mobile-settings"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("mobile_collection_settings").select("*").single();
      if (error) throw error;
      return data;
    },
  });
}
