-- Coleta móvel: coletores, tabela de preços própria, pedidos de coleta em casa e aprovação.
-- Pode ser executada mais de uma vez com segurança.

-- 1. TABELA DE PREÇOS DA COLETA MÓVEL. Material sem linha ativa aqui não é aceito na coleta em casa.
CREATE TABLE IF NOT EXISTS public.mobile_material_rates (
 material_id uuid PRIMARY KEY REFERENCES public.material_rates(id) ON DELETE CASCADE,
 quantity_per_fenix numeric NOT NULL CHECK (quantity_per_fenix > 0 AND quantity_per_fenix <> 'NaN'),
 fenix_per_unit numeric NOT NULL DEFAULT 1 CHECK (fenix_per_unit > 0 AND fenix_per_unit <> 'NaN'),
 active boolean NOT NULL DEFAULT true,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.mobile_material_rates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mobile_material_rates FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.mobile_material_rates TO authenticated;
GRANT ALL ON public.mobile_material_rates TO service_role;
DROP POLICY IF EXISTS "Authenticated read mobile rates" ON public.mobile_material_rates;
CREATE POLICY "Authenticated read mobile rates" ON public.mobile_material_rates FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins insert mobile rates" ON public.mobile_material_rates;
CREATE POLICY "Admins insert mobile rates" ON public.mobile_material_rates FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins update mobile rates" ON public.mobile_material_rates;
CREATE POLICY "Admins update mobile rates" ON public.mobile_material_rates FOR UPDATE TO authenticated
 USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- O preço da coleta móvel é sempre menor que o do ponto fixo, qualquer que seja a tabela alterada.
CREATE OR REPLACE FUNCTION public.check_mobile_rate()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_fixed public.material_rates%ROWTYPE;
BEGIN
 IF TG_TABLE_NAME = 'mobile_material_rates' THEN
  NEW.updated_at := now();
  SELECT * INTO v_fixed FROM public.material_rates WHERE id = NEW.material_id FOR SHARE;
  IF NEW.active AND NEW.fenix_per_unit * v_fixed.quantity_per_fenix >= v_fixed.fenix_per_unit * NEW.quantity_per_fenix THEN
   RAISE EXCEPTION 'O preço de % na coleta móvel precisa ser menor que o do ponto fixo', v_fixed.material;
  END IF;
 ELSIF EXISTS (SELECT 1 FROM public.mobile_material_rates m WHERE m.material_id = NEW.id AND m.active
  AND m.fenix_per_unit * NEW.quantity_per_fenix >= NEW.fenix_per_unit * m.quantity_per_fenix) THEN
  RAISE EXCEPTION 'Com este valor, % valeria no ponto fixo o mesmo ou menos que na coleta móvel. Reduza antes o preço da coleta móvel', NEW.material;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.check_mobile_rate() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS check_mobile_rate ON public.mobile_material_rates;
CREATE TRIGGER check_mobile_rate BEFORE INSERT OR UPDATE ON public.mobile_material_rates FOR EACH ROW EXECUTE FUNCTION public.check_mobile_rate();
DROP TRIGGER IF EXISTS check_mobile_rate ON public.material_rates;
CREATE TRIGGER check_mobile_rate BEFORE UPDATE OF quantity_per_fenix, fenix_per_unit ON public.material_rates FOR EACH ROW EXECUTE FUNCTION public.check_mobile_rate();

-- 2. REGRAS AJUSTÁVEIS (linha única).
CREATE TABLE IF NOT EXISTS public.mobile_collection_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK (id),
 min_request_fc numeric(10,2) NOT NULL DEFAULT 5 CHECK (min_request_fc >= 0 AND min_request_fc <> 'NaN'),
 max_collection_fc numeric(10,2) NOT NULL DEFAULT 100 CHECK (max_collection_fc > 0 AND max_collection_fc <> 'NaN'),
 max_daily_fc numeric(10,2) NOT NULL DEFAULT 500 CHECK (max_daily_fc > 0 AND max_daily_fc <> 'NaN')
);
INSERT INTO public.mobile_collection_settings (id) VALUES (true) ON CONFLICT DO NOTHING;
ALTER TABLE public.mobile_collection_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mobile_collection_settings FROM anon, authenticated;
GRANT SELECT, UPDATE ON public.mobile_collection_settings TO authenticated;
GRANT ALL ON public.mobile_collection_settings TO service_role;
DROP POLICY IF EXISTS "Authenticated read mobile settings" ON public.mobile_collection_settings;
CREATE POLICY "Authenticated read mobile settings" ON public.mobile_collection_settings FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins update mobile settings" ON public.mobile_collection_settings;
CREATE POLICY "Admins update mobile settings" ON public.mobile_collection_settings FOR UPDATE TO authenticated
 USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 3. COLETORES MÓVEIS.
