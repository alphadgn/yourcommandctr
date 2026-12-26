-- Browser-camera auctions use WebRTC for media and private Supabase Realtime
-- Broadcast channels for signaling. External HTTPS streams remain supported.
ALTER TABLE public.auctions
  ADD COLUMN IF NOT EXISTS stream_mode TEXT;

-- Existing URL-backed auctions remain external. Existing auctions without a
-- URL become camera-capable so their creators can go live immediately.
UPDATE public.auctions
SET
  stream_url = NULLIF(btrim(stream_url), ''),
  stream_mode = CASE
    WHEN NULLIF(btrim(stream_url), '') IS NOT NULL THEN 'external'
    ELSE 'webrtc'
  END
WHERE stream_mode IS NULL
   OR stream_mode NOT IN ('none', 'webrtc', 'external');

ALTER TABLE public.auctions
  ALTER COLUMN stream_mode SET DEFAULT 'webrtc',
  ALTER COLUMN stream_mode SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.auctions'::regclass
      AND conname = 'auctions_stream_mode_check'
  ) THEN
    ALTER TABLE public.auctions
      ADD CONSTRAINT auctions_stream_mode_check
      CHECK (stream_mode IN ('none', 'webrtc', 'external'));
  END IF;
END
$$;

-- Replace the previous RPC with a mode-aware signature. Auction and vehicle
-- creation still happen in one validated transaction.
DROP FUNCTION IF EXISTS public.create_auction_with_vehicle(
  TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, NUMERIC
);

