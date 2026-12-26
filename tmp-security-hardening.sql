-- Security hardening. Forward-only: no rows are removed and no columns or tables are dropped.

-- 1. Email queue functions (every overload): trusted backend only, fixed search_path.
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.proname IN ('enqueue_email','read_email_batch','delete_email','move_to_dlq',
                        'email_queue_dispatch','email_queue_wake')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
    EXECUTE format('ALTER FUNCTION %s SET search_path = %L', f, '');
  END LOOP;
END $$;

-- 2. Role lookup: signed-out callers cannot run it; signed-in callers can only ask about themselves.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT ((SELECT auth.uid()) IS NULL OR _user_id = (SELECT auth.uid()))
    AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = _user_id AND r.role = _role)
$$;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

-- 3. Sign-up never grants dealer access. An administrator approves it in User Management.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  requested text := NEW.raw_user_meta_data->>'role';
  display_name text := COALESCE(NEW.raw_user_meta_data->>'name', NEW.email);
  granted public.app_role;
BEGIN
  granted := CASE
    WHEN NEW.email = 'a1cust0msenterprises@gmail.com' THEN 'admin'::public.app_role
    WHEN requested IN ('customer', 'broker') THEN requested::public.app_role
    ELSE 'customer'::public.app_role
  END;

  INSERT INTO public.profiles (user_id, name) VALUES (NEW.id, display_name);
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, granted);

  IF requested = 'dealer' AND granted <> 'admin' THEN
    BEGIN
      INSERT INTO public.notifications (user_id, type, content)
      SELECT r.user_id, 'security',
             'Dealer access requested by ' || left(display_name, 120) ||
             '. To approve, change their role to Dealer in User Management.'
      FROM public.user_roles r WHERE r.role = 'admin';
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'dealer request notification failed';
    END;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 4. Revoked dealer access takes effect on existing auctions.
ALTER TABLE public.auctions ADD COLUMN IF NOT EXISTS host_suspended boolean NOT NULL DEFAULT false;

UPDATE public.auctions a SET host_suspended = true
WHERE NOT EXISTS (SELECT 1 FROM public.user_roles r
                  WHERE r.user_id = a.creator_id AND r.role IN ('dealer','admin'));

CREATE OR REPLACE FUNCTION public.sync_auction_host_access()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE affected uuid[];
BEGIN
  IF TG_OP = 'INSERT' THEN affected := ARRAY[NEW.user_id];
  ELSIF TG_OP = 'DELETE' THEN affected := ARRAY[OLD.user_id];
  ELSE affected := ARRAY[OLD.user_id, NEW.user_id];
  END IF;

  UPDATE public.auctions a
  SET host_suspended = NOT EXISTS (SELECT 1 FROM public.user_roles r
                                   WHERE r.user_id = a.creator_id AND r.role IN ('dealer','admin'))
  WHERE a.creator_id = ANY (affected)
    AND a.host_suspended = EXISTS (SELECT 1 FROM public.user_roles r
                                   WHERE r.user_id = a.creator_id AND r.role IN ('dealer','admin'));
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.sync_auction_host_access() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER sync_auction_host_access_trigger
AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.sync_auction_host_access();

-- 5. Auction sale terms: only an administrator or trusted backend may change them.
CREATE OR REPLACE FUNCTION public.protect_auction_terms()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon','authenticated')
     OR public.has_role((SELECT auth.uid()), 'admin') THEN
    RETURN NEW;
  END IF;
  IF (NEW.creator_id, NEW.starting_price, NEW.start_time, NEW.end_time, NEW.status, NEW.host_suspended)
     IS DISTINCT FROM
     (OLD.creator_id, OLD.starting_price, OLD.start_time, OLD.end_time, OLD.status, OLD.host_suspended) THEN
    RAISE EXCEPTION 'Auction sale terms can only be changed by an administrator' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_auction_terms() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER protect_auction_terms_trigger
BEFORE UPDATE ON public.auctions
FOR EACH ROW EXECUTE FUNCTION public.protect_auction_terms();

ALTER POLICY "Creators can update their auctions" ON public.auctions
  USING (creator_id = (SELECT auth.uid())
         AND ((SELECT public.has_role((SELECT auth.uid()), 'dealer'))
              OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))))
  WITH CHECK (creator_id = (SELECT auth.uid())
         AND ((SELECT public.has_role((SELECT auth.uid()), 'dealer'))
              OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))));

