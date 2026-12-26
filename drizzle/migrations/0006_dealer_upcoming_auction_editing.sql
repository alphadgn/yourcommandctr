-- Approved dealers may edit price and schedule of their own upcoming auctions until the
-- start time or the first bid. Forward-only: two functions and one trigger; no data changes.

-- The UPDATE already holds the auction row lock when this runs, and place_bid_atomic takes the
-- same lock. A competing bid is therefore either committed (and visible to the queries below)
-- or still waiting, and it will re-read the new terms. clock_timestamp() is used because
-- now() is frozen before any lock wait.
CREATE OR REPLACE FUNCTION public.protect_auction_terms()
RETURNS trigger LANGUAGE plpgsql VOLATILE SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon','authenticated')
     OR public.has_role((SELECT auth.uid()), 'admin') THEN
    RETURN NEW;
  END IF;
  IF (NEW.id, NEW.creator_id, NEW.status, NEW.host_suspended, NEW.created_at)
     IS DISTINCT FROM (OLD.id, OLD.creator_id, OLD.status, OLD.host_suspended, OLD.created_at) THEN
    RAISE EXCEPTION 'Auction ownership and status can only be changed by an administrator' USING ERRCODE = '42501';
  END IF;
  IF OLD.status <> 'upcoming'
     OR OLD.start_time <= clock_timestamp()
     OR EXISTS (SELECT 1 FROM public.vehicles v
                JOIN public.auction_bid_totals t ON t.vehicle_id = v.id
                WHERE v.auction_id = OLD.id AND t.bid_count > 0) THEN
    RAISE EXCEPTION 'This auction is locked because it has started or received a bid' USING ERRCODE = '42501';
  END IF;
  IF (NEW.start_time, NEW.end_time, NEW.starting_price)
     IS DISTINCT FROM (OLD.start_time, OLD.end_time, OLD.starting_price) THEN
    IF NOT isfinite(NEW.start_time) OR NOT isfinite(NEW.end_time)
       OR NEW.start_time <= clock_timestamp() THEN
      RAISE EXCEPTION 'The new start time must be in the future' USING ERRCODE = 'PT422';
    END IF;
    IF NEW.end_time <= NEW.start_time THEN
      RAISE EXCEPTION 'The end time must be after the start time' USING ERRCODE = 'PT422';
    END IF;
    IF NEW.starting_price < 0 OR NEW.starting_price > 9999999999.99 THEN
      RAISE EXCEPTION 'Enter a valid starting price' USING ERRCODE = 'PT422';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_auction_terms() FROM PUBLIC, anon, authenticated;

-- Vehicles are part of the sale. The row policy checks ownership and role; this trigger takes the
-- auction lock so a change cannot slip past a bid that is being placed (removing a vehicle would
-- otherwise remove its bids).
CREATE OR REPLACE FUNCTION public.protect_auction_vehicle()
RETURNS trigger LANGUAGE plpgsql VOLATILE SET search_path = ''
AS $$
DECLARE
  target uuid;
  auction record;
BEGIN
  IF current_user IN ('anon','authenticated')
     AND NOT public.has_role((SELECT auth.uid()), 'admin') THEN
    FOREACH target IN ARRAY CASE TG_OP
        WHEN 'INSERT' THEN ARRAY[NEW.auction_id]
        WHEN 'DELETE' THEN ARRAY[OLD.auction_id]
        ELSE ARRAY[OLD.auction_id, NEW.auction_id] END
    LOOP
      SELECT a.status, a.start_time INTO auction FROM public.auctions a WHERE a.id = target FOR UPDATE;
      IF NOT FOUND
         OR auction.status <> 'upcoming'
         OR auction.start_time <= clock_timestamp()
         OR EXISTS (SELECT 1 FROM public.vehicles v
                    JOIN public.auction_bid_totals t ON t.vehicle_id = v.id
                    WHERE v.auction_id = target AND t.bid_count > 0) THEN
        RAISE EXCEPTION 'This auction is locked because it has started or received a bid' USING ERRCODE = '42501';
      END IF;
    END LOOP;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_auction_vehicle() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER protect_auction_vehicle_trigger
BEFORE INSERT OR UPDATE OR DELETE ON public.vehicles
FOR EACH ROW EXECUTE FUNCTION public.protect_auction_vehicle();
