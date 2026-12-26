-- A map pin is shown only when its coordinates were confirmed for the stored address.
ALTER TABLE public.businesses
  ADD COLUMN location_source text,
  ADD COLUMN location_verified_at timestamptz;

ALTER TABLE public.businesses ADD CONSTRAINT businesses_verified_location_valid CHECK (
  location_source IS NULL OR (
    location_source IN ('address_lookup', 'admin_verified')
    AND location_lat IS NOT NULL AND location_lng IS NOT NULL
    AND location_lat BETWEEN -90 AND 90 AND location_lng BETWEEN -180 AND 180
    AND NOT (location_lat = 0 AND location_lng = 0)
  )
);

COMMENT ON COLUMN public.businesses.location_source IS
  'NULL = unverified, not pinned. address_lookup = house-number match for the address. admin_verified = confirmed by an administrator.';

-- Keeps coordinates paired with the address they were confirmed for. A caller confirms a
-- pairing by sending a new location_verified_at in the same statement; the database stamps the time.
CREATE FUNCTION public.guard_business_location()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  declared boolean;
  moved boolean := false;
  readdressed boolean := false;
BEGIN
  declared := NEW.location_source IS NOT NULL;
  IF TG_OP = 'UPDATE' THEN
    declared := declared AND NEW.location_verified_at IS DISTINCT FROM OLD.location_verified_at;
    moved := NEW.location_lat IS DISTINCT FROM OLD.location_lat
          OR NEW.location_lng IS DISTINCT FROM OLD.location_lng;
    readdressed :=
      ROW(lower(btrim(coalesce(NEW.street_address, ''))), lower(btrim(coalesce(NEW.city, ''))),
          lower(btrim(coalesce(NEW.state, ''))), lower(btrim(coalesce(NEW.zip_code, ''))))
      IS DISTINCT FROM
      ROW(lower(btrim(coalesce(OLD.street_address, ''))), lower(btrim(coalesce(OLD.city, ''))),
          lower(btrim(coalesce(OLD.state, ''))), lower(btrim(coalesce(OLD.zip_code, ''))));
  END IF;

  IF declared THEN
    IF NEW.location_source = 'admin_verified' AND current_user IN ('anon', 'authenticated')
       AND NOT public.has_role((SELECT auth.uid()), 'admin') THEN
      RAISE EXCEPTION 'Only administrators can verify a map location.' USING ERRCODE = '42501';
    END IF;
    NEW.location_verified_at := now();
    RETURN NEW;
  END IF;

  -- A new address without a fresh confirmation must not keep the old pin.
  IF readdressed AND NOT moved THEN
    NEW.location_lat := NULL;
    NEW.location_lng := NULL;
  END IF;

  IF TG_OP = 'INSERT' OR moved OR readdressed OR NEW.location_source IS NULL THEN
    NEW.location_source := NULL;
    NEW.location_verified_at := NULL;
  ELSE
    NEW.location_source := OLD.location_source;
    NEW.location_verified_at := OLD.location_verified_at;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_business_location() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_business_location BEFORE INSERT OR UPDATE ON public.businesses
FOR EACH ROW EXECUTE FUNCTION public.guard_business_location();

-- The one existing listing whose stored point is an exact building match for its address
-- (house number 5600, checked 2026-12-26). Every other row stays unverified and unchanged.
UPDATE public.businesses
  SET location_source = 'address_lookup', location_verified_at = now()
  WHERE id = 'a35123a2-e42d-4f99-8bdf-c8fc45a07a3d'
    AND street_address = '5600 Mason Rd' AND location_lat = 33.6026367 AND location_lng = -84.5447113;
