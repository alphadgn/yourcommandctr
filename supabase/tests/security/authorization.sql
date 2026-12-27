-- Authorization boundaries and the legitimate flows beside them. Local database only.
\set ON_ERROR_STOP on
SET client_min_messages = notice;

CREATE SCHEMA t;
GRANT USAGE ON SCHEMA t TO anon, authenticated, service_role;
CREATE TABLE t.ids (name text PRIMARY KEY, id uuid NOT NULL);
GRANT SELECT, INSERT ON t.ids TO anon, authenticated, service_role;
CREATE FUNCTION t.id(n text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM t.ids WHERE name = n $$;
CREATE FUNCTION t.ok(label text, cond boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', label; END IF; RAISE NOTICE 'ok  %', label; END $$;
-- The statement must be refused, for the stated reason.
CREATE FUNCTION t.denied(label text, q text, reason text DEFAULT '42501') RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE q;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = reason OR SQLERRM ILIKE '%' || reason || '%' THEN RAISE NOTICE 'ok  %', label; RETURN; END IF;
    RAISE EXCEPTION 'FAIL (wrong error): % -> % %', label, SQLSTATE, SQLERRM;
  END;
  RAISE EXCEPTION 'FAIL (allowed): %', label;
END $$;
-- The statement must run and touch exactly this many rows.
CREATE FUNCTION t.rows(label text, q text, expected int) RETURNS void LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN EXECUTE q; GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> expected THEN RAISE EXCEPTION 'FAIL: % (expected % rows, got %)', label, expected, n; END IF;
  RAISE NOTICE 'ok  %', label; END $$;
CREATE FUNCTION t.act(n text) RETURNS void LANGUAGE sql AS
  $$ SELECT set_config('request.jwt.claim.sub', coalesce(t.id(n)::text, ''), false) $$;

-- Accounts (the sign-up trigger creates profile and role).
CREATE FUNCTION t.signup(n text, requested text) RETURNS void LANGUAGE sql AS $$
  WITH u AS (INSERT INTO auth.users (email, raw_user_meta_data)
    VALUES (n || '@example.test', jsonb_build_object('role', requested, 'name', n)) RETURNING id)
  INSERT INTO t.ids SELECT n, id FROM u $$;
SELECT t.signup('admin', 'customer');
UPDATE public.user_roles SET role = 'admin' WHERE user_id = t.id('admin');
SELECT t.signup(n, r) FROM (VALUES ('dealer','dealer'), ('customer','customer'), ('owner','broker'),
  ('other','customer'), ('removed','customer'), ('sneaky','admin')) v(n, r);
DELETE FROM public.user_roles WHERE user_id = t.id('removed');

SELECT t.ok('sign-up never grants dealer', (SELECT role FROM public.user_roles WHERE user_id = t.id('dealer')) = 'customer');
SELECT t.ok('sign-up never grants admin from metadata', (SELECT role FROM public.user_roles WHERE user_id = t.id('sneaky')) = 'customer');
SELECT t.ok('broker sign-up still works', (SELECT role FROM public.user_roles WHERE user_id = t.id('owner')) = 'broker');
SELECT t.ok('admin is notified of a dealer request', (SELECT count(*) FROM public.notifications WHERE user_id = t.id('admin')) = 1);

-- Email queues
SET ROLE anon; SELECT t.act('nobody');
SELECT t.denied('anon cannot enqueue', $$SELECT public.enqueue_email('auth_emails', '{}')$$);
SELECT t.denied('anon cannot read queue', $$SELECT public.read_email_batch('auth_emails', 1, 1)$$);
SELECT t.denied('anon cannot run the dispatcher', $$SELECT public.email_queue_dispatch()$$);
SELECT t.denied('anon cannot look up roles', $$SELECT public.has_role(gen_random_uuid(), 'admin')$$);
SET ROLE authenticated;
SELECT t.act('customer');
SELECT t.denied('user cannot enqueue', $$SELECT public.enqueue_email('auth_emails', '{}')$$);
SELECT t.denied('user cannot read queue', $$SELECT public.read_email_batch('auth_emails', 1, 1)$$);
SELECT t.denied('user cannot delete queued mail', $$SELECT public.delete_email('auth_emails', 1)$$);
SELECT t.denied('user cannot move queued mail', $$SELECT public.move_to_dlq('auth_emails', 'x', 1, '{}')$$);
SELECT t.denied('user cannot read the send log', $$SELECT * FROM public.email_send_log$$);
SELECT t.ok('user cannot discover who is admin', NOT public.has_role(t.id('admin'), 'admin'));
SELECT t.act('admin');
SELECT t.ok('own role check still works', public.has_role(t.id('admin'), 'admin'));
SET ROLE service_role; SELECT t.act('nobody');
SELECT t.ok('backend can enqueue auth mail', public.enqueue_email('auth_emails', '{"a":1}') > 0);
SELECT t.ok('backend can read it', (SELECT count(*) FROM public.read_email_batch('auth_emails', 5, 1)) = 1);
SELECT t.ok('backend can move it', public.move_to_dlq('auth_emails', 'auth_emails_dlq',
  (SELECT msg_id FROM public.read_email_batch('auth_emails', 1, 1)), '{}') > 0);
SELECT t.ok('backend can delete it', public.delete_email('auth_emails_dlq',
  (SELECT msg_id FROM public.read_email_batch('auth_emails_dlq', 1, 1))));
RESET ROLE;
SELECT t.ok('email functions have a fixed search_path', (SELECT bool_and(coalesce(array_to_string(proconfig, ','), '') LIKE '%search_path=""%')
  FROM pg_proc WHERE proname IN ('enqueue_email','read_email_batch','delete_email','move_to_dlq')));

-- Subscription status and premium placement
SET ROLE authenticated;
SELECT t.act('owner');
SELECT t.denied('owner cannot insert an already-subscribed business',
  format($$INSERT INTO public.businesses (owner_id, type, name, subscription_active) VALUES (%L, 'dealer', 'x', true)$$, t.id('owner')));
INSERT INTO t.ids VALUES ('biz', gen_random_uuid()), ('otherbiz', gen_random_uuid());
SELECT t.rows('owner can register a business', format($$INSERT INTO public.businesses (id, owner_id, type, name) VALUES (%L, %L, 'dealer', 'Shop')$$, t.id('biz'), t.id('owner')), 1);
SELECT t.denied('owner cannot activate own subscription', format($$UPDATE public.businesses SET subscription_active = true WHERE id = %L$$, t.id('biz')));
SELECT t.rows('owner can still edit details', format($$UPDATE public.businesses SET name = 'Shop 2' WHERE id = %L$$, t.id('biz')), 1);
SELECT t.ok('owner sees own unlisted business', (SELECT count(*) FROM public.businesses WHERE id = t.id('biz')) = 1);
SET ROLE anon; SELECT t.act('nobody');
SELECT t.ok('public does not see an unsubscribed business', (SELECT count(*) FROM public.businesses) = 0);
SET ROLE service_role; SELECT t.act('nobody');
SELECT t.rows('verified billing can activate', format($$UPDATE public.businesses SET subscription_active = true WHERE id = %L$$, t.id('biz')), 1);
SET ROLE anon; SELECT t.act('nobody');
SELECT t.ok('public sees a subscribed business', (SELECT count(*) FROM public.businesses) = 1);
SELECT t.denied('anon cannot write', $$UPDATE public.businesses SET name = 'x'$$);

-- Reviews and replies
SET ROLE authenticated;
SELECT t.act('admin');
INSERT INTO public.businesses (id, owner_id, type, name) VALUES (t.id('otherbiz'), t.id('other'), 'parts_store', 'Parts');
SELECT t.act('customer');
INSERT INTO t.ids VALUES ('review', gen_random_uuid()), ('otherreview', gen_random_uuid());
INSERT INTO public.reviews (id, business_id, user_id, rating) VALUES (t.id('review'), t.id('biz'), t.id('customer'), 5);
INSERT INTO public.reviews (id, business_id, user_id, rating) VALUES (t.id('otherreview'), t.id('otherbiz'), t.id('customer'), 1);
SELECT t.denied('reviewer cannot move a review to another business',
  format($$UPDATE public.reviews SET business_id = %L WHERE id = %L$$, t.id('otherbiz'), t.id('review')));
SELECT t.act('owner');
INSERT INTO public.review_responses (review_id, responder_id, response) VALUES (t.id('review'), t.id('owner'), 'thanks');
SELECT t.denied('owner cannot move a reply to another review',
  format($$UPDATE public.review_responses SET review_id = %L WHERE responder_id = %L$$, t.id('otherreview'), t.id('owner')));
SELECT t.rows('owner can edit reply text', format($$UPDATE public.review_responses SET response = 'thank you' WHERE responder_id = %L$$, t.id('owner')), 1);
SET ROLE anon; SELECT t.act('nobody');
SELECT t.ok('public reads reviews and replies of listed businesses',
  (SELECT count(*) FROM public.reviews) = 2 AND (SELECT count(*) FROM public.review_responses) = 1);
SET ROLE service_role; SELECT t.act('nobody');
UPDATE public.businesses SET subscription_active = false WHERE id = t.id('biz');
SET ROLE anon; SELECT t.act('nobody');
SELECT t.ok('expired business leaves the public list with its reviews',
  (SELECT count(*) FROM public.businesses WHERE id = t.id('biz')) = 0
  AND (SELECT count(*) FROM public.reviews) = 1 AND (SELECT count(*) FROM public.review_responses) = 0);
SET ROLE authenticated;
SELECT t.act('admin');
SELECT t.rows('admin can activate a subscription', format($$UPDATE public.businesses SET subscription_active = true WHERE id = %L$$, t.id('biz')), 1);

-- Dealer approval and revocation
SELECT t.act('dealer');
SELECT t.denied('unapproved dealer cannot create an auction',
  $$SELECT public.create_auction_with_vehicle('a','',now()+interval '1 day',now()+interval '2 days','webrtc','', '', 'Ford','F150',2020,'Good',100)$$,
  'Only approved dealers and brokers');
SELECT t.act('admin');
SELECT t.rows('admin approves a dealer', format($$UPDATE public.user_roles SET role = 'dealer' WHERE user_id = %L$$, t.id('dealer')), 1);
SELECT t.act('dealer');
INSERT INTO t.ids SELECT 'future', public.create_auction_with_vehicle('future','',now()+interval '1 day',now()+interval '2 days','webrtc','','','Ford','F150',2020,'Good',100);
INSERT INTO t.ids SELECT 'live', public.create_auction_with_vehicle('live','',now()-interval '1 minute',now()+interval '1 day','webrtc','','','Ford','F150',2020,'Good',100);
INSERT INTO t.ids SELECT 'livecar', id FROM public.vehicles WHERE auction_id = t.id('live');
SELECT t.denied('dealer cannot change the status', format($$UPDATE public.auctions SET status = 'ended' WHERE id = %L$$, t.id('live')));
SELECT t.rows('dealer can fix a vehicle before the start', format($$UPDATE public.vehicles SET model = 'F250' WHERE auction_id = %L$$, t.id('future')), 1);
SELECT t.rows('dealer cannot swap the vehicle once live', format($$UPDATE public.vehicles SET model = 'F250' WHERE auction_id = %L$$, t.id('live')), 0);
SELECT t.rows('dealer cannot delete a vehicle once live', format($$DELETE FROM public.vehicles WHERE auction_id = %L$$, t.id('live')), 0);
SET ROLE service_role; SELECT t.act('nobody');
SELECT t.ok('a bid on an approved host auction works', public.place_bid_atomic(t.id('customer'), t.id('livecar'), 150) IS NOT NULL);

SET ROLE authenticated;
SELECT t.act('admin');
UPDATE public.user_roles SET role = 'customer' WHERE user_id = t.id('dealer');
SELECT t.act('dealer');
SELECT t.rows('removed dealer cannot edit an auction', format($$UPDATE public.auctions SET description = 'x' WHERE id = %L$$, t.id('future')), 0);
SELECT t.rows('removed dealer cannot edit a vehicle', format($$UPDATE public.vehicles SET model = 'x' WHERE auction_id = %L$$, t.id('future')), 0);
SELECT t.ok('removed dealer no longer sees bidders', (SELECT count(*) FROM public.bids) = 0);
SELECT t.denied('removed dealer cannot create an auction',
  $$SELECT public.create_auction_with_vehicle('a','',now()+interval '1 day',now()+interval '2 days','webrtc','', '', 'Ford','F150',2020,'Good',100)$$,
  'Only approved dealers and brokers');
SET ROLE anon; SELECT t.act('nobody');
SELECT t.ok('public no longer sees the removed dealer''s open auctions',
  (SELECT count(*) FROM public.auctions) = 0 AND (SELECT count(*) FROM public.vehicles) = 0);
SET ROLE service_role; SELECT t.act('nobody');
SELECT t.denied('no bids on a removed dealer''s auction',
  format($$SELECT public.place_bid_atomic(%L, %L, 200)$$, t.id('customer'), t.id('livecar')), 'PT409');
SET ROLE authenticated;
SELECT t.act('admin');
UPDATE public.user_roles SET role = 'dealer' WHERE user_id = t.id('dealer');
SET ROLE anon; SELECT t.act('nobody');
SELECT t.ok('restored dealer auctions are public again',
  (SELECT count(*) FROM public.auctions) = 2 AND (SELECT count(*) FROM public.vehicles) = 2);

-- Dealer editing of price and schedule
RESET ROLE;
CREATE FUNCTION t.edit(a text) RETURNS text LANGUAGE sql AS $$
  SELECT format($q$UPDATE public.auctions SET starting_price = 250, start_time = now() + interval '3 days',
    end_time = now() + interval '4 days' WHERE id = %L$q$, t.id(a)) $$;
SELECT t.signup('dealer2', 'customer');
UPDATE public.user_roles SET role = 'dealer' WHERE user_id = t.id('dealer2');
SET ROLE authenticated;
SELECT t.act('dealer');
SELECT t.rows('allowed: dealer changes price and schedule of own upcoming auction', t.edit('future'), 1);
SELECT t.ok('the new price and schedule are stored', (SELECT starting_price = 250 AND start_time > now() + interval '2 days'
  FROM public.auctions WHERE id = t.id('future')));
SELECT t.denied('new start time cannot be in the past', format($$UPDATE public.auctions SET start_time = now() - interval '1 minute' WHERE id = %L$$, t.id('future')), 'PT422');
SELECT t.denied('new end time must follow the start', format($$UPDATE public.auctions SET end_time = start_time WHERE id = %L$$, t.id('future')), 'PT422');
SELECT t.denied('end time cannot be infinite', format($$UPDATE public.auctions SET end_time = 'infinity' WHERE id = %L$$, t.id('future')), 'PT422');
SELECT t.denied('price cannot be negative', format($$UPDATE public.auctions SET starting_price = -1 WHERE id = %L$$, t.id('future')), 'PT422');
SELECT t.denied('dealer cannot give the auction away', format($$UPDATE public.auctions SET creator_id = %L WHERE id = %L$$, t.id('dealer2'), t.id('future')));
SELECT t.denied('dealer cannot set it live by status', format($$UPDATE public.auctions SET status = 'live' WHERE id = %L$$, t.id('future')));
SELECT t.denied('dealer cannot change suspension', format($$UPDATE public.auctions SET host_suspended = true WHERE id = %L$$, t.id('future')));
SELECT t.denied('live: price is locked', format($$UPDATE public.auctions SET starting_price = 1 WHERE id = %L$$, t.id('live')));
SELECT t.denied('live: schedule is locked', t.edit('live'));
SELECT t.denied('live: other details are locked', format($$UPDATE public.auctions SET description = 'x' WHERE id = %L$$, t.id('live')));
SELECT t.denied('dealer cannot insert a bid', format($$INSERT INTO public.bids (user_id, vehicle_id, amount) VALUES (%L, %L, 999)$$, t.id('dealer'), t.id('livecar')));
SELECT t.denied('dealer cannot write bid totals', format($$INSERT INTO public.auction_bid_totals (vehicle_id, bid_count, current_bid) VALUES (%L, 0, 0)$$, t.id('livecar')));
SELECT t.rows('dealer cannot change a bid', $$UPDATE public.bids SET amount = 1$$, 0);
SELECT t.rows('dealer cannot delete a bid', $$DELETE FROM public.bids$$, 0);
SELECT t.denied('dealer cannot reset bid totals', $$UPDATE public.auction_bid_totals SET bid_count = 0$$);
SELECT t.act('dealer2');
SELECT t.rows('unrelated dealer cannot edit', t.edit('future'), 0);
SELECT t.rows('unrelated dealer cannot edit the vehicle', format($$UPDATE public.vehicles SET model = 'x' WHERE auction_id = %L$$, t.id('future')), 0);
SELECT t.denied('unrelated dealer cannot attach a vehicle', format($$INSERT INTO public.vehicles (auction_id, make, model, year) VALUES (%L, 'a', 'b', 2020)$$, t.id('future')));
SELECT t.act('customer');
SELECT t.rows('customer cannot edit', t.edit('future'), 0);
SET ROLE anon; SELECT t.act('nobody');
SELECT t.denied('signed-out visitor cannot edit', $$UPDATE public.auctions SET starting_price = 1$$);

-- Already bid, and ended. Privileged setup: an upcoming and a finished auction with a bid.
RESET ROLE;
INSERT INTO t.ids VALUES ('bidden', gen_random_uuid()), ('biddencar', gen_random_uuid()), ('ended', gen_random_uuid());
INSERT INTO public.auctions (id, creator_id, title, start_time, end_time, status, starting_price) VALUES
  (t.id('bidden'), t.id('dealer'), 'bidden', now() + interval '1 day', now() + interval '2 days', 'upcoming', 100),
  (t.id('ended'), t.id('dealer'), 'ended', now() - interval '2 days', now() - interval '1 day', 'ended', 100);
INSERT INTO public.vehicles (id, auction_id, make, model, year) VALUES (t.id('biddencar'), t.id('bidden'), 'Ford', 'F150', 2020);
INSERT INTO public.bids (user_id, vehicle_id, amount) VALUES (t.id('other'), t.id('biddencar'), 150);
SET ROLE authenticated;
SELECT t.act('dealer');
SELECT t.denied('already bid: price is locked', format($$UPDATE public.auctions SET starting_price = 1 WHERE id = %L$$, t.id('bidden')));
SELECT t.denied('already bid: schedule is locked', t.edit('bidden'));
SELECT t.denied('already bid: vehicle cannot be changed', format($$UPDATE public.vehicles SET model = 'x' WHERE id = %L$$, t.id('biddencar')));
SELECT t.denied('already bid: vehicle cannot be removed', format($$DELETE FROM public.vehicles WHERE id = %L$$, t.id('biddencar')));
SELECT t.denied('already bid: no extra vehicle', format($$INSERT INTO public.vehicles (auction_id, make, model, year) VALUES (%L, 'a', 'b', 2020)$$, t.id('bidden')));
SELECT t.denied('ended: price and schedule are locked', t.edit('ended'));

-- Administrator oversight
SELECT t.act('admin');
SELECT t.rows('admin can change an auction that has a bid', format($$UPDATE public.auctions SET starting_price = 120 WHERE id = %L$$, t.id('bidden')), 1);
SELECT t.rows('admin can change a live auction', format($$UPDATE public.auctions SET end_time = end_time + interval '1 hour' WHERE id = %L$$, t.id('live')), 1);

-- Revoked
UPDATE public.user_roles SET role = 'customer' WHERE user_id = t.id('dealer');
SELECT t.act('dealer');
SELECT t.rows('revoked dealer cannot change price or schedule', t.edit('future'), 0);
SELECT t.act('admin');
UPDATE public.user_roles SET role = 'dealer' WHERE user_id = t.id('dealer');
RESET ROLE;
DELETE FROM public.auctions WHERE id IN (t.id('bidden'), t.id('ended'));
SELECT t.ok('deleting an auction still removes its vehicle and bids',
  NOT EXISTS (SELECT 1 FROM public.bids WHERE vehicle_id = t.id('biddencar')));

-- Bidding bans
RESET ROLE;
INSERT INTO public.blacklisted_bidders (user_id, reason) VALUES (t.id('admin'), 'funds'), (t.id('customer'), 'funds');
SET ROLE authenticated;
SELECT t.act('admin');
SELECT t.rows('admin cannot lift own ban', format($$UPDATE public.blacklisted_bidders SET reinstated_at = now() WHERE user_id = %L$$, t.id('admin')), 0);
SELECT t.denied('admin cannot delete own ban', format($$DELETE FROM public.blacklisted_bidders WHERE user_id = %L$$, t.id('admin')));
SELECT t.denied('a ban cannot be rewritten', format($$UPDATE public.blacklisted_bidders SET reason = 'x' WHERE user_id = %L$$, t.id('customer')), 'cannot be rewritten');
SELECT t.rows('admin can reinstate someone else', format($$UPDATE public.blacklisted_bidders SET reinstated_at = '2000-01-01', reinstated_by = %L WHERE user_id = %L$$, t.id('other'), t.id('customer')), 1);
SELECT t.ok('the database stamps who reinstated and when', (SELECT reinstated_by = t.id('admin') AND reinstated_at > now() - interval '1 minute'
  FROM public.blacklisted_bidders WHERE user_id = t.id('customer')));
SELECT t.denied('a reinstatement cannot be overwritten', format($$UPDATE public.blacklisted_bidders SET reinstated_at = now() WHERE user_id = %L$$, t.id('customer')), 'already been lifted');
SELECT t.denied('a reinstatement cannot be undone', format($$UPDATE public.blacklisted_bidders SET reinstated_at = NULL WHERE user_id = %L$$, t.id('customer')), 'already been lifted');
SELECT t.denied('reinstatement history cannot be deleted', format($$DELETE FROM public.blacklisted_bidders WHERE user_id = %L$$, t.id('customer')));
INSERT INTO public.blacklisted_bidders (user_id, reason, reinstated_at, reinstated_by) VALUES (t.id('other'), 'funds', '2000-01-01', t.id('other'));
SELECT t.ok('a new ban cannot arrive already lifted', (SELECT reinstated_at IS NULL AND reinstated_by IS NULL
  FROM public.blacklisted_bidders WHERE user_id = t.id('other')));

-- Bank connection secrets
RESET ROLE;
INSERT INTO public.plaid_connections (user_id, access_token, item_id, available_balance) VALUES (t.id('customer'), 'test-token', 'item', 10);
SET ROLE authenticated;
SELECT t.act('admin');
SELECT t.denied('admin cannot read a bank token', $$SELECT access_token FROM public.plaid_connections$$);
SELECT t.act('customer');
SELECT t.denied('owner cannot read own bank token', $$SELECT access_token FROM public.plaid_connections$$);
SELECT t.ok('owner sees own bank status', (SELECT count(*) FROM public.plaid_connections_safe) = 1);
SELECT t.act('other');
SELECT t.ok('others see no bank status', (SELECT count(*) FROM public.plaid_connections_safe) = 0);
SET ROLE service_role; SELECT t.act('nobody');
SELECT t.ok('backend can still read the token', (SELECT access_token FROM public.plaid_connections) = 'test-token');

-- Messages
SET ROLE authenticated;
SELECT t.act('customer');
SELECT t.rows('member can post in a channel', format($$INSERT INTO public.messages (user_id, channel, content) VALUES (%L, 'general', 'hi')$$, t.id('customer')), 1);
SELECT t.denied('no messages outside the app channels', format($$INSERT INTO public.messages (user_id, channel, content) VALUES (%L, 'secret', 'hi')$$, t.id('customer')));
SELECT t.act('other');
SELECT t.ok('member can read channel messages', (SELECT count(*) FROM public.messages) = 1);
SELECT t.act('customer');
RESET ROLE;
DELETE FROM public.user_roles WHERE user_id = t.id('customer');
SET ROLE authenticated;
SELECT t.act('customer');
SELECT t.rows('removed author cannot edit old messages', format($$UPDATE public.messages SET content = 'x' WHERE user_id = %L$$, t.id('customer')), 0);
SELECT t.rows('removed author cannot delete old messages', format($$DELETE FROM public.messages WHERE user_id = %L$$, t.id('customer')), 0);
SELECT t.act('removed');
SELECT t.ok('removed account cannot read messages', (SELECT count(*) FROM public.messages) = 0);
SELECT t.denied('removed account cannot post', format($$INSERT INTO public.messages (user_id, channel, content) VALUES (%L, 'general', 'hi')$$, t.id('removed')));
SET ROLE anon; SELECT t.act('nobody');
SELECT t.ok('signed-out visitors read no messages', (SELECT count(*) FROM public.messages) = 0);

-- Avatar listing
RESET ROLE;
INSERT INTO storage.objects (bucket_id, name) VALUES ('avatars', t.id('customer') || '/avatar.png'), ('avatars', t.id('other') || '/avatar.png');
SET ROLE anon; SELECT t.act('nobody');
SELECT t.ok('signed-out visitors cannot list avatars', (SELECT count(*) FROM storage.objects) = 0);
SET ROLE authenticated;
SELECT t.act('customer');
SELECT t.ok('a user lists only their own avatar', (SELECT count(*) FROM storage.objects) = 1);
RESET ROLE;
-- Server-controlled timestamps
RESET ROLE;
INSERT INTO public.user_roles (user_id, role) VALUES (t.id('customer'), 'customer');
INSERT INTO t.ids VALUES ('msg', gen_random_uuid()), ('tsreview', gen_random_uuid()), ('tsreply', gen_random_uuid()), ('tsbiz', gen_random_uuid());
SET ROLE authenticated;
SELECT t.act('customer');
INSERT INTO public.messages (id, user_id, channel, content, created_at, updated_at) VALUES (t.id('msg'), t.id('customer'), 'general', 'old', '2000-01-01', '2000-01-01');
SELECT t.ok('a message cannot be backdated when sent', (SELECT created_at > now() - interval '1 minute' AND updated_at > now() - interval '1 minute' FROM public.messages WHERE id = t.id('msg')));
UPDATE public.messages SET created_at = '2000-01-01', content = 'edited' WHERE id = t.id('msg');
SELECT t.ok('a message cannot be backdated by editing', (SELECT content = 'edited' AND created_at > now() - interval '1 minute' FROM public.messages WHERE id = t.id('msg')));
SELECT t.act('admin');
UPDATE public.messages SET created_at = '2000-01-01' WHERE id = t.id('msg');
SELECT t.ok('an administrator cannot backdate a message either', (SELECT created_at > now() - interval '1 minute' FROM public.messages WHERE id = t.id('msg')));
SELECT t.act('admin');
INSERT INTO public.businesses (id, owner_id, type, name) VALUES (t.id('tsbiz'), t.id('owner'), 'parts_store', 'Clock shop');
SELECT t.act('other');
INSERT INTO public.reviews (id, business_id, user_id, rating, created_at) VALUES (t.id('tsreview'), t.id('tsbiz'), t.id('other'), 4, '2000-01-01');
SELECT t.ok('a review cannot be backdated', (SELECT created_at > now() - interval '1 minute' FROM public.reviews WHERE id = t.id('tsreview')));
SELECT t.act('owner');
INSERT INTO public.review_responses (id, review_id, responder_id, response, created_at) VALUES (t.id('tsreply'), t.id('tsreview'), t.id('owner'), 'ok', '2000-01-01');
UPDATE public.review_responses SET created_at = '2001-01-01' WHERE id = t.id('tsreply');
SELECT t.ok('a reply date cannot be chosen or changed', (SELECT created_at > now() - interval '1 minute' FROM public.review_responses WHERE id = t.id('tsreply')));

-- Administrators and premium placement on their own businesses
SELECT t.act('admin');
INSERT INTO t.ids VALUES ('adminbiz', gen_random_uuid()), ('clientbiz', gen_random_uuid());
SELECT t.denied('admin cannot create an own premium business', format($$INSERT INTO public.businesses (owner_id, type, name, subscription_active) VALUES (%L, 'repair', 'x', true)$$, t.id('admin')), 'business you own');
INSERT INTO public.businesses (id, owner_id, type, name) VALUES (t.id('adminbiz'), t.id('admin'), 'repair', 'Admin shop');
SELECT t.denied('admin cannot award own business premium', format($$UPDATE public.businesses SET subscription_active = true WHERE id = %L$$, t.id('adminbiz')), 'business you own');
INSERT INTO public.businesses (id, owner_id, type, name, subscription_active) VALUES (t.id('clientbiz'), t.id('owner'), 'repair', 'Client shop', true);
SELECT t.denied('admin cannot take over a premium business', format($$UPDATE public.businesses SET owner_id = %L WHERE id = %L$$, t.id('admin'), t.id('clientbiz')), 'business you own');
RESET ROLE;
UPDATE public.businesses SET subscription_active = true WHERE id = t.id('adminbiz');
SET ROLE authenticated;
SELECT t.act('admin');
SELECT t.rows('admin can still edit an own premium business', format($$UPDATE public.businesses SET name = 'Admin shop 2' WHERE id = %L$$, t.id('adminbiz')), 1);
SELECT t.rows('admin can still switch own premium off', format($$UPDATE public.businesses SET subscription_active = false WHERE id = %L$$, t.id('adminbiz')), 1);

-- Business names are text, not markup
SELECT t.act('owner');
SELECT t.denied('a business name cannot contain markup', format($$INSERT INTO public.businesses (owner_id, type, name) VALUES (%L, 'repair', '<img src=x>')$$, t.id('owner')), '23514');

-- Private profile fields
SELECT t.act('admin');
SELECT t.denied('admin cannot read profile locations', $$SELECT location_lat, location_lng FROM public.profiles$$);
SELECT t.ok('admin can still list member names', (SELECT count(*) FROM (SELECT user_id, name FROM public.profiles) p) > 1);
SELECT t.act('owner');
UPDATE public.profiles SET phone = '555-0100' WHERE user_id = t.id('owner');
SELECT t.ok('owner reads own phone through the owner-only path', (SELECT count(*) = 1 AND min(phone) = '555-0100' FROM public.my_profile()));
SELECT t.act('other');
SELECT t.ok('another member gets only their own profile', (SELECT count(*) = 1 AND min(name) = 'other' FROM public.my_profile()));
SET ROLE anon; SELECT t.act('nobody');
SELECT t.denied('signed-out visitors cannot call the profile path', $$SELECT * FROM public.my_profile()$$);

-- Hidden auctions and bidder identities
RESET ROLE;
INSERT INTO t.ids VALUES ('sale', gen_random_uuid()), ('salecar', gen_random_uuid());
INSERT INTO public.auctions (id, creator_id, title, start_time, end_time, status, starting_price)
  VALUES (t.id('sale'), t.id('dealer'), 'sale', now() - interval '1 hour', now() + interval '1 day', 'live', 100);
INSERT INTO public.vehicles (id, auction_id, make, model, year) VALUES (t.id('salecar'), t.id('sale'), 'Ford', 'F150', 2020);
INSERT INTO public.bids (user_id, vehicle_id, amount) VALUES (t.id('customer'), t.id('salecar'), 150);
INSERT INTO public.bids (user_id, vehicle_id, amount) VALUES (t.id('other'), t.id('salecar'), 200);
INSERT INTO public.auction_broadcasts (auction_id, active, viewer_count) VALUES (t.id('sale'), true, 3);
SET ROLE authenticated;
SELECT t.act('dealer');
SELECT t.ok('dealer sees no bidder while the auction runs', (SELECT count(*) FROM public.bids WHERE vehicle_id = t.id('salecar')) = 0);
SELECT t.ok('dealer still sees count and price', (SELECT bid_count = 2 AND current_bid = 200 FROM public.auction_bid_totals WHERE vehicle_id = t.id('salecar')));
SELECT t.act('customer');
SELECT t.ok('a bidder sees only own bid', (SELECT count(*) = 1 AND min(amount) = 150 FROM public.bids WHERE vehicle_id = t.id('salecar')));
SELECT t.act('admin');
SELECT t.ok('admin sees every bid', (SELECT count(*) FROM public.bids WHERE vehicle_id = t.id('salecar')) = 2);
RESET ROLE;
UPDATE public.auctions SET status = 'ended', end_time = now() - interval '1 second' WHERE id = t.id('sale');
SET ROLE authenticated;
SELECT t.act('dealer');
SELECT t.ok('after the end the dealer sees only the winning bid', (SELECT count(*) = 1 AND bool_and(user_id = t.id('other')) FROM public.bids WHERE vehicle_id = t.id('salecar')));
SELECT t.act('dealer2');
SELECT t.ok('an unrelated dealer sees no winner', (SELECT count(*) FROM public.bids WHERE vehicle_id = t.id('salecar')) = 0);
RESET ROLE;
UPDATE public.auctions SET status = 'live', end_time = now() + interval '1 day' WHERE id = t.id('sale');
UPDATE public.user_roles SET role = 'customer' WHERE user_id = t.id('dealer');
SET ROLE authenticated;
SELECT t.act('dealer');
SELECT t.ok('a former host loses the hidden auction and its data',
  (SELECT count(*) FROM public.auctions WHERE id = t.id('sale')) = 0
  AND (SELECT count(*) FROM public.vehicles WHERE id = t.id('salecar')) = 0
  AND (SELECT count(*) FROM public.auction_broadcasts WHERE auction_id = t.id('sale')) = 0
  AND (SELECT count(*) FROM public.auction_bid_totals WHERE vehicle_id = t.id('salecar')) = 0);
SET ROLE anon; SELECT t.act('nobody');
SELECT t.ok('the public sees no broadcast or totals for a hidden auction',
  (SELECT count(*) FROM public.auction_broadcasts) = 0
  AND (SELECT count(*) FROM public.auction_bid_totals WHERE vehicle_id = t.id('salecar')) = 0);
SET ROLE authenticated;
SELECT t.act('admin');
SELECT t.ok('admin still oversees a hidden auction',
  (SELECT count(*) FROM public.auctions WHERE id = t.id('sale')) = 1
  AND (SELECT count(*) FROM public.auction_broadcasts WHERE auction_id = t.id('sale')) = 1);
UPDATE public.user_roles SET role = 'dealer' WHERE user_id = t.id('dealer');
SET ROLE anon; SELECT t.act('nobody');
SELECT t.ok('a restored host''s broadcast and totals are public again',
  (SELECT count(*) FROM public.auction_broadcasts) = 1
  AND (SELECT count(*) FROM public.auction_bid_totals WHERE vehicle_id = t.id('salecar')) = 1);
-- Removed accounts cannot write anywhere
RESET ROLE;
INSERT INTO t.ids VALUES ('gonebiz', gen_random_uuid()), ('gonereview', gen_random_uuid());
INSERT INTO public.businesses (id, owner_id, type, name) VALUES (t.id('gonebiz'), t.id('removed'), 'parts_store', 'Gone');
INSERT INTO public.reviews (id, business_id, user_id, rating) VALUES (t.id('gonereview'), t.id('gonebiz'), t.id('other'), 4);
INSERT INTO public.reviews (business_id, user_id, rating) VALUES (t.id('gonebiz'), t.id('removed'), 3);
SET ROLE authenticated;
SELECT t.act('removed');
SELECT t.rows('removed account cannot rename its profile', format($$UPDATE public.profiles SET name = 'x' WHERE user_id = %L$$, t.id('removed')), 0);
SELECT t.denied('removed account cannot list a business', format($$INSERT INTO public.businesses (owner_id, type, name) VALUES (%L, 'parts_store', 'x')$$, t.id('removed')));
SELECT t.rows('removed account cannot edit its listing', format($$UPDATE public.businesses SET name = 'x' WHERE id = %L$$, t.id('gonebiz')), 0);
SELECT t.rows('removed account cannot delete its listing', format($$DELETE FROM public.businesses WHERE id = %L$$, t.id('gonebiz')), 0);
SELECT t.denied('removed account cannot post a review', format($$INSERT INTO public.reviews (business_id, user_id, rating) VALUES (%L, %L, 1)$$, t.id('tsbiz'), t.id('removed')));
SELECT t.rows('removed account cannot edit its review', format($$UPDATE public.reviews SET rating = 1 WHERE user_id = %L$$, t.id('removed')), 0);
SELECT t.rows('removed account cannot delete its review', format($$DELETE FROM public.reviews WHERE user_id = %L$$, t.id('removed')), 0);
SELECT t.denied('removed account cannot reply to a review', format($$INSERT INTO public.review_responses (review_id, responder_id, response) VALUES (%L, %L, 'x')$$, t.id('gonereview'), t.id('removed')));
SELECT t.denied('removed account cannot upload a picture', format($$INSERT INTO storage.objects (bucket_id, name) VALUES ('avatars', %L)$$, t.id('removed') || '/a.png'));
SET ROLE service_role; SELECT t.act('nobody');
SELECT t.denied('removed account cannot bid', format($$SELECT public.place_bid_atomic(%L, %L, 500)$$, t.id('removed'), t.id('salecar')), 'access has been removed');
SELECT t.ok('a current member can still bid', public.place_bid_atomic(t.id('other'), t.id('salecar'), 500) IS NOT NULL);
SET ROLE authenticated;
SELECT t.act('other');
SELECT t.rows('a current member can still edit their profile', format($$UPDATE public.profiles SET name = 'other' WHERE user_id = %L$$, t.id('other')), 1);
SELECT t.rows('a current member can still upload a picture', format($$INSERT INTO storage.objects (bucket_id, name) VALUES ('avatars', %L)$$, t.id('other') || '/b.png'), 1);
-- Free map categories are administrator-created; existing rows remain usable.
SET ROLE authenticated;
SELECT t.act('owner');
SELECT t.denied('members cannot add free parts stores', format($q$INSERT INTO public.businesses(owner_id,type,name) VALUES (%L,'parts_store','x')$q$,t.id('owner')));
SELECT t.denied('members cannot add free new-parts stores', format($q$INSERT INTO public.businesses(owner_id,type,name) VALUES (%L,'auto_parts_new','x')$q$,t.id('owner')));
SELECT t.denied('members cannot add free used-parts stores', format($q$INSERT INTO public.businesses(owner_id,type,name) VALUES (%L,'auto_parts_used','x')$q$,t.id('owner')));
SELECT t.denied('members cannot add free insurance listings', format($q$INSERT INTO public.businesses(owner_id,type,name) VALUES (%L,'insurance_provider','x')$q$,t.id('owner')));
SELECT t.denied('members cannot convert a paid business into a free listing', format($q$UPDATE public.businesses SET type='insurance_provider' WHERE id=%L$q$,t.id('biz')));
SELECT t.rows('existing free listing owner can still edit details', format($q$UPDATE public.businesses SET name='Clock shop revised' WHERE id=%L$q$,t.id('tsbiz')),1);
SELECT t.denied('existing free listing cannot change into another free category', format($q$UPDATE public.businesses SET type='auto_parts_used' WHERE id=%L$q$,t.id('tsbiz')));
SELECT t.act('admin');
SELECT t.rows('administrator can add each free category', format($q$INSERT INTO public.businesses(owner_id,type,name) SELECT %L, category,'Admin listing' FROM unnest(ARRAY['parts_store','insurance_provider','auto_parts_new','auto_parts_used']) category$q$,t.id('other')),4);
SELECT t.rows('administrator can convert a business to free category', format($q$UPDATE public.businesses SET type='parts_store' WHERE id=%L$q$,t.id('biz')),1);
SET ROLE anon; SELECT t.act('nobody');
SELECT t.ok('administrator-created free listing remains discoverable', (SELECT count(*) FROM public.businesses WHERE name='Admin listing')=4);
RESET ROLE;
\echo ALL AUTHORIZATION TESTS PASSED
