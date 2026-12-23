import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, ShoppingBag, Loader2, Minus, Plus, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useAvailableStores } from "@/hooks/use-available-stores";
import { productAvailable } from "@/lib/catalog";
import { formatFC } from "@/lib/format";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const ProductDetail = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const { data: availableStores = [], isLoading: availabilityLoading } = useAvailableStores();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [quantity, setQuantity] = useState(1);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [redeemed, setRedeemed] = useState<{ quantity: number; total: number } | null>(null);

  const { data: product, isLoading } = useQuery({
    queryKey: ["product", id],
    queryFn: async () => {
      const { data } = await supabase.from("products").select("*").eq("id", id!).single();
      return data;
    },
    enabled: !!user && !!id,
  });

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("*").eq("user_id", user!.id).single();
      return data;
    },
    enabled: !!user,
  });

  const { data: store } = useQuery({
    queryKey: ["store", product?.store_id],
    queryFn: async () => {
      const { data } = await supabase.from("stores").select("*").eq("id", product!.store_id!).single();
      return data;
    },
    enabled: !!product?.store_id,
  });

  const redeem = useMutation({
    mutationFn: async ({ productId, qty, storeProduct }: { productId: string; qty: number; storeProduct: boolean }) => {
      const rpc = storeProduct ? "redeem_store_product" : "redeem_system_product";
      const { data, error } = await (supabase.rpc as any)(rpc, { _product_id: productId, _quantity: qty });
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["product", id] });
      queryClient.invalidateQueries({ queryKey: ["partner-products"] });
      const total = Number(product?.price_fc ?? 0) * variables.qty;
      setRedeemed({ quantity: variables.qty, total });
      queryClient.invalidateQueries({ queryKey: ["my-orders"] });
      toast({ title: "Resgate realizado!", description: "O código de retirada está em Meus Pedidos." });
    },
    onError: (err: any) => toast({ title: "Não foi possível resgatar", description: err.message, variant: "destructive" }),
  });

  const balance = Number(profile?.balance ?? 0);
  const unitPrice = Number(product?.price_fc ?? 0);
  const totalPrice = unitPrice * quantity;
  const stock: number | null =
    product?.stock === null || product?.stock === undefined ? null : Number(product.stock);
  const outOfStock = stock !== null && stock <= 0;
  const maxQty = stock === null ? 100 : Math.min(100, stock);

  const handleConfirmRedeem = () => {
    if (!product || !productAvailable(product, availableStores)) return;
    if (outOfStock) {
      toast({ title: "Produto esgotado", description: "Este produto não tem estoque disponível.", variant: "destructive" });
      return;
    }
    if (stock !== null && quantity > stock) {
      toast({ title: "Estoque insuficiente", description: `Apenas ${stock} unidade(s) disponível(is).`, variant: "destructive" });
      return;
    }
    if (balance < totalPrice) {
      toast({ title: "Saldo insuficiente", description: "Você não tem Fênix Coins suficientes para este resgate.", variant: "destructive" });
      return;
    }
    setConfirmOpen(true);
  };

  if (isLoading || availabilityLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!product || !productAvailable(product, availableStores)) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">Produto não encontrado.</p>
        <Link to="/loja" className="mt-4 inline-block text-primary hover:underline">Voltar à loja</Link>
      </div>
    );
  }

  const isPartnerProduct = !!product.store_id && store?.owner_id !== user?.id;
  const redeemable = isPartnerProduct || !product.store_id;
  const sellerName = product.store_id ? store?.name ?? "Loja parceira" : "Ecoteiner";
  const sellerContact = product.store_id ? (
    <>
      <p><span className="font-medium text-foreground">Vendido por:</span> {sellerName}</p>
      {store?.address && <p><span className="font-medium text-foreground">Endereço:</span> {store.address}</p>}
      {store?.phone && (
        <p>
          <span className="font-medium text-foreground">Telefone:</span>{" "}
          <a href={`tel:${store.phone.replace(/\D/g, "")}`} className="text-primary hover:underline">{store.phone}</a>
        </p>
      )}
    </>
  ) : (
    <>
      <p><span className="font-medium text-foreground">Vendido por:</span> Ecoteiner</p>
      <p>
        <Link to="/pontos" className="text-primary hover:underline">Ver pontos de coleta</Link>
        {" · "}
        <Link to="/sobre#contato" className="text-primary hover:underline">Enviar mensagem</Link>
      </p>
    </>
  );

  return (
    <div className="space-y-6">
      <Link to="/loja" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Voltar à loja
      </Link>

      <div className="grid gap-8 lg:grid-cols-3">
        {/* Product Image */}
        <div className="lg:col-span-2">
          <div className="flex h-64 sm:h-96 items-center justify-center overflow-hidden rounded-xl bg-muted">
            {product.image_url ? (
              <a
                href={product.image_url}
                target="_blank"
                rel="noopener noreferrer"
                title="Clique para ver a imagem em tamanho real"
                className="flex h-full w-full items-center justify-center"
              >
                <img src={product.image_url} alt={product.name} className="max-h-full max-w-full rounded-xl object-contain" />
              </a>
            ) : (
              <ShoppingBag className="h-16 w-16 text-muted-foreground" />
            )}
          </div>

          {/* Description */}
          <div className="mt-6 rounded-xl bg-card p-6 shadow-card">
            <h2 className="mb-4 text-lg font-semibold text-foreground">Descrição</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {product.description || "Sem descrição disponível."}
            </p>
          </div>
        </div>

        {/* Purchase Card */}
        <div className="space-y-4">
          <div className="rounded-xl bg-card p-6 shadow-card">
            <h1 className="text-xl font-bold text-foreground">{product.name}</h1>
            <Dialog>
              <DialogTrigger className="mt-1 text-sm text-primary hover:underline">Mais informações</DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{product.name}</DialogTitle>
                  <DialogDescription>Quem oferece este produto e como entrar em contato.</DialogDescription>
                </DialogHeader>
                <div className="space-y-2 text-sm text-muted-foreground">
                  {sellerContact}
                  <p>
                    <span className="font-medium text-foreground">Disponibilidade:</span>{" "}
                    {stock === null ? "Disponível" : outOfStock ? "Esgotado" : `${stock} unidade(s) em estoque`}
                  </p>
                </div>
              </DialogContent>
            </Dialog>

            <div className="mt-4">
              <p className="text-3xl font-bold text-primary tabular-nums">
                {formatFC(product.price_fc)}
              </p>
            </div>


            <Dialog>
              <DialogTrigger className="mt-3 text-left text-xs text-muted-foreground underline hover:text-foreground">
                Políticas de garantia e troca de produtos
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Garantia e troca</DialogTitle>
                  <DialogDescription>Como funciona o resgate de {product.name}.</DialogDescription>
                </DialogHeader>
                <div className="space-y-3 text-sm text-muted-foreground">
                  <p>Depois de confirmado, o resgate não pode ser desfeito por você no aplicativo.</p>
                  <p>Se o pedido for cancelado antes da entrega, os Fênix Coins voltam para o seu saldo.</p>
                  <p>Para garantia ou troca de um produto já entregue, fale com quem o oferece:</p>
                  <div className="space-y-1 rounded-lg bg-muted p-3">{sellerContact}</div>
                </div>
              </DialogContent>
            </Dialog>

            {redeemable && !redeemed && (
              <div className="mt-4 space-y-4">
                {stock !== null && (
                  <p className={`text-sm font-medium ${outOfStock ? "text-destructive" : "text-muted-foreground"}`}>
                    {outOfStock ? "Produto esgotado" : `${stock} unidade(s) em estoque`}
                  </p>
                )}
                <div>
                  <p className="mb-2 text-sm font-medium text-foreground">Quantidade</p>
                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      disabled={quantity <= 1 || redeem.isPending || outOfStock}
                    >
                      <Minus className="h-4 w-4" />
                    </Button>
                    <span className="w-10 text-center text-lg font-semibold tabular-nums text-foreground">{quantity}</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                      disabled={quantity >= maxQty || redeem.isPending || outOfStock}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-sm">
                  <span className="text-muted-foreground">Total</span>
                  <span className="font-bold tabular-nums text-foreground">
                    {formatFC(totalPrice)}
                  </span>
                </div>

                <Button className="w-full" onClick={handleConfirmRedeem} disabled={redeem.isPending || outOfStock}>
                  {redeem.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : outOfStock ? "Esgotado" : "Resgatar"}
                </Button>
              </div>
            )}

            {redeemable && redeemed && (
              <div className="mt-4 space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-primary" />
                <div>
                  <p className="text-base font-semibold text-foreground">Resgate concluído!</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {redeemed.quantity}x {product.name} • {formatFC(redeemed.total)}
                  </p>
                </div>
                <Button asChild className="w-full"><Link to="/pedidos">Ver código de retirada</Link></Button>
                <Button asChild variant="outline" className="w-full"><Link to="/loja">Voltar à loja</Link></Button>
              </div>
            )}
          </div>

          <div className="rounded-xl bg-accent p-4">
            <p className="text-sm text-accent-foreground">
              <span className="font-medium">Seu saldo:</span>{" "}
              <span className="tabular-nums font-bold">{formatFC(balance)}</span>
            </p>
          </div>
        </div>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar resgate</AlertDialogTitle>
            <AlertDialogDescription>
              Você está resgatando <span className="font-semibold text-foreground">{quantity}x {product.name}</span> por{" "}
              <span className="font-semibold text-foreground">{formatFC(totalPrice)}</span>. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => redeem.mutate({ productId: product.id, qty: quantity, storeProduct: !!product.store_id })}>
              Confirmar resgate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ProductDetail;
