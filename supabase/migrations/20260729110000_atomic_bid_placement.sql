-- Keep bid validation at the database boundary. Authenticated clients can read
-- bids for realtime updates, but only the service-role Edge Function can call
-- this serialized placement function.
ALTER TABLE public.auctions
  ADD COLUMN IF NOT EXISTS starting_price NUMERIC(12,2) NOT NULL DEFAULT 0;

DROP POLICY IF EXISTS "Authenticated users can place bids" ON public.bids;
REVOKE INSERT ON TABLE public.bids FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS bids_vehicle_amount_idx
  ON public.bids (vehicle_id, amount DESC);

CREATE OR REPLACE FUNCTION public.place_bid_atomic(
  p_user_id UUID,
  p_vehicle_id UUID,
  p_amount NUMERIC
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_auction_id UUID;
  v_auction_status TEXT;
  v_start_time TIMESTAMPTZ;
  v_end_time TIMESTAMPTZ;
  v_starting_price NUMERIC(12,2);
  v_current_price NUMERIC(12,2);
  v_bid_id UUID;
  v_checked_at TIMESTAMPTZ;
BEGIN
  IF p_user_id IS NULL OR p_vehicle_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'PT422',
      MESSAGE = 'A valid bidder and vehicle are required';
  END IF;

  IF p_amount IS NULL
     OR p_amount::TEXT IN ('NaN', 'Infinity', '-Infinity')
     OR p_amount <= 0
     OR p_amount > 9999999999.99
     OR p_amount <> round(p_amount, 2) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'PT422',
      MESSAGE = 'Bid amount must be positive and have at most two decimal places';
  END IF;

  -- This row lock serializes competing bids for the same vehicle. Locking the
  -- auction as well makes its status/timestamps stable through the insert.
  SELECT
    v.auction_id,
    a.status,
    a.start_time,
    a.end_time,
    a.starting_price
  INTO
    v_auction_id,
    v_auction_status,
    v_start_time,
    v_end_time,
    v_starting_price
  FROM public.vehicles AS v
  JOIN public.auctions AS a ON a.id = v.auction_id
  WHERE v.id = p_vehicle_id
  FOR UPDATE OF v, a;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'PT404',
      MESSAGE = 'Vehicle was not found';
  END IF;

  -- Use wall-clock time after any lock wait so a bid queued before the close
  -- cannot slip through after the auction has ended.
  v_checked_at := clock_timestamp();
  IF v_auction_status = 'ended'
     OR v_start_time > v_checked_at
     OR v_end_time <= v_checked_at THEN
    RAISE EXCEPTION USING
      ERRCODE = 'PT409',
      MESSAGE = 'Auction is not currently live';
  END IF;

  -- Scheduled auctions become live when their locked bid transaction observes
  -- that the start time has arrived. An explicitly ended auction stays closed.
  IF v_auction_status = 'upcoming' THEN
    UPDATE public.auctions
    SET status = 'live'
    WHERE id = v_auction_id;
  END IF;

  SELECT GREATEST(
    v_starting_price,
    COALESCE(MAX(b.amount), v_starting_price)
  )
  INTO v_current_price
  FROM public.bids AS b
  WHERE b.vehicle_id = p_vehicle_id;

  IF p_amount <= v_current_price THEN
    RAISE EXCEPTION USING
      ERRCODE = 'PT409',
      MESSAGE = format(
        'Bid must be greater than the current price of %s',
        v_current_price
      );
  END IF;

  IF v_end_time <= clock_timestamp() THEN
    RAISE EXCEPTION USING
      ERRCODE = 'PT409',
      MESSAGE = 'Auction is not currently live';
  END IF;

  INSERT INTO public.bids (user_id, vehicle_id, amount)
  VALUES (p_user_id, p_vehicle_id, p_amount)
  RETURNING id INTO v_bid_id;

  RETURN v_bid_id;
END;
$$;

REVOKE ALL ON FUNCTION public.place_bid_atomic(UUID, UUID, NUMERIC)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_bid_atomic(UUID, UUID, NUMERIC)
  TO service_role;
