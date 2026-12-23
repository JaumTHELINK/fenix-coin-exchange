-- Correções urgentes de saldo e acesso. Pode ser executada mais de uma vez com segurança.

-- 1. PEDIDOS DE PARCEIROS: o cliente da API só lê. Toda mudança passa por função validada,
--    para que ninguém altere valor, quantidade ou cliente de um pedido antes de cancelar.
DROP POLICY IF EXISTS "Store owners can update their store orders" ON public.orders;
DROP POLICY IF EXISTS "Admins can update all orders" ON public.orders;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.orders FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.deliver_store_order(_order_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_uid uuid := auth.uid();
 v_order public.orders%ROWTYPE;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado'; END IF;
 SELECT * INTO v_order FROM public.orders WHERE id = _order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
 IF NOT (public.owns_store(v_uid, v_order.store_id) OR public.has_role(v_uid, 'admin'))
  OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = v_uid AND is_active) THEN
  RAISE EXCEPTION 'Sem permissão para gerenciar este pedido';
 END IF;
 IF v_order.status IN ('entregue', 'cancelado') THEN RAISE EXCEPTION 'Este pedido já foi finalizado'; END IF;
 UPDATE public.orders SET status = 'entregue' WHERE id = _order_id;
 RETURN jsonb_build_object('success', true, 'order_id', _order_id, 'status', 'entregue');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.deliver_store_order(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.deliver_store_order(uuid) TO authenticated, service_role;

-- 2. RECEBÍVEIS: só pedidos entregues são liberados; released_at marca o que já foi pago ao lojista.
--    updated_at define o arquivamento na tela da loja, então só muda quando o status muda.
DROP TRIGGER IF EXISTS update_orders_updated_at ON public.orders;
CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW
 WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.update_updated_at_column();

DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'released_at') THEN
  ALTER TABLE public.orders ADD COLUMN released_at timestamptz;
  -- Histórico: a regra antiga liberava todo o pendente de uma vez. Portanto, todo pedido anterior
  -- a uma liberação do lojista já foi pago. Só roda na criação da coluna.
  UPDATE public.orders o SET released_at = r.released_at
  FROM (
   SELECT o2.id, min(t.created_at) AS released_at
   FROM public.orders o2
   JOIN public.stores s ON s.id = o2.store_id
   JOIN public.transactions t ON t.user_id = s.owner_id AND t.type = 'credit' AND t.category = 'venda'
    AND t.created_at >= o2.created_at
   WHERE o2.status <> 'cancelado'
   GROUP BY o2.id
  ) r
  WHERE r.id = o.id;
 END IF;
END;
$$;
COMMENT ON COLUMN public.orders.released_at IS 'Quando o valor deste pedido foi liberado para o saldo do lojista';

CREATE OR REPLACE FUNCTION public.release_pending_earnings()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 r record;
 v_delivered numeric;
 v_pending numeric;
 v_amount numeric;
 v_count integer := 0;
BEGIN
 PERFORM set_config('app.bypass_financial_protection', 'on', true);
 FOR r IN
  SELECT DISTINCT s.owner_id FROM public.orders o JOIN public.stores s ON s.id = o.store_id
  WHERE o.status = 'entregue' AND o.released_at IS NULL ORDER BY s.owner_id
 LOOP
  WITH released AS (
   UPDATE public.orders o SET released_at = now() FROM public.stores s
   WHERE s.id = o.store_id AND s.owner_id = r.owner_id AND o.status = 'entregue' AND o.released_at IS NULL
   RETURNING o.total_fc
  ) SELECT COALESCE(sum(total_fc), 0) INTO v_delivered FROM released;
  SELECT pending_balance INTO v_pending FROM public.profiles WHERE user_id = r.owner_id FOR UPDATE;
  -- Nunca libera mais do que existe no pendente.
  v_amount := LEAST(v_delivered, COALESCE(v_pending, 0));
  IF v_amount > 0 THEN
   UPDATE public.profiles SET balance = balance + v_amount, pending_balance = pending_balance - v_amount
    WHERE user_id = r.owner_id;
   INSERT INTO public.transactions (user_id, type, amount, description, category)
   VALUES (r.owner_id, 'credit', v_amount, 'Liberação de vendas pendentes', 'venda');
   v_count := v_count + 1;
  END IF;
 END LOOP;
 RETURN v_count;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.release_pending_earnings() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_pending_earnings() TO service_role;

