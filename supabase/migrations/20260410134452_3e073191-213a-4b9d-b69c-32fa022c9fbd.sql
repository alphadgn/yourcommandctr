-- Harden signup role assignment so admin cannot be self-assigned from client metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  requested_role app_role;
BEGIN
  requested_role := CASE
    WHEN NEW.email = 'a1cust0msenterprises@gmail.com' THEN 'admin'::app_role
    WHEN (NEW.raw_user_meta_data->>'role') IN ('customer', 'broker', 'dealer')
      THEN (NEW.raw_user_meta_data->>'role')::app_role
    ELSE 'customer'::app_role
  END;

  INSERT INTO public.profiles (user_id, name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'name', NEW.email));

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, requested_role);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Enforce map visibility rules at the database level
CREATE OR REPLACE FUNCTION public.sync_business_visibility()
RETURNS TRIGGER AS $$
BEGIN
  NEW.visible_on_map := (NEW.type = 'parts_store' OR NEW.subscription_active = true);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS sync_business_visibility_trigger ON public.businesses;
CREATE TRIGGER sync_business_visibility_trigger
BEFORE INSERT OR UPDATE ON public.businesses
FOR EACH ROW
EXECUTE FUNCTION public.sync_business_visibility();