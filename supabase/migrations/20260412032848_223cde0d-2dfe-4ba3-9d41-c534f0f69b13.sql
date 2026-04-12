
ALTER TABLE public.businesses DROP CONSTRAINT businesses_type_check;
ALTER TABLE public.businesses ADD CONSTRAINT businesses_type_check CHECK (type = ANY (ARRAY['dealer'::text, 'dealership'::text, 'broker'::text, 'parts_store'::text, 'title_service'::text, 'insurance_provider'::text, 'repair'::text, 'tow'::text, 'auto_parts_new'::text, 'auto_parts_used'::text]));