CREATE OR REPLACE FUNCTION public.cancel_store_order(_order_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_uid uuid := auth.uid();
 v_order public.orders%ROWTYPE;
 v_store public.stores%ROWTYPE;
 v_owner public.profiles%ROWTYPE;
 v_from_pending numeric;
 v_from_balance numeric;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado'; END IF;
 SELECT * INTO v_order FROM public.orders WHERE id = _order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
 SELECT * INTO v_store FROM public.stores WHERE id = v_order.store_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Loja não encontrada'; END IF;
 IF v_store.owner_id <> v_uid AND NOT public.has_role(v_uid, 'admin') THEN
  RAISE EXCEPTION 'Sem permissão para cancelar este pedido';
 END IF;
 IF v_order.status <> 'pendente' THEN RAISE EXCEPTION 'Apenas pedidos pendentes podem ser cancelados'; END IF;

 -- Mesma ordem de travas do resgate (produto, cliente, lojista) para evitar deadlock.
 PERFORM 1 FROM public.products WHERE id = v_order.product_id FOR UPDATE;
 PERFORM 1 FROM public.profiles WHERE user_id = v_order.customer_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cliente não encontrado'; END IF;
 SELECT * INTO v_owner FROM public.profiles WHERE user_id = v_store.owner_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lojista não encontrado'; END IF;

 -- O estorno sai do lojista por inteiro: do pendente ou, se o pedido já tinha sido liberado, do saldo.
 v_from_pending := CASE WHEN v_order.released_at IS NULL THEN LEAST(v_owner.pending_balance, v_order.total_fc) ELSE 0 END;
 v_from_balance := v_order.total_fc - v_from_pending;
 IF v_from_balance > v_owner.balance THEN
  RAISE EXCEPTION 'O valor deste pedido já foi liberado e o lojista não tem saldo suficiente para o estorno';
 END IF;

 PERFORM set_config('app.bypass_financial_protection', 'on', true);
 UPDATE public.profiles SET pending_balance = pending_balance - v_from_pending, balance = balance - v_from_balance
  WHERE user_id = v_store.owner_id;
 IF v_from_balance > 0 THEN
  INSERT INTO public.transactions (user_id, type, amount, description, category)
  VALUES (v_store.owner_id, 'debit', v_from_balance, 'Devolução de venda cancelada: ' || v_order.quantity || 'x ' || v_order.product_name, 'estorno');
 END IF;
 UPDATE public.profiles SET balance = balance + v_order.total_fc WHERE user_id = v_order.customer_id;
 INSERT INTO public.transactions (user_id, type, amount, description, category)
 VALUES (v_order.customer_id, 'credit', v_order.total_fc, 'Estorno: ' || v_order.quantity || 'x ' || v_order.product_name || ' (' || v_store.name || ')', 'estorno');
 UPDATE public.products SET stock = stock + v_order.quantity WHERE id = v_order.product_id AND stock IS NOT NULL;
 UPDATE public.orders SET status = 'cancelado' WHERE id = _order_id;
 RETURN jsonb_build_object('success', true, 'refunded', v_order.total_fc);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.cancel_store_order(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.cancel_store_order(uuid) TO authenticated;

-- A limpeza não pode apagar pedido cujo valor ainda está pendente para o lojista.
CREATE OR REPLACE FUNCTION public.cleanup_old_orders()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count integer; v_system_count integer;
BEGIN
 WITH deleted AS (DELETE FROM public.orders WHERE created_at < now() - interval '2 years'
  AND (status = 'cancelado' OR released_at IS NOT NULL) RETURNING 1) SELECT count(*) INTO v_count FROM deleted;
 WITH deleted AS (DELETE FROM public.system_orders WHERE created_at < now() - interval '2 years' RETURNING 1) SELECT count(*) INTO v_system_count FROM deleted;
 RETURN v_count + v_system_count;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.cleanup_old_orders() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_old_orders() TO service_role;

-- 3. CONTA DESATIVADA: só outro administrador ativo muda is_active.
CREATE OR REPLACE FUNCTION public.protect_profile_financial_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.has_role(auth.uid(), 'admin')
  AND COALESCE(current_setting('app.bypass_financial_protection', true), '') <> 'on' THEN
  NEW.balance := OLD.balance;
  NEW.level := OLD.level;
  NEW.total_recycled_kg := OLD.total_recycled_kg;
  NEW.month_recycled_kg := OLD.month_recycled_kg;
  NEW.pending_balance := OLD.pending_balance;
 END IF;
 IF NEW.is_active IS DISTINCT FROM OLD.is_active AND auth.uid() IS NOT NULL THEN
  IF OLD.user_id = auth.uid() THEN
   RAISE EXCEPTION 'Você não pode alterar o status da própria conta';
  END IF;
  IF NOT public.has_role(auth.uid(), 'admin')
   OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = auth.uid() AND is_active) THEN
   RAISE EXCEPTION 'Somente administradores ativos podem ativar ou desativar contas';
  END IF;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.protect_profile_financial_fields() FROM public, anon, authenticated;

-- 4. LANÇAMENTOS DO ADMIN: extrato e saldo mudam juntos, com a linha do usuário travada.
DROP POLICY IF EXISTS "Admins can insert transactions" ON public.transactions;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.transactions FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_record_transaction(
 _user_id uuid,
 _mode text,
 _material_id uuid DEFAULT NULL,
 _quantity numeric DEFAULT NULL,
 _amount numeric DEFAULT NULL,
 _collection_point_id uuid DEFAULT NULL,
 _description text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_uid uuid := auth.uid();
 v_profile public.profiles%ROWTYPE;
 v_rate public.material_rates%ROWTYPE;
 v_amount numeric;
 v_quantity numeric;
 v_balance numeric;
 v_id uuid;
BEGIN
 IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin')
  OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = v_uid AND is_active) THEN
  RAISE EXCEPTION 'Apenas administradores podem registrar transações';
 END IF;
 IF _mode IS NULL OR _mode NOT IN ('reciclagem', 'debito', 'ajuste') THEN RAISE EXCEPTION 'Tipo de transação inválido'; END IF;

 IF _mode = 'reciclagem' THEN
  v_quantity := round(_quantity, 2);
  IF v_quantity IS NULL OR v_quantity = 'NaN' OR v_quantity <= 0 THEN RAISE EXCEPTION 'Informe uma quantidade válida'; END IF;
  SELECT * INTO v_rate FROM public.material_rates WHERE id = _material_id AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Material indisponível'; END IF;
  IF v_rate.quantity_per_fenix <= 0 THEN RAISE EXCEPTION 'Taxa do material inválida'; END IF;
  v_amount := round(v_quantity * v_rate.fenix_per_unit / v_rate.quantity_per_fenix, 2);
 ELSE
  v_amount := round(_amount, 2);
 END IF;
 IF v_amount IS NULL OR v_amount = 'NaN' OR v_amount <= 0 THEN RAISE EXCEPTION 'Informe um valor válido'; END IF;

 SELECT * INTO v_profile FROM public.profiles WHERE user_id = _user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
 IF _mode = 'debito' AND v_profile.balance < v_amount THEN
  RAISE EXCEPTION 'Saldo insuficiente. Saldo atual: % FC', v_profile.balance;
 END IF;

 PERFORM set_config('app.bypass_financial_protection', 'on', true);
 INSERT INTO public.transactions (user_id, type, amount, category, material, weight_kg, collection_point_id, description)
 VALUES (
  _user_id,
  CASE WHEN _mode = 'debito' THEN 'debit' ELSE 'credit' END,
  v_amount,
  CASE _mode WHEN 'reciclagem' THEN 'reciclagem' WHEN 'debito' THEN 'troca' ELSE 'bonus' END,
  v_rate.material,
  v_quantity,
  _collection_point_id,
  COALESCE(NULLIF(btrim(_description), ''), CASE _mode
   WHEN 'reciclagem' THEN 'Reciclagem de ' || v_rate.material
   WHEN 'debito' THEN 'Débito/Resgate'
   ELSE 'Ajuste administrativo' END)
 ) RETURNING id INTO v_id;
 UPDATE public.profiles
  SET balance = balance + CASE WHEN _mode = 'debito' THEN -v_amount ELSE v_amount END,
   total_recycled_kg = total_recycled_kg + COALESCE(v_quantity, 0)
  WHERE user_id = _user_id RETURNING balance INTO v_balance;
 RETURN jsonb_build_object('success', true, 'transaction_id', v_id, 'amount', v_amount, 'balance', v_balance);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_record_transaction(uuid, text, uuid, numeric, numeric, uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_record_transaction(uuid, text, uuid, numeric, numeric, uuid, text) TO authenticated;
