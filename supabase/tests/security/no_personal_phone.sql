-- Members keep no personal phone number. Runs after authorization.sql (uses its helpers).
\set ON_ERROR_STOP on
SET client_min_messages = notice;

RESET ROLE;
SELECT t.signup(n, 'customer') FROM unnest(ARRAY['nophone']) n;
SET ROLE authenticated; SELECT t.act('nophone');
SELECT t.rows('an older app can still send a number without an error', format($q$UPDATE public.profiles SET phone = '+1 (555) 010-0199' WHERE user_id = %L$q$, t.id('nophone')), 1);
SELECT t.ok('the number is not kept', (SELECT phone IS NULL FROM public.my_profile()));
SELECT t.denied('the old phone log stays closed to members', $$SELECT * FROM public.phone_access_audit$$);
RESET ROLE;
UPDATE public.profiles SET phone = '555-0100' WHERE user_id = t.id('nophone');
SELECT t.ok('not even the database owner path stores one', (SELECT phone IS NULL FROM public.profiles WHERE user_id = t.id('nophone')));
\echo ALL NO PERSONAL PHONE TESTS PASSED