-- Vehicles are part of the sale: an approved dealer may only edit them before the auction starts.
ALTER POLICY "Auction creators can manage vehicles" ON public.vehicles
  USING (EXISTS (SELECT 1 FROM public.auctions a
    WHERE a.id = vehicles.auction_id AND a.creator_id = (SELECT auth.uid())
      AND ((SELECT public.has_role((SELECT auth.uid()), 'admin'))
           OR ((SELECT public.has_role((SELECT auth.uid()), 'dealer'))
               AND a.status = 'upcoming' AND a.start_time > now()))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.auctions a
    WHERE a.id = vehicles.auction_id AND a.creator_id = (SELECT auth.uid())
      AND ((SELECT public.has_role((SELECT auth.uid()), 'admin'))
           OR ((SELECT public.has_role((SELECT auth.uid()), 'dealer'))
               AND a.status = 'upcoming' AND a.start_time > now()))));

-- Bidder details on an auction: the creator needs current dealer access.
ALTER POLICY "Participants can view relevant bids" ON public.bids
  USING (user_id = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
    OR ((SELECT public.has_role((SELECT auth.uid()), 'dealer'))
        AND EXISTS (SELECT 1 FROM public.vehicles v JOIN public.auctions a ON a.id = v.auction_id
                    WHERE v.id = bids.vehicle_id AND a.creator_id = (SELECT auth.uid()))));

-- Bids are refused on open auctions whose host has lost access.
CREATE OR REPLACE FUNCTION public.place_bid_atomic(p_user_id uuid, p_vehicle_id uuid, p_amount numeric)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_auction_id UUID;
  v_creator_id UUID;
  v_auction_status TEXT;
  v_start_time TIMESTAMPTZ;
  v_end_time TIMESTAMPTZ;
  v_starting_price NUMERIC(12,2);
  v_current_price NUMERIC(12,2);
  v_bid_id UUID;
  v_checked_at TIMESTAMPTZ;
BEGIN
  IF p_user_id IS NULL OR p_vehicle_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'A valid bidder and vehicle are required';
  END IF;

  IF p_amount IS NULL
     OR p_amount::TEXT IN ('NaN', 'Infinity', '-Infinity')
     OR p_amount <= 0
     OR p_amount > 9999999999.99
     OR p_amount <> round(p_amount, 2) THEN
    RAISE EXCEPTION USING ERRCODE = 'PT422',
      MESSAGE = 'Bid amount must be positive and have at most two decimal places';
  END IF;

  -- This row lock serializes competing bids for the same vehicle. Locking the
  -- auction as well makes its status/timestamps stable through the insert.
  SELECT v.auction_id, a.creator_id, a.status, a.start_time, a.end_time, a.starting_price
  INTO v_auction_id, v_creator_id, v_auction_status, v_start_time, v_end_time, v_starting_price
  FROM public.vehicles AS v
  JOIN public.auctions AS a ON a.id = v.auction_id
  WHERE v.id = p_vehicle_id
  FOR UPDATE OF v, a;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'PT404', MESSAGE = 'Vehicle was not found';
  END IF;

  -- Use wall-clock time after any lock wait so a bid queued before the close
  -- cannot slip through after the auction has ended.
  v_checked_at := clock_timestamp();
  IF v_auction_status = 'ended'
     OR v_start_time > v_checked_at
     OR v_end_time <= v_checked_at
     OR NOT EXISTS (SELECT 1 FROM public.user_roles AS r
                    WHERE r.user_id = v_creator_id AND r.role IN ('dealer','admin')) THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Auction is not currently live';
  END IF;

  -- Scheduled auctions become live when their locked bid transaction observes
  -- that the start time has arrived. An explicitly ended auction stays closed.
  IF v_auction_status = 'upcoming' THEN
    UPDATE public.auctions SET status = 'live' WHERE id = v_auction_id;
  END IF;

  SELECT GREATEST(v_starting_price, COALESCE(MAX(b.amount), v_starting_price))
  INTO v_current_price
  FROM public.bids AS b
  WHERE b.vehicle_id = p_vehicle_id;

  IF p_amount <= v_current_price THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409',
      MESSAGE = format('Bid must be greater than the current price of %s', v_current_price);
  END IF;

  IF v_end_time <= clock_timestamp() THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Auction is not currently live';
  END IF;

  INSERT INTO public.bids (user_id, vehicle_id, amount)
  VALUES (p_user_id, p_vehicle_id, p_amount)
  RETURNING id INTO v_bid_id;

  RETURN v_bid_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.place_bid_atomic(uuid, uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_bid_atomic(uuid, uuid, numeric) TO service_role;

-- 6. Subscription status and premium placement: verified billing or an administrator only.
CREATE OR REPLACE FUNCTION public.protect_business_subscription()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon','authenticated')
     OR public.has_role((SELECT auth.uid()), 'admin') THEN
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
END;
$$;
REVOKE ALL ON FUNCTION public.protect_business_subscription() FROM PUBLIC, anon, authenticated;
-- The name sorts before sync_business_visibility_trigger, so it runs first.
CREATE OR REPLACE TRIGGER protect_business_subscription_trigger
BEFORE INSERT OR UPDATE ON public.businesses
FOR EACH ROW EXECUTE FUNCTION public.protect_business_subscription();

-- 7. An administrator cannot lift or remove their own bidding ban.
ALTER POLICY "Admins can manage blacklist" ON public.blacklisted_bidders
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')) AND user_id <> (SELECT auth.uid()))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')) AND user_id <> (SELECT auth.uid()));

