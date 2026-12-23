import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PackageCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { formatFC } from "@/lib/format";
import CodeInput from "./CodeInput";

interface PickupOrder {
  confirmed: boolean;
  product_name: string;
  quantity: number;
  total_fc: number;
  customer_name: string | null;
}

/** Entrega pelo código do cliente: primeiro mostra o pedido, depois confirma. */
const PickupConfirm = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [found, setFound] = useState<{ code: string; order: PickupOrder } | null>(null);

  const pickup = useMutation({
    mutationFn: async ({ code, confirm }: { code: string; confirm: boolean }) => {
      const { data, error } = await supabase.rpc("pickup_order", { _code: code, _confirm: confirm });
      if (error) throw error;
      return data as unknown as PickupOrder;
    },
    onSuccess: (order, { code, confirm }) => {
      if (!confirm) {
        setFound({ code, order });
        return;
      }
      setFound(null);
      queryClient.invalidateQueries({ queryKey: ["my-store-orders"] });
      queryClient.invalidateQueries({ queryKey: ["admin-system-orders"] });
      toast({ title: "Pedido entregue!", description: `${order.quantity}x ${order.product_name}` });
    },
    onError: (error: Error) => {
      setFound(null);
      toast({ title: "Não foi possível confirmar a retirada", description: error.message, variant: "destructive" });
    },
  });

  return (
    <section className="space-y-3 rounded-xl bg-card p-5 shadow-card">
      <div>
        <h2 className="flex items-center gap-2 font-semibold text-foreground">
          <PackageCheck className="h-5 w-5 text-primary" /> Entregar por código
        </h2>
        <p className="text-xs text-muted-foreground">O cliente mostra o código em Meus Pedidos.</p>
      </div>
      <CodeInput kind="pickup" placeholder="Código de retirada" loading={pickup.isPending} onCode={(code) => pickup.mutate({ code, confirm: false })} />

      <AlertDialog open={!!found} onOpenChange={(open) => { if (!open && !pickup.isPending) setFound(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Entregar este pedido?</AlertDialogTitle>
            <AlertDialogDescription>
              {found?.order.quantity}x {found?.order.product_name} ({formatFC(found?.order.total_fc)}) para{" "}
              <span className="font-semibold text-foreground">{found?.order.customer_name || "cliente sem nome"}</span>. Confirme só depois de entregar o produto.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pickup.isPending}>Voltar</AlertDialogCancel>
            <Button disabled={pickup.isPending} onClick={() => { if (found) pickup.mutate({ code: found.code, confirm: true }); }}>
              {pickup.isPending ? "Confirmando..." : "Confirmar entrega"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
};

export default PickupConfirm;
