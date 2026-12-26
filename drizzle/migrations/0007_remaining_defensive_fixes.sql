-- Remaining defensive fixes. Non-destructive: no table, column or row is removed.
-- Every change stays compatible with the frontend that is currently published.

-- 1. Message, reply and review timestamps come from the database, for every app user.
CREATE FUNCTION public.set_server_timestamps() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user IN ('anon','authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.created_at := now();
      NEW.updated_at := now();
    ELSE
      NEW.created_at := OLD.created_at;
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.set_server_timestamps() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER set_message_timestamps BEFORE INSERT OR UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.set_server_timestamps();
CREATE TRIGGER set_review_response_timestamps BEFORE INSERT OR UPDATE ON public.review_responses
  FOR EACH ROW EXECUTE FUNCTION public.set_server_timestamps();
CREATE TRIGGER set_review_timestamps BEFORE INSERT OR UPDATE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.set_server_timestamps();

-- 2. Bidding-ban history: the database stamps a reinstatement once; records are never rewritten or removed.
CREATE FUNCTION public.protect_blacklist_history() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user NOT IN ('anon','authenticated') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.blacklisted_at := now();
    NEW.reinstated_at := NULL;
    NEW.reinstated_by := NULL;
    RETURN NEW;
  END IF;
  IF OLD.reinstated_at IS NOT NULL THEN
    RAISE EXCEPTION 'This ban has already been lifted. Its record cannot be changed.' USING ERRCODE = '42501';
  END IF;
  IF (NEW.id, NEW.user_id, NEW.reason, NEW.blacklisted_at)
     IS DISTINCT FROM (OLD.id, OLD.user_id, OLD.reason, OLD.blacklisted_at) THEN
    RAISE EXCEPTION 'A ban record cannot be rewritten' USING ERRCODE = '42501';
  END IF;
  IF NEW.reinstated_at IS NOT NULL THEN
    NEW.reinstated_at := now();
    NEW.reinstated_by := (SELECT auth.uid());
  ELSE
    NEW.reinstated_by := NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.protect_blacklist_history() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER protect_blacklist_history_trigger BEFORE INSERT OR UPDATE ON public.blacklisted_bidders
  FOR EACH ROW EXECUTE FUNCTION public.protect_blacklist_history();
REVOKE DELETE ON public.blacklisted_bidders FROM anon, authenticated;

-- 3. Administrators cannot give premium placement to a business they own.
CREATE OR REPLACE FUNCTION public.protect_business_subscription() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  actor uuid := (SELECT auth.uid());
  activating boolean;
BEGIN
  IF current_user NOT IN ('anon','authenticated') THEN
    RETURN NEW;
  END IF;
  IF public.has_role(actor, 'admin') THEN
    IF TG_OP = 'INSERT' THEN
      activating := NEW.subscription_active IS TRUE;
    ELSE
      -- Newly switched on, or an already-premium business being taken over.
      activating := NEW.subscription_active IS TRUE
        AND (OLD.subscription_active IS NOT TRUE OR OLD.owner_id IS DISTINCT FROM NEW.owner_id);
    END IF;
    IF activating AND NEW.owner_id = actor THEN
      RAISE EXCEPTION 'You cannot give premium placement to a business you own. Verified billing or another administrator has to do it.' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.subscription_active IS TRUE THEN
      RAISE EXCEPTION 'Subscription status is set by verified billing or an administrator' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.subscription_active IS DISTINCT FROM OLD.subscription_active
        OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'Subscription status is set by verified billing or an administrator' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

-- 4. Business names are plain text. The published map renders a name as HTML, so this
--    closes that path before the text-only map label is published.
ALTER TABLE public.businesses ADD CONSTRAINT businesses_name_plain_text CHECK (name !~ '[<>]');

-- 5. Private profile fields. Location is read by no screen. Phone stays readable for now
--    because the published frontend reads the owner's phone directly from this table;
--    my_profile() is the owner-only read path that replaces it.
REVOKE SELECT ON public.profiles FROM anon, authenticated;
GRANT SELECT (id, user_id, name, business_name, phone, avatar_url, created_at, updated_at, search_radius_miles)
  ON public.profiles TO authenticated;
GRANT SELECT (user_id, name, business_name, avatar_url) ON public.profiles TO anon;

CREATE FUNCTION public.my_profile()
RETURNS TABLE (name text, business_name text, avatar_url text, phone text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.name, p.business_name, p.avatar_url, p.phone
  FROM public.profiles p WHERE p.user_id = (SELECT auth.uid())
$$;
REVOKE ALL ON FUNCTION public.my_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_profile() TO authenticated;

-- 6. Hidden auctions: former hosts no longer keep a private read path.
DROP POLICY "Anyone can view auctions" ON public.auctions;
CREATE POLICY "Anyone can view auctions" ON public.auctions FOR SELECT TO anon, authenticated
  USING (NOT host_suspended OR status = 'ended' OR end_time <= now());

-- Broadcast status and bid totals follow the auction's own visibility.
DROP POLICY "Read verified broadcast status" ON public.auction_broadcasts;
CREATE POLICY "Read verified broadcast status" ON public.auction_broadcasts FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.auctions a WHERE a.id = auction_broadcasts.auction_id));

DROP POLICY "Anyone can view auction bid totals" ON public.auction_bid_totals;
CREATE POLICY "Anyone can view auction bid totals" ON public.auction_bid_totals FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.vehicles v JOIN public.auctions a ON a.id = v.auction_id
                 WHERE v.id = auction_bid_totals.vehicle_id));

-- 7. Bidder identities: own bids, administrators, and for a dealer only the winning
--    bid of their own auction once it has ended.
DROP POLICY "Participants can view relevant bids" ON public.bids;
CREATE POLICY "Participants can view relevant bids" ON public.bids FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
    OR (
      (SELECT public.has_role((SELECT auth.uid()), 'dealer'))
      AND EXISTS (
        SELECT 1 FROM public.vehicles v
        JOIN public.auctions a ON a.id = v.auction_id
        JOIN public.auction_bid_totals t ON t.vehicle_id = v.id
        WHERE v.id = bids.vehicle_id
          AND a.creator_id = (SELECT auth.uid())
          AND a.status NOT IN ('cancelled','canceled')
          AND (a.status = 'ended' OR a.end_time <= now())
          AND bids.amount = t.current_bid
      )
    )
  );