CREATE TABLE IF NOT EXISTS public.mobile_collectors (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 neighborhoods text[] NOT NULL CHECK (cardinality(neighborhoods) > 0),
 material_ids uuid[] NOT NULL DEFAULT '{}',
 schedule text NOT NULL DEFAULT '',
 photo_path text,
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN public.mobile_collectors.material_ids IS 'Materiais aceitos; vazio significa todos os da tabela da coleta móvel';
ALTER TABLE public.mobile_collectors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mobile_collectors FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mobile_collectors TO authenticated;
GRANT ALL ON public.mobile_collectors TO service_role;
DROP POLICY IF EXISTS "Collectors read own record" ON public.mobile_collectors;
CREATE POLICY "Collectors read own record" ON public.mobile_collectors FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS "Admins manage collectors" ON public.mobile_collectors;
CREATE POLICY "Admins manage collectors" ON public.mobile_collectors FOR ALL TO authenticated
 USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.is_mobile_collector(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT public.is_active_user(_user_id) AND EXISTS (SELECT 1 FROM public.mobile_collectors WHERE user_id = _user_id AND active);
$$;
REVOKE EXECUTE ON FUNCTION public.is_mobile_collector(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_active_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT public.has_role(_user_id, 'admin') AND public.is_active_user(_user_id);
$$;
REVOKE EXECUTE ON FUNCTION public.is_active_admin(uuid) FROM public, anon, authenticated;

-- 4. PEDIDOS. Sem acesso direto pela API: endereço e telefone só saem pelas funções abaixo.
CREATE TABLE IF NOT EXISTS public.collection_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 collector_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 origin text NOT NULL DEFAULT 'pedido' CHECK (origin IN ('pedido', 'avulsa')),
 status text NOT NULL DEFAULT 'solicitado' CHECK (status IN
  ('solicitado', 'aceito', 'a_caminho', 'aguardando_confirmacao', 'aguardando_aprovacao', 'concluido', 'cancelado')),
 neighborhood text NOT NULL,
 address text NOT NULL DEFAULT '',
 phone text NOT NULL DEFAULT '',
 notes text NOT NULL DEFAULT '',
 preferred_date date,
 period text NOT NULL DEFAULT 'qualquer' CHECK (period IN ('manha', 'tarde', 'noite', 'qualquer')),
 estimated_fc numeric(12,2),
 total_fc numeric(12,2),
 review_reason text,
 reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 collected_at timestamptz,
 finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS collection_requests_user_idx ON public.collection_requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS collection_requests_collector_idx ON public.collection_requests(collector_id, created_at DESC);
CREATE INDEX IF NOT EXISTS collection_requests_status_idx ON public.collection_requests(status, created_at);
CREATE TABLE IF NOT EXISTS public.collection_request_items (
 request_id uuid NOT NULL REFERENCES public.collection_requests(id) ON DELETE CASCADE,
 material_id uuid NOT NULL REFERENCES public.material_rates(id),
 material text NOT NULL,
 unit text NOT NULL,
 estimated_quantity numeric(10,2),
 collected_quantity numeric(10,2),
 amount numeric(12,2),
 PRIMARY KEY (request_id, material_id)
);
ALTER TABLE public.collection_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_request_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.collection_requests, public.collection_request_items FROM anon, authenticated;
GRANT ALL ON public.collection_requests, public.collection_request_items TO service_role;

ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS collection_request_id uuid REFERENCES public.collection_requests(id) ON DELETE SET NULL;
COMMENT ON COLUMN public.transactions.collection_request_id IS 'Preenchido quando o crédito veio da coleta móvel';

-- Foto do coletor: arquivo privado, visível a administradores, ao próprio coletor e a quem ele está atendendo.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
 VALUES ('collector-photos', 'collector-photos', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
 ON CONFLICT (id) DO NOTHING;
CREATE OR REPLACE FUNCTION public.can_view_collector_photo(_path text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT public.has_role(auth.uid(), 'admin') OR EXISTS (
  SELECT 1 FROM public.mobile_collectors c WHERE c.photo_path = _path AND (c.user_id = auth.uid() OR EXISTS (
   SELECT 1 FROM public.collection_requests r WHERE r.collector_id = c.user_id AND r.user_id = auth.uid()
    AND r.status IN ('aceito', 'a_caminho', 'aguardando_confirmacao'))));
$$;
REVOKE EXECUTE ON FUNCTION public.can_view_collector_photo(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_view_collector_photo(text) TO authenticated;
DROP POLICY IF EXISTS "View collector photos" ON storage.objects;
CREATE POLICY "View collector photos" ON storage.objects FOR SELECT TO authenticated
 USING (bucket_id = 'collector-photos' AND public.can_view_collector_photo(name));
DROP POLICY IF EXISTS "Admins upload collector photos" ON storage.objects;
CREATE POLICY "Admins upload collector photos" ON storage.objects FOR INSERT TO authenticated
 WITH CHECK (bucket_id = 'collector-photos' AND public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins delete collector photos" ON storage.objects;
CREATE POLICY "Admins delete collector photos" ON storage.objects FOR DELETE TO authenticated
 USING (bucket_id = 'collector-photos' AND public.has_role(auth.uid(), 'admin'));

-- 5. FUNÇÕES INTERNAS.
CREATE OR REPLACE FUNCTION public.notify_user(_user_id uuid, _title text, _body text, _link text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
 INSERT INTO public.notifications (user_id, title, body, link)
 SELECT id, _title, COALESCE(_body, ''), _link FROM auth.users WHERE id = _user_id;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_user(uuid, text, text, text) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.format_fc(_amount numeric)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 SELECT replace(to_char(_amount, 'FM9999999990.00'), '.', ',') || ' FC';
$$;
REVOKE EXECUTE ON FUNCTION public.format_fc(numeric) FROM public, anon, authenticated;

-- Valida os materiais informados e calcula o valor pela tabela da coleta móvel.
CREATE OR REPLACE FUNCTION public.price_mobile_items(_items jsonb)
RETURNS TABLE (material_id uuid, material text, unit text, quantity numeric, amount numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_item jsonb; v_seen uuid[] := '{}';
BEGIN
 IF _items IS NULL OR jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) NOT BETWEEN 1 AND 50 THEN
  RAISE EXCEPTION 'Informe ao menos um material';
 END IF;
 FOR v_item IN SELECT value FROM jsonb_array_elements(_items) LOOP
  material_id := (v_item ->> 'material_id')::uuid;
  quantity := round((v_item ->> 'quantity')::numeric, 2);
  IF quantity IS NULL OR quantity = 'NaN' OR quantity <= 0 OR quantity > 100000 THEN RAISE EXCEPTION 'Informe uma quantidade válida'; END IF;
  IF material_id = ANY (v_seen) THEN RAISE EXCEPTION 'Há um material repetido'; END IF;
  v_seen := v_seen || material_id;
  SELECT r.material, r.unit, round(quantity * m.fenix_per_unit / m.quantity_per_fenix, 2) INTO material, unit, amount
   FROM public.mobile_material_rates m JOIN public.material_rates r ON r.id = m.material_id
   WHERE m.material_id = price_mobile_items.material_id AND m.active AND r.active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Material não aceito na coleta móvel'; END IF;
  RETURN NEXT;
 END LOOP;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.price_mobile_items(jsonb) FROM public, anon, authenticated;

-- O coletor atende o bairro e aceita todos os materiais do pedido?
CREATE OR REPLACE FUNCTION public.collector_covers(_collector_id uuid, _neighborhood text, _material_ids uuid[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT public.is_mobile_collector(_collector_id) AND EXISTS (
  SELECT 1 FROM public.mobile_collectors c WHERE c.user_id = _collector_id
   AND EXISTS (SELECT 1 FROM unnest(c.neighborhoods) n WHERE lower(btrim(n)) = lower(btrim(_neighborhood)))
   AND (cardinality(c.material_ids) = 0 OR _material_ids <@ c.material_ids));
$$;
REVOKE EXECUTE ON FUNCTION public.collector_covers(uuid, text, uuid[]) FROM public, anon, authenticated;

-- Formato único de saída. Endereço, telefone e observações só vão quando _contact é verdadeiro.
CREATE OR REPLACE FUNCTION public.collection_request_json(_request public.collection_requests, _contact boolean)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT jsonb_build_object(
  'id', _request.id, 'origin', _request.origin, 'status', _request.status, 'neighborhood', _request.neighborhood,
  'preferred_date', _request.preferred_date, 'period', _request.period, 'estimated_fc', _request.estimated_fc,
  'total_fc', _request.total_fc, 'review_reason', _request.review_reason, 'created_at', _request.created_at,
  'collected_at', _request.collected_at, 'finished_at', _request.finished_at,
  'address', CASE WHEN _contact THEN _request.address END,
  'phone', CASE WHEN _contact THEN _request.phone END,
  'notes', CASE WHEN _contact THEN _request.notes END,
  'items', COALESCE((SELECT jsonb_agg(jsonb_build_object('material_id', i.material_id, 'material', i.material, 'unit', i.unit,
   'estimated_quantity', i.estimated_quantity, 'collected_quantity', i.collected_quantity, 'amount', i.amount) ORDER BY i.material)
   FROM public.collection_request_items i WHERE i.request_id = _request.id), '[]'::jsonb));
$$;
REVOKE EXECUTE ON FUNCTION public.collection_request_json(public.collection_requests, boolean) FROM public, anon, authenticated;

-- Devolve o pedido à fila; uma coleta avulsa, que não veio de pedido, é cancelada.
CREATE OR REPLACE FUNCTION public.release_collection(_request_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_request public.collection_requests%ROWTYPE;
BEGIN
 SELECT * INTO v_request FROM public.collection_requests WHERE id = _request_id FOR UPDATE;
 UPDATE public.collection_request_items SET collected_quantity = NULL, amount = NULL WHERE request_id = _request_id;
 IF v_request.origin = 'avulsa' THEN
  UPDATE public.collection_requests SET status = 'cancelado', finished_at = now() WHERE id = _request_id;
  PERFORM public.notify_user(v_request.user_id, 'Coleta cancelada', 'O registro da coleta foi cancelado.', '/coleta');
 ELSE
  UPDATE public.collection_requests SET status = 'solicitado', collector_id = NULL, total_fc = NULL, review_reason = NULL, collected_at = NULL
   WHERE id = _request_id;
  PERFORM public.notify_user(v_request.user_id, 'Procurando outro coletor', 'O coletor não poderá atender. Seu pedido voltou para a fila.', '/coleta');
 END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.release_collection(uuid) FROM public, anon, authenticated;

-- Coletor pausado ou removido: os pedidos ainda não coletados voltam para a fila.
CREATE OR REPLACE FUNCTION public.release_collector_requests()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF TG_OP = 'DELETE' OR (OLD.active AND NOT NEW.active) THEN
  PERFORM public.release_collection(id) FROM public.collection_requests
   WHERE collector_id = OLD.user_id AND status IN ('aceito', 'a_caminho');
 END IF;
 RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.release_collector_requests() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS release_collector_requests ON public.mobile_collectors;
CREATE TRIGGER release_collector_requests AFTER UPDATE OR DELETE ON public.mobile_collectors
 FOR EACH ROW EXECUTE FUNCTION public.release_collector_requests();

-- Credita exatamente os valores que o morador ou o administrador viu ao confirmar.
CREATE OR REPLACE FUNCTION public.finish_collection(_request_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_request public.collection_requests%ROWTYPE; v_item public.collection_request_items%ROWTYPE;
BEGIN
 SELECT * INTO v_request FROM public.collection_requests WHERE id = _request_id FOR UPDATE;
 IF v_request.status NOT IN ('aguardando_confirmacao', 'aguardando_aprovacao') THEN RAISE EXCEPTION 'Esta coleta já foi finalizada'; END IF;
 IF NOT public.is_active_user(v_request.user_id) THEN RAISE EXCEPTION 'A conta do morador está desativada'; END IF;
 PERFORM 1 FROM public.profiles WHERE user_id = v_request.user_id FOR UPDATE;
 PERFORM set_config('app.bypass_financial_protection', 'on', true);
 FOR v_item IN SELECT * FROM public.collection_request_items WHERE request_id = _request_id AND amount > 0 ORDER BY material LOOP
  INSERT INTO public.transactions (user_id, type, amount, category, material, weight_kg, unit, description, recorded_by, collection_request_id)
  VALUES (v_request.user_id, 'credit', v_item.amount, 'reciclagem', v_item.material, v_item.collected_quantity, v_item.unit,
   'Coleta em casa: ' || v_item.material, v_request.collector_id, _request_id);
  UPDATE public.profiles SET balance = balance + v_item.amount, total_recycled_kg = total_recycled_kg + v_item.collected_quantity
   WHERE user_id = v_request.user_id;
 END LOOP;
 PERFORM set_config('app.bypass_financial_protection', '', true);
 UPDATE public.collection_requests SET status = 'concluido', finished_at = now() WHERE id = _request_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.finish_collection(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.send_collection_to_review(_request_id uuid, _reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE public.collection_requests SET status = 'aguardando_aprovacao', review_reason = _reason WHERE id = _request_id;
 PERFORM public.notify_user(r.user_id, 'Coleta aguardando aprovação', _reason, '/admin?aba=mobile')
  FROM public.user_roles r WHERE r.role = 'admin' AND public.is_active_user(r.user_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.send_collection_to_review(uuid, text) FROM public, anon, authenticated;

-- 6. MORADOR.
-- Bairros atendidos agora, com os horários dos coletores.
CREATE OR REPLACE FUNCTION public.mobile_collection_areas()
RETURNS TABLE (neighborhood text, schedules text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT min(btrim(n)), COALESCE(array_agg(DISTINCT c.schedule) FILTER (WHERE c.schedule <> ''), '{}')
 FROM public.mobile_collectors c JOIN public.profiles p ON p.user_id = c.user_id AND p.is_active, unnest(c.neighborhoods) n
 WHERE auth.uid() IS NOT NULL AND c.active AND c.user_id <> auth.uid() AND btrim(n) <> ''
 GROUP BY lower(btrim(n)) ORDER BY 1;
$$;
REVOKE EXECUTE ON FUNCTION public.mobile_collection_areas() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mobile_collection_areas() TO authenticated;

CREATE OR REPLACE FUNCTION public.request_collection(
 _neighborhood text, _address text, _phone text, _preferred_date date, _period text, _notes text, _items jsonb
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_uid uuid := auth.uid();
 v_id uuid;
 v_total numeric;
 v_min numeric;
 v_materials uuid[];
 v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
 IF v_uid IS NULL OR NOT public.is_active_user(v_uid) THEN RAISE EXCEPTION 'Conta indisponível'; END IF;
 IF length(btrim(COALESCE(_address, ''))) NOT BETWEEN 5 AND 300 THEN RAISE EXCEPTION 'Informe o endereço completo'; END IF;
 IF length(regexp_replace(COALESCE(_phone, ''), '\D', '', 'g')) NOT BETWEEN 10 AND 11 THEN RAISE EXCEPTION 'Informe um telefone com DDD'; END IF;
 IF length(COALESCE(_notes, '')) > 500 THEN RAISE EXCEPTION 'A observação pode ter até 500 caracteres'; END IF;
 IF _preferred_date IS NULL OR _preferred_date < v_today OR _preferred_date > v_today + 30 THEN
  RAISE EXCEPTION 'Escolha uma data nos próximos 30 dias';
 END IF;
 IF _period IS NULL OR _period NOT IN ('manha', 'tarde', 'noite', 'qualquer') THEN RAISE EXCEPTION 'Período inválido'; END IF;
 -- Trava o perfil para que envios simultâneos não passem do limite de pedidos abertos.
 PERFORM 1 FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
 IF (SELECT count(*) FROM public.collection_requests WHERE user_id = v_uid AND origin = 'pedido'
  AND status IN ('solicitado', 'aceito', 'a_caminho')) >= 3 THEN
  RAISE EXCEPTION 'Você já tem 3 coletas em aberto';
 END IF;
 SELECT sum(amount), array_agg(material_id) INTO v_total, v_materials FROM public.price_mobile_items(_items);
 SELECT min_request_fc INTO v_min FROM public.mobile_collection_settings;
 IF v_total <= 0 THEN RAISE EXCEPTION 'A quantidade informada não gera Fênix Coins'; END IF;
 IF v_total < v_min THEN
  RAISE EXCEPTION 'O pedido mínimo para coleta em casa é de %. O seu soma %', public.format_fc(v_min), public.format_fc(v_total);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.mobile_collectors WHERE user_id <> v_uid AND public.collector_covers(user_id, _neighborhood, v_materials)) THEN
  RAISE EXCEPTION 'Nenhum coletor deste bairro aceita todos esses materiais juntos. Tente fazer pedidos separados';
 END IF;
 INSERT INTO public.collection_requests (user_id, neighborhood, address, phone, notes, preferred_date, period, estimated_fc)
 VALUES (v_uid, btrim(_neighborhood), btrim(_address), btrim(_phone), btrim(COALESCE(_notes, '')), _preferred_date, _period, v_total)
 RETURNING id INTO v_id;
 INSERT INTO public.collection_request_items (request_id, material_id, material, unit, estimated_quantity)
 SELECT v_id, i.material_id, i.material, i.unit, i.quantity FROM public.price_mobile_items(_items) i;
 PERFORM public.notify_user(user_id, 'Nova coleta disponível', 'Bairro ' || btrim(_neighborhood), '/coletor')
  FROM public.mobile_collectors WHERE user_id <> v_uid AND public.collector_covers(user_id, _neighborhood, v_materials);
 RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.request_collection(text, text, text, date, text, text, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.request_collection(text, text, text, date, text, text, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.my_collection_requests()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT COALESCE(jsonb_agg(public.collection_request_json(r, true) || jsonb_build_object('collector_name', p.full_name,
   'collector_photo', CASE WHEN r.status IN ('aceito', 'a_caminho', 'aguardando_confirmacao') THEN c.photo_path END) ORDER BY r.created_at DESC), '[]'::jsonb)
 FROM (SELECT * FROM public.collection_requests WHERE user_id = auth.uid() ORDER BY created_at DESC LIMIT 50) q
 JOIN public.collection_requests r ON r.id = q.id
 LEFT JOIN public.profiles p ON p.user_id = r.collector_id
 LEFT JOIN public.mobile_collectors c ON c.user_id = r.collector_id;
$$;
REVOKE EXECUTE ON FUNCTION public.my_collection_requests() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_collection_requests() TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_collection(_request_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_request public.collection_requests%ROWTYPE;
BEGIN
 SELECT * INTO v_request FROM public.collection_requests WHERE id = _request_id AND user_id = auth.uid() FOR UPDATE;
 IF NOT FOUND OR NOT public.is_active_user(auth.uid()) THEN RAISE EXCEPTION 'Coleta não encontrada'; END IF;
 IF v_request.status NOT IN ('solicitado', 'aceito', 'a_caminho') THEN RAISE EXCEPTION 'Esta coleta não pode mais ser cancelada'; END IF;
 UPDATE public.collection_requests SET status = 'cancelado', finished_at = now() WHERE id = _request_id;
 PERFORM public.notify_user(v_request.collector_id, 'Coleta cancelada pelo morador', 'Bairro ' || v_request.neighborhood, '/coletor');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.cancel_collection(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.cancel_collection(uuid) TO authenticated;

-- _expected_total é o valor mostrado na tela: se o coletor corrigiu o registro nesse meio tempo, o morador confere de novo.
CREATE OR REPLACE FUNCTION public.confirm_collection(_request_id uuid, _accept boolean, _expected_total numeric)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_request public.collection_requests%ROWTYPE;
 v_settings public.mobile_collection_settings%ROWTYPE;
 v_day numeric;
BEGIN
 SELECT * INTO v_request FROM public.collection_requests WHERE id = _request_id AND user_id = auth.uid() FOR UPDATE;
 IF NOT FOUND OR NOT public.is_active_user(auth.uid()) THEN RAISE EXCEPTION 'Coleta não encontrada'; END IF;
 IF v_request.status <> 'aguardando_confirmacao' THEN RAISE EXCEPTION 'Esta coleta não está aguardando sua confirmação'; END IF;
 IF v_request.total_fc IS DISTINCT FROM _expected_total THEN RAISE EXCEPTION 'O coletor corrigiu os valores. Confira novamente'; END IF;
 IF NOT COALESCE(_accept, false) THEN
  UPDATE public.collection_requests SET status = 'a_caminho' WHERE id = _request_id;
  PERFORM public.notify_user(v_request.collector_id, 'Morador contestou o registro', 'Confira as quantidades e registre de novo.', '/coletor');
  RETURN 'a_caminho';
 END IF;
 -- A trava no coletor impede que confirmações simultâneas passem do limite diário.
 PERFORM 1 FROM public.mobile_collectors WHERE user_id = v_request.collector_id FOR UPDATE;
 SELECT * INTO v_settings FROM public.mobile_collection_settings;
 SELECT COALESCE(sum(total_fc), 0) INTO v_day FROM public.collection_requests
  WHERE collector_id = v_request.collector_id AND status = 'concluido'
   AND (collected_at AT TIME ZONE 'America/Sao_Paulo')::date = (v_request.collected_at AT TIME ZONE 'America/Sao_Paulo')::date;
 IF v_request.total_fc > v_settings.max_collection_fc THEN
  PERFORM public.send_collection_to_review(_request_id, 'Acima do limite de ' || public.format_fc(v_settings.max_collection_fc) || ' por coleta');
  RETURN 'aguardando_aprovacao';
 ELSIF v_day + v_request.total_fc > v_settings.max_daily_fc THEN
  PERFORM public.send_collection_to_review(_request_id, 'Coletor passou do limite de ' || public.format_fc(v_settings.max_daily_fc) || ' por dia');
  RETURN 'aguardando_aprovacao';
 ELSIF NOT EXISTS (SELECT 1 FROM public.mobile_collectors WHERE user_id = v_request.collector_id AND active) THEN
  PERFORM public.send_collection_to_review(_request_id, 'O coletor foi pausado ou removido');
  RETURN 'aguardando_aprovacao';
 END IF;
 PERFORM public.finish_collection(_request_id);
 RETURN 'concluido';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.confirm_collection(uuid, boolean, numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.confirm_collection(uuid, boolean, numeric) TO authenticated;

-- 7. COLETOR.
CREATE OR REPLACE FUNCTION public.collector_requests()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
 IF v_uid IS NULL OR NOT public.is_mobile_collector(v_uid) THEN RAISE EXCEPTION 'Você não é um coletor móvel ativo'; END IF;
 RETURN jsonb_build_object(
  -- Antes do aceite: só bairro, data e materiais.
  'available', COALESCE((SELECT jsonb_agg(public.collection_request_json(r, false) ORDER BY r.preferred_date, r.created_at)
   FROM public.collection_requests r WHERE r.status = 'solicitado' AND r.user_id <> v_uid AND public.collector_covers(v_uid, r.neighborhood,
    (SELECT array_agg(i.material_id) FROM public.collection_request_items i WHERE i.request_id = r.id))), '[]'::jsonb),
  'open', COALESCE((SELECT jsonb_agg(public.collection_request_json(r, true) || jsonb_build_object('resident_name', p.full_name) ORDER BY r.preferred_date NULLS FIRST, r.created_at)
   FROM public.collection_requests r LEFT JOIN public.profiles p ON p.user_id = r.user_id
   WHERE r.collector_id = v_uid AND r.status IN ('aceito', 'a_caminho', 'aguardando_confirmacao')), '[]'::jsonb),
  -- Depois de encerrada, a coleta não mostra mais endereço nem telefone.
  'history', COALESCE((SELECT jsonb_agg(public.collection_request_json(h, false) || jsonb_build_object('resident_name', p.full_name) ORDER BY h.created_at DESC)
   FROM (SELECT * FROM public.collection_requests WHERE collector_id = v_uid AND status IN ('aguardando_aprovacao', 'concluido', 'cancelado')
    ORDER BY created_at DESC LIMIT 20) q JOIN public.collection_requests h ON h.id = q.id LEFT JOIN public.profiles p ON p.user_id = h.user_id), '[]'::jsonb));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.collector_requests() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.collector_requests() TO authenticated;

CREATE OR REPLACE FUNCTION public.collector_update_request(_request_id uuid, _action text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_request public.collection_requests%ROWTYPE; v_name text;
BEGIN
 IF v_uid IS NULL OR NOT public.is_mobile_collector(v_uid) THEN RAISE EXCEPTION 'Você não é um coletor móvel ativo'; END IF;
 SELECT * INTO v_request FROM public.collection_requests WHERE id = _request_id FOR UPDATE;
 IF _action = 'aceitar' THEN
  IF v_request.id IS NULL OR v_request.status <> 'solicitado' THEN RAISE EXCEPTION 'Este pedido não está mais disponível'; END IF;
  IF v_request.user_id = v_uid THEN RAISE EXCEPTION 'Você não pode atender o próprio pedido'; END IF;
  IF NOT public.collector_covers(v_uid, v_request.neighborhood,
   (SELECT array_agg(material_id) FROM public.collection_request_items WHERE request_id = _request_id)) THEN
   RAISE EXCEPTION 'Este pedido está fora da sua área ou dos seus materiais';
  END IF;
  UPDATE public.collection_requests SET status = 'aceito', collector_id = v_uid WHERE id = _request_id;
  SELECT full_name INTO v_name FROM public.profiles WHERE user_id = v_uid;
  PERFORM public.notify_user(v_request.user_id, 'Coleta aceita', COALESCE(NULLIF(v_name, ''), 'Um coletor') || ' vai buscar seus recicláveis.', '/coleta');
  RETURN;
 END IF;
 IF v_request.id IS NULL OR v_request.collector_id IS DISTINCT FROM v_uid THEN RAISE EXCEPTION 'Coleta não encontrada'; END IF;
 IF _action = 'a_caminho' AND v_request.status = 'aceito' THEN
  UPDATE public.collection_requests SET status = 'a_caminho' WHERE id = _request_id;
  PERFORM public.notify_user(v_request.user_id, 'Coletor a caminho', 'Deixe os recicláveis separados.', '/coleta');
 ELSIF _action = 'devolver' AND v_request.status IN ('aceito', 'a_caminho') THEN
  PERFORM public.release_collection(_request_id);
 ELSE
  RAISE EXCEPTION 'Ação indisponível para esta coleta';
 END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.collector_update_request(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.collector_update_request(uuid, text) TO authenticated;

-- Identificação do reciclador: agora também para coletores móveis.
CREATE OR REPLACE FUNCTION public.find_recycler(_code text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_uid uuid := auth.uid();
 v_code text := public.normalize_short_code(_code);
 v_result jsonb;
 v_count integer;
BEGIN
 IF v_uid IS NULL OR NOT (public.is_point_operator(v_uid) OR public.is_mobile_collector(v_uid) OR public.is_active_admin(v_uid)) THEN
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

-- Registra o que foi pesado. Nada é creditado aqui: o morador confirma no celular dele
-- ou, sem celular, o administrador aprova. Sem _request_id, registra uma coleta avulsa.
CREATE OR REPLACE FUNCTION public.collector_record_collection(
 _request_id uuid, _items jsonb, _without_phone boolean DEFAULT false, _code text DEFAULT NULL, _neighborhood text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 v_uid uuid := auth.uid();
 v_request public.collection_requests%ROWTYPE;
 v_resident uuid;
 v_total numeric;
BEGIN
 IF v_uid IS NULL OR NOT public.is_mobile_collector(v_uid) THEN RAISE EXCEPTION 'Você não é um coletor móvel ativo'; END IF;
 IF _request_id IS NULL OR COALESCE(_without_phone, false) THEN
  v_resident := (public.find_recycler(_code) ->> 'user_id')::uuid;
 END IF;
 IF _request_id IS NULL THEN
  IF v_resident = v_uid THEN RAISE EXCEPTION 'Você não pode registrar coleta para a própria conta'; END IF;
  IF NOT public.collector_covers(v_uid, _neighborhood, '{}') THEN RAISE EXCEPTION 'Escolha um dos seus bairros'; END IF;
  INSERT INTO public.collection_requests (user_id, collector_id, origin, status, neighborhood)
  VALUES (v_resident, v_uid, 'avulsa', 'a_caminho', btrim(_neighborhood)) RETURNING * INTO v_request;
 ELSE
  SELECT * INTO v_request FROM public.collection_requests WHERE id = _request_id AND collector_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Coleta não encontrada'; END IF;
  IF v_request.status NOT IN ('aceito', 'a_caminho', 'aguardando_confirmacao') THEN RAISE EXCEPTION 'Esta coleta não pode mais ser alterada'; END IF;
  IF v_resident IS NOT NULL AND v_resident <> v_request.user_id THEN RAISE EXCEPTION 'O CPF ou código não é da pessoa que pediu a coleta'; END IF;
 END IF;
 UPDATE public.collection_request_items SET collected_quantity = NULL, amount = NULL WHERE request_id = v_request.id;
 INSERT INTO public.collection_request_items (request_id, material_id, material, unit, collected_quantity, amount)
 SELECT v_request.id, i.material_id, i.material, i.unit, i.quantity, i.amount FROM public.price_mobile_items(_items) i
 ON CONFLICT (request_id, material_id) DO UPDATE SET material = EXCLUDED.material, unit = EXCLUDED.unit,
  collected_quantity = EXCLUDED.collected_quantity, amount = EXCLUDED.amount;
 SELECT sum(amount) INTO v_total FROM public.collection_request_items WHERE request_id = v_request.id;
 IF v_total IS NULL OR v_total <= 0 THEN RAISE EXCEPTION 'A quantidade informada não gera Fênix Coins'; END IF;
 UPDATE public.collection_requests SET total_fc = v_total, collected_at = now(), status = 'aguardando_confirmacao' WHERE id = v_request.id;
 IF COALESCE(_without_phone, false) THEN
  PERFORM public.send_collection_to_review(v_request.id, 'Morador sem celular na hora da coleta');
  PERFORM public.notify_user(v_request.user_id, 'Coleta registrada', public.format_fc(v_total) || ' aguardando aprovação do administrador.', '/coleta');
 ELSE
  PERFORM public.notify_user(v_request.user_id, 'Confirme sua coleta', 'Confira as quantidades para receber ' || public.format_fc(v_total) || '.', '/coleta');
 END IF;
 RETURN jsonb_build_object('id', v_request.id, 'total_fc', v_total);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.collector_record_collection(uuid, jsonb, boolean, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.collector_record_collection(uuid, jsonb, boolean, text, text) TO authenticated;

-- 8. ADMINISTRADOR.
CREATE OR REPLACE FUNCTION public.admin_collection_requests()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_active_admin(auth.uid()) THEN RAISE EXCEPTION 'Apenas administradores'; END IF;
 RETURN (SELECT COALESCE(jsonb_agg(public.collection_request_json(r, true)
   || jsonb_build_object('resident_name', p.full_name, 'collector_name', c.full_name) ORDER BY r.created_at DESC), '[]'::jsonb)
  FROM (SELECT * FROM public.collection_requests
   ORDER BY (status NOT IN ('concluido', 'cancelado')) DESC, created_at DESC LIMIT 200) q
  JOIN public.collection_requests r ON r.id = q.id
  LEFT JOIN public.profiles p ON p.user_id = r.user_id LEFT JOIN public.profiles c ON c.user_id = r.collector_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_collection_requests() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_collection_requests() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_review_collection(_request_id uuid, _action text, _expected_total numeric DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_request public.collection_requests%ROWTYPE;
BEGIN
 IF v_uid IS NULL OR NOT public.is_active_admin(v_uid) THEN RAISE EXCEPTION 'Apenas administradores'; END IF;
 SELECT * INTO v_request FROM public.collection_requests WHERE id = _request_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Coleta não encontrada'; END IF;
 IF _action = 'aprovar' AND v_request.status IN ('aguardando_aprovacao', 'aguardando_confirmacao') THEN
  IF v_uid = v_request.user_id OR v_uid = v_request.collector_id THEN RAISE EXCEPTION 'Outro administrador precisa aprovar esta coleta'; END IF;
  IF v_request.total_fc IS DISTINCT FROM _expected_total THEN RAISE EXCEPTION 'Os valores mudaram. Confira novamente'; END IF;
  UPDATE public.collection_requests SET reviewed_by = v_uid WHERE id = _request_id;
  PERFORM public.finish_collection(_request_id);
 ELSIF _action = 'devolver' AND v_request.status IN ('aceito', 'a_caminho') THEN
  PERFORM public.release_collection(_request_id);
 ELSIF _action = 'cancelar' AND v_request.status NOT IN ('concluido', 'cancelado') THEN
  UPDATE public.collection_requests SET status = 'cancelado', reviewed_by = v_uid, finished_at = now() WHERE id = _request_id;
  PERFORM public.notify_user(v_request.user_id, 'Coleta cancelada', 'A coleta foi cancelada pela administração.', '/coleta');
  PERFORM public.notify_user(v_request.collector_id, 'Coleta cancelada', 'Cancelada pela administração. Bairro ' || v_request.neighborhood, '/coletor');
 ELSE
  RAISE EXCEPTION 'Ação indisponível para esta coleta';
 END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_review_collection(uuid, text, numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_collection(uuid, text, numeric) TO authenticated;

-- A rotina diária também descarta coletas encerradas há mais de 2 anos, com seus endereços.
CREATE OR REPLACE FUNCTION public.cleanup_old_orders()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count integer; v_system_count integer;
BEGIN
 WITH deleted AS (DELETE FROM public.orders WHERE created_at < now() - interval '2 years'
  AND (status = 'cancelado' OR released_at IS NOT NULL) RETURNING 1) SELECT count(*) INTO v_count FROM deleted;
 WITH deleted AS (DELETE FROM public.system_orders WHERE created_at < now() - interval '2 years' RETURNING 1) SELECT count(*) INTO v_system_count FROM deleted;
 DELETE FROM public.notifications WHERE created_at < now() - interval '90 days';
 DELETE FROM public.collection_requests WHERE finished_at < now() - interval '2 years';
 RETURN v_count + v_system_count;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.cleanup_old_orders() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_old_orders() TO service_role;
