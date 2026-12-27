ALTER TABLE public.user_roles ADD COLUMN auction_host_approved boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION public.can_host_auction(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND (role='dealer' OR (role='broker' AND auction_host_approved))); $$;
REVOKE ALL ON FUNCTION public.can_host_auction(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_host_auction(uuid) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.guard_auction_host_approval() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN
IF NEW.auction_host_approved AND NEW.role NOT IN ('dealer','broker') THEN RAISE EXCEPTION 'Only dealers and brokers may receive hosting approval' USING ERRCODE='42501'; END IF;
IF NEW.auction_host_approved AND (TG_OP='INSERT' OR NEW.auction_host_approved IS DISTINCT FROM OLD.auction_host_approved OR NEW.role IS DISTINCT FROM OLD.role) AND NOT COALESCE(public.has_role(auth.uid(),'admin'),false) THEN RAISE EXCEPTION 'An administrator must approve auction hosting' USING ERRCODE='42501'; END IF;
RETURN NEW; END $$;
CREATE TRIGGER guard_auction_host_approval BEFORE INSERT OR UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.guard_auction_host_approval();
DO $$ DECLARE definition text; BEGIN
SELECT pg_get_functiondef(p.oid) INTO definition FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='create_auction_with_vehicle';
IF position('public.has_role(actor_id, ''dealer''::public.app_role)' IN definition)=0 THEN RAISE EXCEPTION 'Unexpected auction authorization definition'; END IF;
definition := replace(definition, 'public.has_role(actor_id, ''dealer''::public.app_role)' || chr(10) || '    OR public.has_role(actor_id, ''admin''::public.app_role)', 'public.can_host_auction(actor_id)');
definition := replace(definition,'Only dealers and administrators can host auctions','Only approved dealers and brokers can host auctions'); EXECUTE definition;
END $$;
CREATE OR REPLACE FUNCTION public.sync_auction_host_access() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE affected uuid[]; BEGIN
IF TG_OP='INSERT' THEN affected:=ARRAY[NEW.user_id]; ELSIF TG_OP='DELETE' THEN affected:=ARRAY[OLD.user_id]; ELSE affected:=ARRAY[OLD.user_id,NEW.user_id]; END IF;
UPDATE public.auctions a SET host_suspended=NOT public.can_host_auction(a.creator_id) WHERE a.creator_id=ANY(affected) AND a.host_suspended=public.can_host_auction(a.creator_id); RETURN NULL; END $$;
CREATE POLICY "Approved brokers update own auctions" ON public.auctions FOR UPDATE TO authenticated USING (creator_id=auth.uid() AND public.has_role(auth.uid(),'broker') AND public.can_host_auction(auth.uid())) WITH CHECK (creator_id=auth.uid() AND public.has_role(auth.uid(),'broker') AND public.can_host_auction(auth.uid()));
CREATE POLICY "Approved brokers manage own upcoming vehicles" ON public.vehicles FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.auctions a WHERE a.id=auction_id AND a.creator_id=auth.uid() AND public.has_role(auth.uid(),'broker') AND public.can_host_auction(auth.uid()) AND a.status='upcoming' AND a.start_time>now())) WITH CHECK (EXISTS (SELECT 1 FROM public.auctions a WHERE a.id=auction_id AND a.creator_id=auth.uid() AND public.has_role(auth.uid(),'broker') AND public.can_host_auction(auth.uid()) AND a.status='upcoming' AND a.start_time>now()));
CREATE OR REPLACE FUNCTION public.guard_auction_creation() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN IF current_user IN ('authenticated','anon') AND (NEW.creator_id IS DISTINCT FROM auth.uid() OR NOT public.can_host_auction(auth.uid())) THEN RAISE EXCEPTION 'Only approved dealers and brokers can create their own auctions' USING ERRCODE='42501'; END IF; RETURN NEW; END $$;
CREATE TRIGGER guard_auction_creation BEFORE INSERT ON public.auctions FOR EACH ROW EXECUTE FUNCTION public.guard_auction_creation();