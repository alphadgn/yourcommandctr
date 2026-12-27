CREATE TABLE public.listing_import_staging (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  street_address text,
  city text,
  state text,
  zip_code text,
  phone text,
  location_lat double precision,
  location_lng double precision,
  location_source text
);
ALTER TABLE public.listing_import_staging ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.listing_import_staging FROM anon, authenticated;