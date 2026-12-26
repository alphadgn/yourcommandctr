CREATE OR REPLACE FUNCTION public.protect_free_listing_creation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN RETURN NEW; END IF;
  IF NEW.type IN ('parts_store','insurance_provider','auto_parts_new','auto_parts_used') THEN
    IF TG_OP = 'INSERT' OR OLD.type IS DISTINCT FROM NEW.type THEN
      IF NOT public.has_role((SELECT auth.uid()), 'admin') THEN
        RAISE EXCEPTION 'Only administrators can add free map listings or change a business into a free listing category.' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.protect_free_listing_creation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER protect_free_listing_creation BEFORE INSERT OR UPDATE ON public.businesses
FOR EACH ROW EXECUTE FUNCTION public.protect_free_listing_creation();
