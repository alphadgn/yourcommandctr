
CREATE OR REPLACE FUNCTION public.sync_business_visibility()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $$
BEGIN
  NEW.visible_on_map := (
    NEW.type IN ('parts_store', 'insurance_provider', 'auto_parts_new', 'auto_parts_used')
    OR NEW.subscription_active = true
  );
  RETURN NEW;
END;
$$;
