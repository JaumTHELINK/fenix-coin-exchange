import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { buildMaterialUnits } from "@/lib/recycling";

export function useMaterialUnits() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["material-units", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("material_rates").select("material, unit");
      if (error) throw error;
      return data ?? [];
    },
    select: buildMaterialUnits,
  });
}