-- 8. Reviews and replies stay attached to the business and review they were written for.
CREATE OR REPLACE FUNCTION public.protect_review_binding()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon','authenticated')
     OR public.has_role((SELECT auth.uid()), 'admin') THEN
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'reviews' THEN
    IF (NEW.business_id, NEW.user_id) IS DISTINCT FROM (OLD.business_id, OLD.user_id) THEN
      RAISE EXCEPTION 'A review cannot be moved' USING ERRCODE = '42501';
    END IF;
  ELSIF (NEW.review_id, NEW.responder_id) IS DISTINCT FROM (OLD.review_id, OLD.responder_id) THEN
    RAISE EXCEPTION 'A reply cannot be moved' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_review_binding() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER protect_review_binding_trigger
BEFORE UPDATE ON public.reviews
FOR EACH ROW EXECUTE FUNCTION public.protect_review_binding();
CREATE OR REPLACE TRIGGER protect_review_response_binding_trigger
BEFORE UPDATE ON public.review_responses
FOR EACH ROW EXECUTE FUNCTION public.protect_review_binding();

ALTER POLICY "Responders can update their responses" ON public.review_responses
  USING (responder_id = (SELECT auth.uid()))
  WITH CHECK (responder_id = (SELECT auth.uid()) AND EXISTS (
    SELECT 1 FROM public.reviews r JOIN public.businesses b ON b.id = r.business_id
    WHERE r.id = review_responses.review_id AND b.owner_id = (SELECT auth.uid())));

-- 9. Public discovery shows only what is meant to be public.
ALTER POLICY "Anyone can view businesses" ON public.businesses
  USING (visible_on_map);
ALTER POLICY "Anyone can view auctions" ON public.auctions
  USING (NOT host_suspended OR status = 'ended' OR end_time <= now() OR creator_id = (SELECT auth.uid()));
ALTER POLICY "Anyone can view vehicles" ON public.vehicles
  USING (EXISTS (SELECT 1 FROM public.auctions a WHERE a.id = vehicles.auction_id));
ALTER POLICY "Anyone can view reviews" ON public.reviews
  USING (user_id = (SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = reviews.business_id));
ALTER POLICY "Anyone can view review responses" ON public.review_responses
  USING (responder_id = (SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM public.reviews r WHERE r.id = review_responses.review_id));

-- Channel messages: active accounts (those that still have a role) in the app's channels.
ALTER POLICY "Authenticated users can view messages" ON public.messages
  USING (channel IN ('general','auctions','deals','help','off-topic')
    AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = (SELECT auth.uid())));
ALTER POLICY "Authenticated users can create messages" ON public.messages
  WITH CHECK (user_id = (SELECT auth.uid())
    AND channel IN ('general','auctions','deals','help','off-topic')
    AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = (SELECT auth.uid())));

-- 10. Bank connection tokens are readable by the backend only.
REVOKE ALL ON public.plaid_connections FROM anon, authenticated;
GRANT SELECT (id, user_id, item_id, available_balance, last_balance_check, created_at, updated_at)
  ON public.plaid_connections TO authenticated;
ALTER POLICY "Admins can view all connections" ON public.plaid_connections
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
ALTER POLICY "Admins can view all connections" ON public.plaid_connections
  RENAME TO "Owners and admins can view connection status";
REVOKE ALL ON public.plaid_connections_safe FROM anon, authenticated;
GRANT SELECT ON public.plaid_connections_safe TO authenticated;

