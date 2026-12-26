-- Removed accounts (no role left) keep a valid sign-in until it expires. Stop their writes.
-- Non-destructive; current members and administrators are unaffected.
DO $$
DECLARE
  target text;
  member constant text := 'EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = (SELECT auth.uid()))';
BEGIN
  FOREACH target IN ARRAY ARRAY['profiles','businesses','reviews','review_responses'] LOOP
    EXECUTE format('CREATE POLICY "Active account required to add" ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (%s)', target, member);
    EXECUTE format('CREATE POLICY "Active account required to change" ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (%s) WITH CHECK (%s)', target, member, member);
    EXECUTE format('CREATE POLICY "Active account required to remove" ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (%s)', target, member);
  END LOOP;
END $$;

DROP POLICY "Users can upload their own avatar" ON storage.objects;
CREATE POLICY "Users can upload their own avatar" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (SELECT auth.uid())::text = (storage.foldername(name))[1]
    AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = (SELECT auth.uid())));
DROP POLICY "Users can update their own avatar" ON storage.objects;
CREATE POLICY "Users can update their own avatar" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (SELECT auth.uid())::text = (storage.foldername(name))[1]
    AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = (SELECT auth.uid())));

-- Bids are placed by the backend for the signed-in user, so the check lives in the function.
DO $$
DECLARE
  definition text := pg_get_functiondef('public.place_bid_atomic(uuid,uuid,numeric)'::regprocedure);
  marker constant text := '  -- This row lock serializes competing bids';
BEGIN
  IF position(marker IN definition) = 0 THEN
    RAISE EXCEPTION 'place_bid_atomic has changed; review before replacing';
  END IF;
  EXECUTE replace(definition, marker,
    E'  IF NOT EXISTS (SELECT 1 FROM public.user_roles AS r WHERE r.user_id = p_user_id) THEN\n'
    || E'    RAISE EXCEPTION USING ERRCODE = ''PT409'', MESSAGE = ''Your account access has been removed'';\n'
    || E'  END IF;\n\n' || marker);
END $$;
