-- Código de retirada, notificações, operadores de ponto, identificação do reciclador, metas e ranking.
-- Pode ser executada mais de uma vez com segurança.

-- Código curto sem caracteres ambíguos (0/O, 1/I). Usa os bytes aleatórios do uuid v4.
CREATE OR REPLACE FUNCTION public.generate_short_code()
RETURNS text LANGUAGE plpgsql VOLATILE SET search_path = public AS $$
DECLARE
 v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
 v_bytes bytea := uuid_send(gen_random_uuid());
 v_code text := '';
 v_index integer;
BEGIN
 FOREACH v_index IN ARRAY ARRAY[0, 1, 2, 3, 4, 5, 9, 10] LOOP
  v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, v_index) % 32) + 1, 1);
 END LOOP;
 RETURN v_code;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.generate_short_code() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.generate_short_code() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.normalize_short_code(_code text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 SELECT regexp_replace(upper(COALESCE(_code, '')), '[^A-Z0-9]', '', 'g');
$$;
REVOKE EXECUTE ON FUNCTION public.normalize_short_code(text) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_active_user(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id AND is_active);
$$;
REVOKE EXECUTE ON FUNCTION public.is_active_user(uuid) FROM public, anon, authenticated;

-- 1. PERFIL: código do reciclador, meta mensal e escolha de aparecer no ranking.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS member_code text DEFAULT public.generate_short_code();
ALTER TABLE public.profiles ALTER COLUMN member_code SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_member_code_key ON public.profiles(member_code);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS monthly_goal_fc numeric(10,2)
 CONSTRAINT profiles_monthly_goal_check CHECK (monthly_goal_fc > 0 AND monthly_goal_fc <= 100000);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS show_in_ranking boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.profiles.show_in_ranking IS 'Autorização do usuário para exibir o nome no ranking';

-- CPF e código identificam a pessoa no ponto de coleta: o próprio usuário não pode trocá-los.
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
 IF auth.uid() IS NOT NULL THEN
  NEW.member_code := OLD.member_code;
  IF NOT public.has_role(auth.uid(), 'admin') AND COALESCE(OLD.cpf, '') <> '' THEN
   NEW.cpf := OLD.cpf;
  END IF;
 END IF;
 IF NEW.is_active IS DISTINCT FROM OLD.is_active AND auth.uid() IS NOT NULL THEN
  IF OLD.user_id = auth.uid() THEN
   RAISE EXCEPTION 'Você não pode alterar o status da própria conta';
  END IF;
  IF NOT public.has_role(auth.uid(), 'admin') OR NOT public.is_active_user(auth.uid()) THEN
   RAISE EXCEPTION 'Somente administradores ativos podem ativar ou desativar contas';
  END IF;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.protect_profile_financial_fields() FROM public, anon, authenticated;

-- 2. EXTRATO: unidade do material e quem registrou o lançamento.
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'transactions' AND column_name = 'unit') THEN
  ALTER TABLE public.transactions ADD COLUMN unit text;
  UPDATE public.transactions t SET unit = (
   SELECT r.unit FROM public.material_rates r
   WHERE lower(btrim(r.material)) = lower(btrim(t.material)) ORDER BY r.active DESC LIMIT 1
  ) WHERE t.weight_kg > 0;
 END IF;
END;
$$;
COMMENT ON COLUMN public.transactions.weight_kg IS 'Quantidade reciclada, na unidade indicada em unit';
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS transactions_user_created_idx ON public.transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS transactions_recorded_by_idx ON public.transactions(recorded_by, created_at DESC);

