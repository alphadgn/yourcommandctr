-- Reports, blocks, word filter and account erasure. Runs after authorization.sql (uses its helpers).
\set ON_ERROR_STOP on
SET client_min_messages = notice;

RESET ROLE;
SELECT t.signup(n, 'customer') FROM (VALUES ('acct_leaver'), ('acct_bystander')) v(n);
INSERT INTO t.ids VALUES ('acct_lmsg', gen_random_uuid()), ('acct_bmsg', gen_random_uuid()), ('acct_lbiz', gen_random_uuid()),
  ('acct_sale', gen_random_uuid()), ('acct_car', gen_random_uuid());
INSERT INTO public.messages (id, user_id, channel, content) VALUES
  (t.id('acct_lmsg'), t.id('acct_leaver'), 'general', 'hello from leaver'),
  (t.id('acct_bmsg'), t.id('acct_bystander'), 'general', 'hello from bystander');

SET ROLE authenticated;
SELECT t.act('acct_bystander');
SELECT t.rows('member can report a post', format($$INSERT INTO public.content_reports (target_type, target_id, reason) VALUES ('message', %L, 'harassment')$$, t.id('acct_lmsg')), 1);
SELECT t.ok('author and text come from the post', (SELECT reported_user_id = t.id('acct_leaver') AND content_snapshot = 'hello from leaver' FROM public.content_reports WHERE target_id = t.id('acct_lmsg')));
SELECT t.denied('reporter cannot choose the reported member', format($$INSERT INTO public.content_reports (target_type, target_id, reason, reported_user_id) VALUES ('message', %L, 'other', %L)$$, t.id('acct_lmsg'), t.id('dealer')));
SELECT t.denied('own post cannot be reported', format($$INSERT INTO public.content_reports (target_type, target_id, reason) VALUES ('message', %L, 'other')$$, t.id('acct_bmsg')), 'your own post');
SELECT t.rows('reporter cannot close a report', $$UPDATE public.content_reports SET status = 'dismissed'$$, 0);
SELECT t.rows('member can block', format($$INSERT INTO public.user_blocks (blocked_id) VALUES (%L)$$, t.id('acct_leaver')), 1);
SELECT t.denied('cannot block on behalf of another', format($$INSERT INTO public.user_blocks (blocker_id, blocked_id) VALUES (%L, %L)$$, t.id('dealer'), t.id('acct_leaver')));
SELECT t.denied('slurs and explicit words are refused', format($$INSERT INTO public.messages (user_id, channel, content) VALUES (%L, 'general', 'what the FUCK')$$, t.id('acct_bystander')), 'not allowed');
SELECT t.rows('mechanic wording is allowed', format($$INSERT INTO public.messages (user_id, channel, content) VALUES (%L, 'general', 'Retard the ignition timing; flame retardant; Scunthorpe')$$, t.id('acct_bystander')), 1);
SELECT t.denied('member cannot erase accounts directly', format($$SELECT public.erase_account(%L)$$, t.id('acct_leaver')));
SELECT t.act('acct_leaver');
SELECT t.ok('a block list is private', (SELECT count(*) FROM public.user_blocks) = 0);
SELECT t.ok('others cannot read the report', (SELECT count(*) FROM public.content_reports) = 0);
SELECT t.act('admin');
SELECT t.ok('admin sees and is notified of the report', (SELECT count(*) FROM public.content_reports) = 1
  AND (SELECT count(*) FROM public.notifications WHERE user_id = t.id('admin') AND content LIKE '%reported a post%') = 1);
SELECT t.rows('admin can close a report', $$UPDATE public.content_reports SET status = 'dismissed'$$, 1);
SELECT t.ok('closing is stamped', (SELECT resolved_by = t.id('admin') AND resolved_at IS NOT NULL FROM public.content_reports));

RESET ROLE;
SELECT t.act('nobody');
INSERT INTO public.businesses (id, owner_id, type, name) VALUES (t.id('acct_lbiz'), t.id('acct_leaver'), 'dealer', 'Leaver Lot');
INSERT INTO public.reviews (business_id, user_id, rating, comment) VALUES (t.id('acct_lbiz'), t.id('acct_bystander'), 5, 'fine');
INSERT INTO public.auctions (id, creator_id, title, start_time, end_time, status, starting_price)
  VALUES (t.id('acct_sale'), t.id('dealer'), 'Open sale', now() - interval '1 hour', now() + interval '1 hour', 'live', 100);
INSERT INTO public.vehicles (id, auction_id, make, model, year) VALUES (t.id('acct_car'), t.id('acct_sale'), 'Ford', 'F150', 2020);
INSERT INTO public.bids (user_id, vehicle_id, amount) VALUES (t.id('acct_leaver'), t.id('acct_car'), 200);

SET ROLE service_role;
SELECT t.denied('leading bidder cannot be erased mid-auction', format($$SELECT public.erase_account(%L)$$, t.id('acct_leaver')), 'highest bid');
SELECT t.denied('administrator cannot be erased', format($$SELECT public.erase_account(%L)$$, t.id('admin')), 'Administrator');
RESET ROLE;
UPDATE public.auctions SET status = 'ended' WHERE id = t.id('acct_sale');
SET ROLE service_role;
SELECT public.erase_account(t.id('acct_leaver'));
RESET ROLE;
SELECT t.ok('personal data is removed', NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = t.id('acct_leaver'))
  AND NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = t.id('acct_leaver'))
  AND NOT EXISTS (SELECT 1 FROM public.messages WHERE user_id = t.id('acct_leaver'))
  AND NOT EXISTS (SELECT 1 FROM public.businesses WHERE owner_id = t.id('acct_leaver'))
  AND NOT EXISTS (SELECT 1 FROM public.reviews WHERE business_id = t.id('acct_lbiz'))
  AND NOT EXISTS (SELECT 1 FROM public.user_blocks WHERE blocked_id = t.id('acct_leaver')));
SELECT t.ok('bid history is kept', (SELECT count(*) FROM public.bids WHERE user_id = t.id('acct_leaver')) = 1);
SELECT t.ok('other members are untouched', EXISTS (SELECT 1 FROM public.messages WHERE id = t.id('acct_bmsg'))
  AND EXISTS (SELECT 1 FROM public.profiles WHERE user_id = t.id('acct_bystander')));