-- 11. Least privilege on the remaining tables.
REVOKE ALL ON public.email_send_log, public.email_send_state, public.email_unsubscribe_tokens,
  public.suppressed_emails, public.media_host_leases, public.media_request_limits,
  public.livekit_webhook_receipts FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM authenticated;

-- 12. Avatars still load by direct link; listing is limited to your own folder.
ALTER POLICY "Avatar images are publicly accessible" ON storage.objects
  TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
ALTER POLICY "Avatar images are publicly accessible" ON storage.objects
  RENAME TO "Users can list their own avatar";

-- 13. The older camera signaling topics stay as they are, but close for auctions whose host lost access.
ALTER POLICY "Auction viewers receive host stream signals" ON realtime.messages
  USING (
    realtime.messages.extension = 'broadcast'
    AND split_part((SELECT realtime.topic()), ':', 1) = 'auction'
    AND split_part((SELECT realtime.topic()), ':', 3) = 'host'
    AND EXISTS (
      SELECT 1
      FROM public.auctions AS auction
      WHERE NOT auction.host_suspended AND auction.id::TEXT =
        split_part((SELECT realtime.topic()), ':', 2)
    )
  );
ALTER POLICY "Auction hosts send host stream signals" ON realtime.messages
  WITH CHECK (
    realtime.messages.extension = 'broadcast'
    AND split_part((SELECT realtime.topic()), ':', 1) = 'auction'
    AND split_part((SELECT realtime.topic()), ':', 3) = 'host'
    AND EXISTS (
      SELECT 1
      FROM public.auctions AS auction
      WHERE NOT auction.host_suspended AND auction.id::TEXT =
          split_part((SELECT realtime.topic()), ':', 2)
        AND auction.creator_id = auth.uid()
    )
  );
ALTER POLICY "Auction hosts receive viewer stream requests" ON realtime.messages
  USING (
    realtime.messages.extension = 'broadcast'
    AND split_part((SELECT realtime.topic()), ':', 1) = 'auction'
    AND split_part((SELECT realtime.topic()), ':', 3) = 'requests'
    AND EXISTS (
      SELECT 1
      FROM public.auctions AS auction
      WHERE NOT auction.host_suspended AND auction.id::TEXT =
          split_part((SELECT realtime.topic()), ':', 2)
        AND auction.creator_id = auth.uid()
    )
  );
ALTER POLICY "Auction viewers send stream requests" ON realtime.messages
  WITH CHECK (
    realtime.messages.extension = 'broadcast'
    AND split_part((SELECT realtime.topic()), ':', 1) = 'auction'
    AND split_part((SELECT realtime.topic()), ':', 3) = 'requests'
    AND EXISTS (
      SELECT 1
      FROM public.auctions AS auction
      WHERE NOT auction.host_suspended AND auction.id::TEXT =
        split_part((SELECT realtime.topic()), ':', 2)
    )
  );
ALTER POLICY "Auction stream peers receive private signals" ON realtime.messages
  USING (
    realtime.messages.extension = 'broadcast'
    AND split_part((SELECT realtime.topic()), ':', 1) = 'auction'
    AND split_part((SELECT realtime.topic()), ':', 3) = 'peer'
    AND split_part((SELECT realtime.topic()), ':', 5) <> ''
    AND EXISTS (
      SELECT 1
      FROM public.auctions AS auction
      WHERE NOT auction.host_suspended AND auction.id::TEXT =
          split_part((SELECT realtime.topic()), ':', 2)
        AND (
          auction.creator_id = auth.uid()
          OR auth.uid()::TEXT =
            split_part((SELECT realtime.topic()), ':', 4)
        )
    )
  );
ALTER POLICY "Auction stream peers send private signals" ON realtime.messages
  WITH CHECK (
    realtime.messages.extension = 'broadcast'
    AND split_part((SELECT realtime.topic()), ':', 1) = 'auction'
    AND split_part((SELECT realtime.topic()), ':', 3) = 'peer'
    AND split_part((SELECT realtime.topic()), ':', 5) <> ''
    AND EXISTS (
      SELECT 1
      FROM public.auctions AS auction
      WHERE NOT auction.host_suspended AND auction.id::TEXT =
          split_part((SELECT realtime.topic()), ':', 2)
        AND (
          auction.creator_id = auth.uid()
          OR auth.uid()::TEXT =
            split_part((SELECT realtime.topic()), ':', 4)
        )
    )
  );
