-- A hosted auction must be created with its vehicle in the same transaction so
-- it can immediately participate in bidding and realtime updates.
ALTER TABLE public.auctions
  ADD COLUMN IF NOT EXISTS starting_price NUMERIC(12,2) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.auctions'::regclass
      AND conname = 'auctions_starting_price_check'
  ) THEN
    ALTER TABLE public.auctions
      ADD CONSTRAINT auctions_starting_price_check
      CHECK (starting_price >= 0);
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.create_auction_with_vehicle(
  _title TEXT,
  _description TEXT,
  _start_time TIMESTAMPTZ,
  _end_time TIMESTAMPTZ,
  _stream_url TEXT,
  _vin TEXT,
  _make TEXT,
  _model TEXT,
  _year INTEGER,
  _condition TEXT,
  _starting_price NUMERIC
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor_id UUID := auth.uid();
  new_auction_id UUID;
  normalized_stream_url TEXT := NULLIF(btrim(_stream_url), '');
  normalized_condition TEXT := NULLIF(btrim(_condition), '');
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required';
  END IF;

  IF NOT (
    public.has_role(actor_id, 'dealer'::public.app_role)
    OR public.has_role(actor_id, 'admin'::public.app_role)
  ) THEN
    RAISE EXCEPTION 'Only dealers and administrators can host auctions';
  END IF;

  IF NULLIF(btrim(_title), '') IS NULL OR length(btrim(_title)) > 200 THEN
    RAISE EXCEPTION 'Auction title must be between 1 and 200 characters';
  END IF;

  IF _description IS NOT NULL AND length(_description) > 5000 THEN
    RAISE EXCEPTION 'Auction description must be 5000 characters or fewer';
  END IF;

  IF _start_time IS NULL OR _end_time IS NULL OR _end_time <= _start_time THEN
    RAISE EXCEPTION 'Auction end time must be after its start time';
  END IF;

  IF _end_time <= now() THEN
    RAISE EXCEPTION 'Auction end time must be in the future';
  END IF;

  IF normalized_stream_url IS NOT NULL
     AND normalized_stream_url !~* '^https://'
     AND normalized_stream_url !~* '^http://(localhost|127[.]0[.]0[.]1)(:[0-9]+)?(/|$)' THEN
    RAISE EXCEPTION 'Live stream URL must use HTTPS';
  END IF;

  IF NULLIF(btrim(_make), '') IS NULL OR length(btrim(_make)) > 100
     OR NULLIF(btrim(_model), '') IS NULL OR length(btrim(_model)) > 100 THEN
    RAISE EXCEPTION 'Vehicle make and model are required';
  END IF;

  IF _year < 1886 OR _year > extract(year FROM now())::INTEGER + 1 THEN
    RAISE EXCEPTION 'Enter a valid vehicle year';
  END IF;

  IF _vin IS NOT NULL AND length(btrim(_vin)) > 32 THEN
    RAISE EXCEPTION 'VIN must be 32 characters or fewer';
  END IF;

  IF normalized_condition IS NOT NULL
     AND normalized_condition NOT IN ('Like New', 'Excellent', 'Good', 'Fair', 'Poor') THEN
    RAISE EXCEPTION 'Enter a valid vehicle condition';
  END IF;

  IF _starting_price IS NULL OR _starting_price < 0 OR _starting_price > 9999999999.99 THEN
    RAISE EXCEPTION 'Enter a valid starting price';
  END IF;

  INSERT INTO public.auctions (
    creator_id,
    title,
    description,
    start_time,
    end_time,
    status,
    stream_url,
    starting_price
  )
  VALUES (
    actor_id,
    btrim(_title),
    NULLIF(btrim(_description), ''),
    _start_time,
    _end_time,
    CASE WHEN _start_time <= now() THEN 'live' ELSE 'upcoming' END,
    normalized_stream_url,
    _starting_price
  )
  RETURNING id INTO new_auction_id;

  INSERT INTO public.vehicles (
    auction_id,
    vin,
    make,
    model,
    year,
    condition
  )
  VALUES (
    new_auction_id,
    NULLIF(upper(btrim(_vin)), ''),
    btrim(_make),
    btrim(_model),
    _year,
    normalized_condition
  );

  RETURN new_auction_id;
END;
$$;

-- Creation must go through the validated transaction above. The previous
-- table policy allowed callers to insert an auction without its vehicle.
DROP POLICY IF EXISTS "Authenticated users can create auctions"
  ON public.auctions;
DROP POLICY IF EXISTS "Dealers and admins can create auctions"
  ON public.auctions;
REVOKE INSERT ON TABLE public.auctions FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.create_auction_with_vehicle(
  TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, NUMERIC
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_auction_with_vehicle(
  TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, NUMERIC
) TO authenticated;

-- Publish sanitized bid totals instead of raw bid rows so logged-out viewers
-- receive trustworthy realtime prices without exposing bidder identifiers.
CREATE TABLE IF NOT EXISTS public.auction_bid_totals (
  vehicle_id UUID PRIMARY KEY REFERENCES public.vehicles(id) ON DELETE CASCADE,
  bid_count BIGINT NOT NULL DEFAULT 0 CHECK (bid_count >= 0),
  current_bid NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (current_bid >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.auction_bid_totals ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.auction_bid_totals TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.auction_bid_totals FROM anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'auction_bid_totals'
      AND policyname = 'Anyone can view auction bid totals'
  ) THEN
    CREATE POLICY "Anyone can view auction bid totals"
      ON public.auction_bid_totals
      FOR SELECT
      USING (true);
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.refresh_auction_bid_total(
  target_vehicle_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- A vehicle deletion cascades to bids and totals. Do not recreate a totals
  -- row while that cascade is in progress.
  IF NOT EXISTS (
    SELECT 1
    FROM public.vehicles AS vehicle
    WHERE vehicle.id = target_vehicle_id
  ) THEN
    DELETE FROM public.auction_bid_totals
    WHERE vehicle_id = target_vehicle_id;
    RETURN;
  END IF;

  INSERT INTO public.auction_bid_totals AS totals (
    vehicle_id,
    bid_count,
    current_bid,
    updated_at
  )
  SELECT
    target_vehicle_id,
    count(bid.id)::BIGINT,
    COALESCE(max(bid.amount), 0),
    now()
  FROM public.bids AS bid
  WHERE bid.vehicle_id = target_vehicle_id
  ON CONFLICT (vehicle_id) DO UPDATE
  SET
    bid_count = EXCLUDED.bid_count,
    current_bid = EXCLUDED.current_bid,
    updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_auction_bid_total(UUID)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.update_auction_bid_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Normal bid placement is serialized by place_bid_atomic. Incrementing
    -- here also remains correct for concurrent privileged inserts.
    INSERT INTO public.auction_bid_totals AS totals (
      vehicle_id,
      bid_count,
      current_bid,
      updated_at
    )
    VALUES (NEW.vehicle_id, 1, NEW.amount, now())
    ON CONFLICT (vehicle_id) DO UPDATE
    SET
      bid_count = totals.bid_count + 1,
      current_bid = greatest(totals.current_bid, EXCLUDED.current_bid),
      updated_at = now();

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.vehicle_id IS DISTINCT FROM NEW.vehicle_id THEN
      PERFORM public.refresh_auction_bid_total(OLD.vehicle_id);
    END IF;
    PERFORM public.refresh_auction_bid_total(NEW.vehicle_id);
    RETURN NEW;
  END IF;

  PERFORM public.refresh_auction_bid_total(OLD.vehicle_id);
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.update_auction_bid_totals()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS update_auction_bid_totals_after_insert ON public.bids;
DROP TRIGGER IF EXISTS sync_auction_bid_totals_after_change ON public.bids;
CREATE TRIGGER sync_auction_bid_totals_after_change
  AFTER INSERT OR UPDATE OR DELETE ON public.bids
  FOR EACH ROW
  EXECUTE FUNCTION public.update_auction_bid_totals();

INSERT INTO public.auction_bid_totals (vehicle_id, bid_count, current_bid)
SELECT b.vehicle_id, count(*)::BIGINT, max(b.amount)
FROM public.bids AS b
GROUP BY b.vehicle_id
ON CONFLICT (vehicle_id) DO UPDATE
SET
  bid_count = EXCLUDED.bid_count,
  current_bid = EXCLUDED.current_bid,
  updated_at = now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'auction_bid_totals'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.auction_bid_totals;
  END IF;
END
$$;

ALTER TABLE public.auction_bid_totals REPLICA IDENTITY FULL;

-- Clients now consume aggregate price/count changes. Stop broadcasting raw
-- bidder identifiers and limit direct bid reads to the bidder, auction host,
-- or an administrator.
DROP POLICY IF EXISTS "Anyone can view bids" ON public.bids;
DROP POLICY IF EXISTS "Authenticated users can view bids" ON public.bids;
DROP POLICY IF EXISTS "Participants can view relevant bids" ON public.bids;
CREATE POLICY "Participants can view relevant bids"
  ON public.bids
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
    OR EXISTS (
      SELECT 1
      FROM public.vehicles AS vehicle
      JOIN public.auctions AS auction
        ON auction.id = vehicle.auction_id
      WHERE vehicle.id = bids.vehicle_id
        AND auction.creator_id = auth.uid()
    )
  );

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'bids'
  ) THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.bids;
  END IF;
END
$$;
