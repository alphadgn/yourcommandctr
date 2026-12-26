-- PROPOSED, NOT APPLIED. Apply only after the frontend that reads phone through
-- my_profile() is published; the older published frontend reads the column directly.
REVOKE SELECT (phone) ON public.profiles FROM authenticated;
DO $$ BEGIN
  IF has_column_privilege('authenticated', 'public.profiles', 'phone', 'SELECT') THEN
    RAISE EXCEPTION 'phone is still readable';
  END IF;
END $$;
