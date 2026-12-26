-- RELEASE STEP, NOT APPLIED. Deliberately outside the migration folders.
-- Apply as a forward migration only AFTER the new frontend is published and the owner approves:
-- the older published app selects profiles.phone directly and its profile load would fail.
-- Before applying, confirm the published bundle calls my_profile and no longer selects phone.
-- Members keep reading their own number through my_profile() and keep editing it.
-- Rollback: GRANT SELECT (phone) ON public.profiles TO authenticated;
REVOKE SELECT (phone) ON public.profiles FROM PUBLIC, anon, authenticated;
DO $$ BEGIN
  IF has_column_privilege('authenticated', 'public.profiles', 'phone', 'SELECT')
     OR has_column_privilege('anon', 'public.profiles', 'phone', 'SELECT') THEN
    RAISE EXCEPTION 'phone is still readable';
  END IF;
END $$;
