import { useQuery } from "@tanstack/react-query";
import { UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

/** Foto em armazenamento privado: o link é temporário e só sai para quem pode vê-la. */
const CollectorPhoto = ({ path, name }: { path: string | null | undefined; name: string }) => {
  const { data: url } = useQuery({
    queryKey: ["collector-photo", path],
    enabled: !!path,
    staleTime: 30 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("collector-photos").createSignedUrl(path!, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
  return url
    ? <img src={url} alt={`Foto de ${name}`} className="h-14 w-14 shrink-0 rounded-full object-cover" />
    : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent"><UserRound className="h-6 w-6 text-primary" /></span>;
};

export default CollectorPhoto;
