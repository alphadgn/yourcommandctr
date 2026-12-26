-- The release lock, rehearsed on the throwaway database: what still works and what stops.
\set ON_ERROR_STOP on
SET client_min_messages = notice;
RESET ROLE;
SELECT t.signup('directory', 'customer');

SET ROLE authenticated; SELECT t.act('member');
SELECT t.denied('OLD published app profile load stops working', format($q$SELECT name, business_name, avatar_url, phone FROM public.profiles WHERE user_id = %L$q$, t.id('member')));
SELECT t.ok('new app reads own number', (SELECT phone FROM public.my_profile()) = '+1 (555) 010-0199');
SELECT t.rows('owner still edits own number', format($q$UPDATE public.profiles SET phone = '+1 (555) 010-0199' WHERE user_id = %L$q$, t.id('member')), 1);
SELECT t.rows('owner still reads own search radius', format($q$SELECT search_radius_miles FROM public.profiles WHERE user_id = %L$q$, t.id('member')), 1);

SELECT t.act('staff');
SELECT t.denied('admin cannot read numbers from the table', $$SELECT phone FROM public.profiles$$);
SELECT t.denied('admin cannot read every column', $$SELECT * FROM public.profiles$$);
SELECT t.denied('admin cannot probe by number', $$SELECT user_id FROM public.profiles WHERE phone LIKE '%0199'$$);
SELECT t.denied('admin cannot get a number back from a delete', format($q$DELETE FROM public.profiles WHERE user_id = %L RETURNING phone$q$, t.id('member')));
SELECT t.ok('admin user directory still lists names', (SELECT count(*) FROM (SELECT user_id, name FROM public.profiles) q) > 3);
SELECT t.rows('admin can still remove a profile', format($q$DELETE FROM public.profiles WHERE user_id = %L$q$, t.id('nophone')), 1);
SELECT t.rows('administrator lists a business with contact details', format($q$INSERT INTO public.businesses (owner_id, type, name, phone, street_address, city) VALUES (%L, 'parts_store', 'Directory shop', '555-010-0111', '1 Test Way', 'Testville')$q$, t.id('directory')), 1);

SET ROLE anon; SELECT t.act('nobody');
SELECT t.denied('anon cannot read personal numbers', $$SELECT phone FROM public.profiles$$);
SELECT t.ok('business phone and address stay public', (SELECT phone || '|' || street_address FROM public.businesses WHERE name = 'Directory shop') = '555-010-0111|1 Test Way');
SET ROLE authenticated; SELECT t.act('customer');
SELECT t.ok('signed-in customers see business contact details', (SELECT phone FROM public.businesses WHERE name = 'Directory shop') = '555-010-0111');
SELECT t.ok('public names view still works', EXISTS (SELECT 1 FROM public.profiles_public WHERE user_id = t.id('customer')));

SET ROLE service_role; SELECT t.act('nobody');
SELECT t.phone('admin last four still works after the lock', 'staff', 'member', 'masked', NULL, 'founder', false, NULL, NULL, 'allowed', '0199');
SELECT t.phone('founder reveal still works after the lock', 'founder', 'member', 'reveal', 'legal_compliance', 'founder', false, 'aal2', clock_timestamp(), 'allowed', '+1 (555) 010-0199');
RESET ROLE;
\echo ALL RELEASE LOCK TESTS PASSED