CREATE OR REPLACE FUNCTION public.create_auction_with_vehicle(
  _title TEXT,
  _description TEXT,
  _start_time TIMESTAMPTZ,
  _end_time TIMESTAMPTZ,
  _stream_mode TEXT,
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
  normalized_stream_mode TEXT := lower(COALESCE(NULLIF(btrim(_stream_mode), ''), ''));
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

  IF normalized_stream_mode NOT IN ('none', 'webrtc', 'external') THEN
    RAISE EXCEPTION 'Choose a valid streaming option';
  END IF;

  IF normalized_stream_mode = 'external' THEN
    IF normalized_stream_url IS NULL
       OR (
         normalized_stream_url !~* '^https://'
         AND normalized_stream_url !~* '^http://(localhost|127[.]0[.]0[.]1)(:[0-9]+)?(/|$)'
       ) THEN
      RAISE EXCEPTION 'External live stream URL must use HTTPS';
    END IF;
  ELSE
    normalized_stream_url := NULL;
  END IF;

  IF NULLIF(btrim(_make), '') IS NULL OR length(btrim(_make)) > 100
     OR NULLIF(btrim(_model), '') IS NULL OR length(btrim(_model)) > 100 THEN
    RAISE EXCEPTION 'Vehicle make and model are required';
  END IF;

  IF _year IS NULL
     OR _year < 1886
     OR _year > extract(year FROM now())::INTEGER + 1 THEN
    RAISE EXCEPTION 'Enter a valid vehicle year';
  END IF;

  IF _vin IS NOT NULL AND length(btrim(_vin)) > 32 THEN
    RAISE EXCEPTION 'VIN must be 32 characters or fewer';
  END IF;

  IF normalized_condition IS NOT NULL
     AND normalized_condition NOT IN ('Like New', 'Excellent', 'Good', 'Fair', 'Poor') THEN
    RAISE EXCEPTION 'Enter a valid vehicle condition';
  END IF;

  IF _starting_price IS NULL
     OR _starting_price < 0
     OR _starting_price > 9999999999.99 THEN
    RAISE EXCEPTION 'Enter a valid starting price';
  END IF;

  INSERT INTO public.auctions (
    creator_id,
    title,
    description,
    start_time,
    end_time,
    status,
    stream_mode,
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
    normalized_stream_mode,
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

REVOKE ALL ON FUNCTION public.create_auction_with_vehicle(
  TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, NUMERIC
) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.create_auction_with_vehicle(
  TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, NUMERIC
) TO authenticated;

-- Signaling is split across three private topic types:
--   auction:<auction-id>:host
--   auction:<auction-id>:requests
--   auction:<auction-id>:peer:<viewer-user-id>:<tab-session-id>
-- This prevents viewers from sending host announcements or reading another
-- viewer's SDP/ICE candidates.
DROP POLICY IF EXISTS "Auction viewers receive host stream signals"
  ON realtime.messages;
CREATE POLICY "Auction viewers receive host stream signals"
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    realtime.messages.extension = 'broadcast'
    AND split_part((SELECT realtime.topic()), ':', 1) = 'auction'
    AND split_part((SELECT realtime.topic()), ':', 3) = 'host'
    AND EXISTS (
      SELECT 1
      FROM public.auctions AS auction
      WHERE auction.id::TEXT =
        split_part((SELECT realtime.topic()), ':', 2)
    )
  );

DROP POLICY IF EXISTS "Auction hosts send host stream signals"
  ON realtime.messages;
CREATE POLICY "Auction hosts send host stream signals"
  ON realtime.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    realtime.messages.extension = 'broadcast'
    AND split_part((SELECT realtime.topic()), ':', 1) = 'auction'
    AND split_part((SELECT realtime.topic()), ':', 3) = 'host'
    AND EXISTS (
      SELECT 1
      FROM public.auctions AS auction
      WHERE auction.id::TEXT =
          split_part((SELECT realtime.topic()), ':', 2)
        AND auction.creator_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Auction hosts receive viewer stream requests"
  ON realtime.messages;
CREATE POLICY "Auction hosts receive viewer stream requests"
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    realtime.messages.extension = 'broadcast'
    AND split_part((SELECT realtime.topic()), ':', 1) = 'auction'
    AND split_part((SELECT realtime.topic()), ':', 3) = 'requests'
    AND EXISTS (
      SELECT 1
      FROM public.auctions AS auction
      WHERE auction.id::TEXT =
          split_part((SELECT realtime.topic()), ':', 2)
        AND auction.creator_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Auction viewers send stream requests"
  ON realtime.messages;
CREATE POLICY "Auction viewers send stream requests"
  ON realtime.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    realtime.messages.extension = 'broadcast'
    AND split_part((SELECT realtime.topic()), ':', 1) = 'auction'
    AND split_part((SELECT realtime.topic()), ':', 3) = 'requests'
    AND EXISTS (
      SELECT 1
      FROM public.auctions AS auction
      WHERE auction.id::TEXT =
        split_part((SELECT realtime.topic()), ':', 2)
    )
  );

DROP POLICY IF EXISTS "Auction stream peers receive private signals"
  ON realtime.messages;
CREATE POLICY "Auction stream peers receive private signals"
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    realtime.messages.extension = 'broadcast'
    AND split_part((SELECT realtime.topic()), ':', 1) = 'auction'
    AND split_part((SELECT realtime.topic()), ':', 3) = 'peer'
    AND split_part((SELECT realtime.topic()), ':', 5) <> ''
    AND EXISTS (
      SELECT 1
      FROM public.auctions AS auction
      WHERE auction.id::TEXT =
          split_part((SELECT realtime.topic()), ':', 2)
        AND (
          auction.creator_id = auth.uid()
          OR auth.uid()::TEXT =
            split_part((SELECT realtime.topic()), ':', 4)
        )
    )
  );

DROP POLICY IF EXISTS "Auction stream peers send private signals"
  ON realtime.messages;
CREATE POLICY "Auction stream peers send private signals"
  ON realtime.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    realtime.messages.extension = 'broadcast'
    AND split_part((SELECT realtime.topic()), ':', 1) = 'auction'
    AND split_part((SELECT realtime.topic()), ':', 3) = 'peer'
    AND split_part((SELECT realtime.topic()), ':', 5) <> ''
    AND EXISTS (
      SELECT 1
      FROM public.auctions AS auction
      WHERE auction.id::TEXT =
          split_part((SELECT realtime.topic()), ':', 2)
        AND (
          auction.creator_id = auth.uid()
          OR auth.uid()::TEXT =
            split_part((SELECT realtime.topic()), ':', 4)
        )
    )
  );
