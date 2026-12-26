-- Map pins stay paired with the address they were confirmed for. Local database only.
\set ON_ERROR_STOP on
RESET ROLE;
INSERT INTO t.ids VALUES ('pin', gen_random_uuid());
SET ROLE authenticated;
SELECT t.act('owner');
SELECT t.rows('owner can register with an address-match pin', format(
  $$INSERT INTO public.businesses (id, owner_id, type, name, street_address, city, state, zip_code, location_lat, location_lng, location_source)
    VALUES (%L, %L, 'repair', 'Pin Shop', '1 A St', 'Town', 'GA', '30000', 33.1, -84.1, 'address_lookup')$$, t.id('pin'), t.id('owner')), 1);
SELECT t.ok('the database stamps the confirmation', (SELECT location_verified_at IS NOT NULL FROM public.businesses WHERE id = t.id('pin')));
SELECT t.denied('owner cannot mark own pin admin verified', format(
  $$UPDATE public.businesses SET location_source = 'admin_verified', location_verified_at = now() + interval '1 second' WHERE id = %L$$, t.id('pin')));
UPDATE public.businesses SET location_source = 'admin_verified' WHERE id = t.id('pin');
SELECT t.ok('a source change without a confirmation is ignored', (SELECT location_source = 'address_lookup' FROM public.businesses WHERE id = t.id('pin')));
UPDATE public.businesses SET phone = '1', city = ' town ' WHERE id = t.id('pin');
SELECT t.ok('other edits keep the pin', (SELECT location_source = 'address_lookup' AND location_lat = 33.1 FROM public.businesses WHERE id = t.id('pin')));
UPDATE public.businesses SET street_address = '2 B St' WHERE id = t.id('pin');
SELECT t.ok('a new address drops the old pin', (SELECT location_lat IS NULL AND location_lng IS NULL AND location_source IS NULL FROM public.businesses WHERE id = t.id('pin')));
UPDATE public.businesses SET location_lat = 33.2, location_lng = -84.2 WHERE id = t.id('pin');
SELECT t.ok('coordinates sent without a confirmation stay unverified', (SELECT location_source IS NULL FROM public.businesses WHERE id = t.id('pin')));
SELECT t.act('admin');
SELECT t.rows('administrator can correct address and pin together', format(
  $$UPDATE public.businesses SET street_address = '3 C St', location_lat = 33.3, location_lng = -84.3, location_source = 'admin_verified', location_verified_at = now() WHERE id = %L$$, t.id('pin')), 1);
SELECT t.ok('the verified pair is kept', (SELECT location_source = 'admin_verified' AND location_lat = 33.3 FROM public.businesses WHERE id = t.id('pin')));
SELECT t.denied('an impossible coordinate cannot be verified', format(
  $$UPDATE public.businesses SET location_lat = 200, location_source = 'admin_verified', location_verified_at = now() + interval '1 second' WHERE id = %L$$, t.id('pin')), 'businesses_verified_location_valid');
SELECT t.act('owner');
UPDATE public.businesses SET location_lat = 10, location_lng = 10 WHERE id = t.id('pin');
SELECT t.ok('owner moving a verified pin removes its verification', (SELECT location_source IS NULL FROM public.businesses WHERE id = t.id('pin')));
RESET ROLE;
DELETE FROM public.businesses WHERE id = t.id('pin');
\echo ALL LOCATION TESTS PASSED
