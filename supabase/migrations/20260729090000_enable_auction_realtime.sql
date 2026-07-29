-- Auction stream URL and lifecycle changes must be published for the
-- auction-floor websocket subscription. Bids were already published by the
-- initial schema migration.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'auctions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.auctions;
  END IF;
END
$$;

-- Include the previous row in UPDATE/DELETE payloads so clients can reconcile
-- lifecycle and stream changes without an extra lookup.
ALTER TABLE public.auctions REPLICA IDENTITY FULL;
