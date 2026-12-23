import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

/** Taxas dos materiais aceitos hoje. */
export function useActiveRates() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["material-rates", "active"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("material_rates").select("*").eq("active", true).order("material");
      if (error) throw error;
      return data ?? [];
    },
  });
}