-- 3. OPERADORES: vínculo entre usuário e ponto de coleta, administrado só por administradores.
CREATE TABLE IF NOT EXISTS public.collection_point_operators (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 collection_point_id uuid NOT NULL REFERENCES public.collection_points(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, collection_point_id)
);
ALTER TABLE public.collection_point_operators ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.collection_point_operators FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.collection_point_operators TO authenticated;
GRANT ALL ON public.collection_point_operators TO service_role;
DROP POLICY IF EXISTS "Operators read own points" ON public.collection_point_operators;
CREATE POLICY "Operators read own points" ON public.collection_point_operators FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS "Admins read operators" ON public.collection_point_operators;
CREATE POLICY "Admins read operators" ON public.collection_point_operators FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins add operators" ON public.collection_point_operators;
CREATE POLICY "Admins add operators" ON public.collection_point_operators FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins remove operators" ON public.collection_point_operators;
CREATE POLICY "Admins remove operators" ON public.collection_point_operators FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Sem ponto informado, verifica se a pessoa opera algum ponto ativo.
CREATE OR REPLACE FUNCTION public.is_point_operator(_user_id uuid, _collection_point_id uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT public.is_active_user(_user_id) AND EXISTS (
  SELECT 1 FROM public.collection_point_operators o JOIN public.collection_points c ON c.id = o.collection_point_id
  WHERE o.user_id = _user_id AND c.active AND (_collection_point_id IS NULL OR c.id = _collection_point_id));
$$;
REVOKE EXECUTE ON FUNCTION public.is_point_operator(uuid, uuid) FROM public, anon, authenticated;

-- Crédito de reciclagem, usado por administradores e operadores. Só é chamado por funções que já validaram o acesso.
CREATE OR REPLACE FUNCTION public.credit_recycling(
 _user_id uuid, _material_id uuid, _quantity numeric, _collection_point_id uuid, _description text, _recorded_by uuid
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_rate public.material_rates%ROWTYPE;
 v_quantity numeric := round(_quantity, 2);
 v_amount numeric;
 v_balance numeric;
 v_id uuid;
BEGIN
 IF v_quantity IS NULL OR v_quantity = 'NaN' OR v_quantity <= 0 THEN RAISE EXCEPTION 'Informe uma quantidade válida'; END IF;
 SELECT * INTO v_rate FROM public.material_rates WHERE id = _material_id AND active;
 IF NOT FOUND THEN RAISE EXCEPTION 'Material indisponível'; END IF;
 IF v_rate.quantity_per_fenix <= 0 THEN RAISE EXCEPTION 'Taxa do material inválida'; END IF;
 v_amount := round(v_quantity * v_rate.fenix_per_unit / v_rate.quantity_per_fenix, 2);
 IF v_amount IS NULL OR v_amount <= 0 THEN RAISE EXCEPTION 'A quantidade informada não gera Fênix Coins'; END IF;
 PERFORM 1 FROM public.profiles WHERE user_id = _user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
 PERFORM set_config('app.bypass_financial_protection', 'on', true);
 INSERT INTO public.transactions (user_id, type, amount, category, material, weight_kg, unit, collection_point_id, description, recorded_by)
 VALUES (_user_id, 'credit', v_amount, 'reciclagem', v_rate.material, v_quantity, v_rate.unit, _collection_point_id,
  COALESCE(NULLIF(btrim(_description), ''), 'Reciclagem de ' || v_rate.material), _recorded_by)
 RETURNING id INTO v_id;
 UPDATE public.profiles SET balance = balance + v_amount, total_recycled_kg = total_recycled_kg + v_quantity
  WHERE user_id = _user_id RETURNING balance INTO v_balance;
 PERFORM set_config('app.bypass_financial_protection', '', true);
 RETURN jsonb_build_object('success', true, 'transaction_id', v_id, 'amount', v_amount, 'balance', v_balance);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.credit_recycling(uuid, uuid, numeric, uuid, text, uuid) FROM public, anon, authenticated;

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
 v_amount numeric := round(_amount, 2);
 v_balance numeric;
 v_id uuid;
BEGIN
 IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin') OR NOT public.is_active_user(v_uid) THEN
  RAISE EXCEPTION 'Apenas administradores podem registrar transações';
 END IF;
 IF _mode IS NULL OR _mode NOT IN ('reciclagem', 'debito', 'ajuste') THEN RAISE EXCEPTION 'Tipo de transação inválido'; END IF;
 IF _mode = 'reciclagem' THEN
  RETURN public.credit_recycling(_user_id, _material_id, _quantity, _collection_point_id, _description, v_uid);
 END IF;

 IF v_amount IS NULL OR v_amount = 'NaN' OR v_amount <= 0 THEN RAISE EXCEPTION 'Informe um valor válido'; END IF;
 SELECT balance INTO v_balance FROM public.profiles WHERE user_id = _user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
 IF _mode = 'debito' AND v_balance < v_amount THEN
  RAISE EXCEPTION 'Saldo insuficiente. Saldo atual: % FC', v_balance;
 END IF;
 PERFORM set_config('app.bypass_financial_protection', 'on', true);
 INSERT INTO public.transactions (user_id, type, amount, category, collection_point_id, description, recorded_by)
 VALUES (
  _user_id,
  CASE WHEN _mode = 'debito' THEN 'debit' ELSE 'credit' END,
  v_amount,
  CASE WHEN _mode = 'debito' THEN 'troca' ELSE 'bonus' END,
  _collection_point_id,
  COALESCE(NULLIF(btrim(_description), ''), CASE WHEN _mode = 'debito' THEN 'Débito/Resgate' ELSE 'Ajuste administrativo' END),
  v_uid
 ) RETURNING id INTO v_id;
 UPDATE public.profiles SET balance = balance + CASE WHEN _mode = 'debito' THEN -v_amount ELSE v_amount END
  WHERE user_id = _user_id RETURNING balance INTO v_balance;
 PERFORM set_config('app.bypass_financial_protection', '', true);
 RETURN jsonb_build_object('success', true, 'transaction_id', v_id, 'amount', v_amount, 'balance', v_balance);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_record_transaction(uuid, text, uuid, numeric, numeric, uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_record_transaction(uuid, text, uuid, numeric, numeric, uuid, text) TO authenticated;

-- 4. IDENTIFICAÇÃO DO RECICLADOR por código (QR) ou CPF. Devolve só o necessário para o atendimento.
CREATE OR REPLACE FUNCTION public.find_recycler(_code text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_uid uuid := auth.uid();
 v_code text := public.normalize_short_code(_code);
 v_result jsonb;
 v_count integer;
BEGIN
 IF v_uid IS NULL OR NOT (public.is_point_operator(v_uid) OR (public.has_role(v_uid, 'admin') AND public.is_active_user(v_uid))) THEN
  RAISE EXCEPTION 'Sem permissão para identificar recicladores';
 END IF;
 SELECT count(*), jsonb_agg(jsonb_build_object('user_id', user_id, 'full_name', full_name, 'member_code', member_code)) -> 0
 INTO v_count, v_result FROM public.profiles
 WHERE is_active AND (member_code = v_code
  OR (v_code ~ '^([0-9]{11}|[0-9]{14})$' AND regexp_replace(COALESCE(cpf, ''), '\D', '', 'g') = v_code));
 IF v_count = 0 THEN RAISE EXCEPTION 'Reciclador não encontrado ou inativo'; END IF;
 IF v_count > 1 THEN RAISE EXCEPTION 'Há mais de uma conta com este CPF. Use o código do reciclador'; END IF;
 RETURN v_result;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.find_recycler(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.find_recycler(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.operator_record_recycling(
 _user_id uuid, _material_id uuid, _quantity numeric, _collection_point_id uuid
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
 IF v_uid IS NULL OR _collection_point_id IS NULL OR NOT public.is_point_operator(v_uid, _collection_point_id) THEN
  RAISE EXCEPTION 'Você não opera este ponto de coleta';
 END IF;
 IF _user_id = v_uid THEN RAISE EXCEPTION 'Você não pode registrar reciclagem para a própria conta'; END IF;
 IF NOT public.is_active_user(_user_id) THEN RAISE EXCEPTION 'Reciclador não encontrado ou inativo'; END IF;
 RETURN public.credit_recycling(_user_id, _material_id, _quantity, _collection_point_id, NULL, v_uid);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.operator_record_recycling(uuid, uuid, numeric, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.operator_record_recycling(uuid, uuid, numeric, uuid) TO authenticated;

-- Últimos registros feitos pelo próprio operador.
CREATE OR REPLACE FUNCTION public.operator_recent_records()
RETURNS TABLE (id uuid, created_at timestamptz, recycler_name text, material text, quantity numeric, unit text, amount numeric, point_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT t.id, t.created_at, p.full_name, t.material, t.weight_kg, t.unit, t.amount, c.name
 FROM public.transactions t
 LEFT JOIN public.profiles p ON p.user_id = t.user_id
 LEFT JOIN public.collection_points c ON c.id = t.collection_point_id
 WHERE t.recorded_by = auth.uid() AND t.category = 'reciclagem' AND public.is_point_operator(auth.uid())
 ORDER BY t.created_at DESC LIMIT 20;
$$;
REVOKE EXECUTE ON FUNCTION public.operator_recent_records() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.operator_recent_records() TO authenticated;

-- 5. CÓDIGO DE RETIRADA: fica em tabela própria porque só o cliente pode vê-lo.
CREATE TABLE IF NOT EXISTS public.order_pickup_codes (
 code text PRIMARY KEY DEFAULT public.generate_short_code(),
 customer_id uuid NOT NULL,
 order_id uuid UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
 system_order_id uuid UNIQUE REFERENCES public.system_orders(id) ON DELETE CASCADE,
 used_at timestamptz,
 CHECK (num_nonnulls(order_id, system_order_id) = 1)
);
CREATE INDEX IF NOT EXISTS order_pickup_codes_customer_idx ON public.order_pickup_codes(customer_id);
ALTER TABLE public.order_pickup_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_pickup_codes FROM anon, authenticated;
GRANT SELECT ON public.order_pickup_codes TO authenticated;
GRANT ALL ON public.order_pickup_codes TO service_role;
DROP POLICY IF EXISTS "Customers read own pickup codes" ON public.order_pickup_codes;
CREATE POLICY "Customers read own pickup codes" ON public.order_pickup_codes FOR SELECT TO authenticated USING (customer_id = auth.uid());

CREATE OR REPLACE FUNCTION public.create_pickup_code()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF TG_TABLE_NAME = 'orders' THEN
  INSERT INTO public.order_pickup_codes (customer_id, order_id) VALUES (NEW.customer_id, NEW.id);
 ELSE
  INSERT INTO public.order_pickup_codes (customer_id, system_order_id) VALUES (NEW.customer_id, NEW.id);
 END IF;
 RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_pickup_code() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS create_pickup_code ON public.orders;
CREATE TRIGGER create_pickup_code AFTER INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.create_pickup_code();
DROP TRIGGER IF EXISTS create_pickup_code ON public.system_orders;
CREATE TRIGGER create_pickup_code AFTER INSERT ON public.system_orders FOR EACH ROW EXECUTE FUNCTION public.create_pickup_code();

INSERT INTO public.order_pickup_codes (customer_id, order_id)
 SELECT customer_id, id FROM public.orders WHERE status NOT IN ('entregue', 'cancelado') ON CONFLICT DO NOTHING;
INSERT INTO public.order_pickup_codes (customer_id, system_order_id)
 SELECT customer_id, id FROM public.system_orders WHERE status NOT IN ('entregue', 'cancelado') ON CONFLICT DO NOTHING;

-- Com _confirm = false só mostra o pedido; com true, marca como entregue.
-- A mesma mensagem cobre código inexistente e de outra loja, para não revelar pedidos alheios.
CREATE OR REPLACE FUNCTION public.pickup_order(_code text, _confirm boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_uid uuid := auth.uid();
 v_is_admin boolean := public.has_role(auth.uid(), 'admin');
 v_pickup public.order_pickup_codes%ROWTYPE;
 v_product text;
 v_quantity integer;
 v_total numeric;
 v_customer text;
 v_status public.order_status;
 v_store_id uuid;
BEGIN
 IF v_uid IS NULL OR NOT public.is_active_user(v_uid) THEN RAISE EXCEPTION 'Conta indisponível'; END IF;
 SELECT * INTO v_pickup FROM public.order_pickup_codes WHERE code = public.normalize_short_code(_code);
 IF NOT FOUND THEN RAISE EXCEPTION 'Código não encontrado'; END IF;
 IF v_pickup.order_id IS NOT NULL THEN
  SELECT product_name, quantity, total_fc, customer_name, status, store_id
   INTO v_product, v_quantity, v_total, v_customer, v_status, v_store_id
   FROM public.orders WHERE id = v_pickup.order_id FOR UPDATE;
  IF NOT (v_is_admin OR public.owns_store(v_uid, v_store_id)) THEN RAISE EXCEPTION 'Código não encontrado'; END IF;
 ELSE
  SELECT product_name, quantity, total_fc, customer_name, status
   INTO v_product, v_quantity, v_total, v_customer, v_status
   FROM public.system_orders WHERE id = v_pickup.system_order_id FOR UPDATE;
  IF NOT (v_is_admin OR public.is_point_operator(v_uid)) THEN RAISE EXCEPTION 'Código não encontrado'; END IF;
  IF NOT v_is_admin AND v_pickup.customer_id = v_uid THEN RAISE EXCEPTION 'Você não pode confirmar a própria retirada'; END IF;
 END IF;
 IF v_status = 'entregue' THEN RAISE EXCEPTION 'Este pedido já foi entregue'; END IF;
 IF v_status = 'cancelado' THEN RAISE EXCEPTION 'Este pedido foi cancelado'; END IF;
 IF _confirm THEN
  IF v_pickup.order_id IS NOT NULL THEN
   UPDATE public.orders SET status = 'entregue' WHERE id = v_pickup.order_id;
  ELSE
   UPDATE public.system_orders SET status = 'entregue' WHERE id = v_pickup.system_order_id;
  END IF;
  UPDATE public.order_pickup_codes SET used_at = now() WHERE code = v_pickup.code;
 END IF;
 RETURN jsonb_build_object('confirmed', COALESCE(_confirm, false), 'product_name', v_product, 'quantity', v_quantity,
  'total_fc', v_total, 'customer_name', v_customer);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.pickup_order(text, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.pickup_order(text, boolean) TO authenticated;

-- 6. NOTIFICAÇÕES: criadas só por triggers; o usuário lê as suas e marca como lidas.
CREATE TABLE IF NOT EXISTS public.notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 title text NOT NULL,
 body text NOT NULL DEFAULT '',
 link text,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON public.notifications(user_id, created_at DESC);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notifications FROM anon, authenticated;
GRANT SELECT ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
DROP POLICY IF EXISTS "Users read own notifications" ON public.notifications;
CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.mark_notifications_read(_id uuid DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
 UPDATE public.notifications SET read_at = now()
 WHERE user_id = auth.uid() AND read_at IS NULL AND (_id IS NULL OR id = _id);
$$;
REVOKE EXECUTE ON FUNCTION public.mark_notifications_read(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mark_notifications_read(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.notify_order_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_item text := NEW.quantity || 'x ' || NEW.product_name;
 v_fc text := replace(to_char(NEW.total_fc, 'FM9999999990.00'), '.', ',') || ' FC';
BEGIN
 IF TG_OP = 'INSERT' THEN
  IF TG_TABLE_NAME = 'orders' THEN
   INSERT INTO public.notifications (user_id, title, body, link)
   SELECT owner_id, 'Novo pedido', v_item || ' para ' || COALESCE(NULLIF(NEW.customer_name, ''), 'cliente'), '/minha-loja'
   FROM public.stores WHERE id = NEW.store_id;
  ELSE
   INSERT INTO public.notifications (user_id, title, body, link)
   SELECT r.user_id, 'Novo pedido na Loja Ecoteiner', v_item || ' para ' || COALESCE(NULLIF(NEW.customer_name, ''), 'cliente'), '/admin?aba=orders'
   FROM public.user_roles r JOIN public.profiles p ON p.user_id = r.user_id AND p.is_active WHERE r.role = 'admin';
  END IF;
 ELSIF NEW.status = 'entregue' THEN
  INSERT INTO public.notifications (user_id, title, body, link) SELECT NEW.customer_id, 'Pedido entregue', v_item, '/pedidos'
  WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = NEW.customer_id);
 ELSIF NEW.status = 'cancelado' THEN
  INSERT INTO public.notifications (user_id, title, body, link)
  SELECT NEW.customer_id, 'Pedido cancelado', v_item || '. ' || v_fc || ' voltaram para o seu saldo.', '/pedidos'
  WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = NEW.customer_id);
 END IF;
 RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_order_change() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS notify_order_insert ON public.orders;
CREATE TRIGGER notify_order_insert AFTER INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.notify_order_change();
DROP TRIGGER IF EXISTS notify_order_status ON public.orders;
CREATE TRIGGER notify_order_status AFTER UPDATE ON public.orders FOR EACH ROW
 WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.notify_order_change();
DROP TRIGGER IF EXISTS notify_order_insert ON public.system_orders;
CREATE TRIGGER notify_order_insert AFTER INSERT ON public.system_orders FOR EACH ROW EXECUTE FUNCTION public.notify_order_change();
DROP TRIGGER IF EXISTS notify_order_status ON public.system_orders;
CREATE TRIGGER notify_order_status AFTER UPDATE ON public.system_orders FOR EACH ROW
 WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.notify_order_change();

-- Resgates e estornos já são avisados pelo pedido.
CREATE OR REPLACE FUNCTION public.notify_transaction()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_fc text := replace(to_char(NEW.amount, 'FM9999999990.00'), '.', ',') || ' FC';
BEGIN
 INSERT INTO public.notifications (user_id, title, body, link)
 VALUES (NEW.user_id, CASE NEW.category
  WHEN 'venda' THEN 'Vendas liberadas: ' || v_fc
  WHEN 'troca' THEN v_fc || ' debitados do seu saldo'
  ELSE 'Você ganhou ' || v_fc END, NEW.description, '/extrato');
 RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_transaction() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS notify_transaction ON public.transactions;
CREATE TRIGGER notify_transaction AFTER INSERT ON public.transactions FOR EACH ROW
 WHEN (NEW.category IN ('reciclagem', 'bonus', 'troca', 'venda')) EXECUTE FUNCTION public.notify_transaction();

-- A rotina diária também descarta notificações antigas.
CREATE OR REPLACE FUNCTION public.cleanup_old_orders()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count integer; v_system_count integer;
BEGIN
 WITH deleted AS (DELETE FROM public.orders WHERE created_at < now() - interval '2 years'
  AND (status = 'cancelado' OR released_at IS NOT NULL) RETURNING 1) SELECT count(*) INTO v_count FROM deleted;
 WITH deleted AS (DELETE FROM public.system_orders WHERE created_at < now() - interval '2 years' RETURNING 1) SELECT count(*) INTO v_system_count FROM deleted;
 DELETE FROM public.notifications WHERE created_at < now() - interval '90 days';
 RETURN v_count + v_system_count;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.cleanup_old_orders() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_old_orders() TO service_role;

-- 7. RANKING por FC ganhos com reciclagem. O nome só aparece com autorização; devolve os 10 primeiros e quem consulta.
CREATE OR REPLACE FUNCTION public.recycling_ranking(_month_only boolean DEFAULT true)
RETURNS TABLE (place bigint, display_name text, total_fc numeric, is_me boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 WITH totals AS (
  SELECT t.user_id, sum(t.amount) AS total FROM public.transactions t
  WHERE t.type = 'credit' AND t.category = 'reciclagem'
   AND (NOT COALESCE(_month_only, true) OR t.created_at >= date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo')
  GROUP BY t.user_id
 ), ranked AS (
  SELECT rank() OVER (ORDER BY x.total DESC) AS place, x.total, p.user_id, p.show_in_ranking,
   regexp_split_to_array(btrim(p.full_name), '\s+') AS names
  FROM totals x JOIN public.profiles p ON p.user_id = x.user_id AND p.is_active
 )
 SELECT r.place,
  CASE WHEN (r.show_in_ranking OR r.user_id = auth.uid()) AND r.names[1] <> '' THEN
   r.names[1] || CASE WHEN array_length(r.names, 1) > 1 THEN ' ' || left(r.names[array_length(r.names, 1)], 1) || '.' ELSE '' END
  ELSE 'Reciclador' END,
  r.total, r.user_id = auth.uid()
 FROM ranked r
 WHERE auth.uid() IS NOT NULL AND (r.place <= 10 OR r.user_id = auth.uid())
 ORDER BY r.place, r.user_id = auth.uid() DESC LIMIT 30;
$$;
REVOKE EXECUTE ON FUNCTION public.recycling_ranking(boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.recycling_ranking(boolean) TO authenticated;
