
ALTER TABLE public.businesses DROP CONSTRAINT IF EXISTS businesses_type_check;

ALTER TABLE public.businesses ADD CONSTRAINT businesses_type_check
CHECK (type IN ('dealership', 'broker', 'parts_store', 'title_service', 'title_company', 'insurance_provider', 'repair'));
