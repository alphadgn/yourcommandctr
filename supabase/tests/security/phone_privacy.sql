-- Personal phone privacy, before the release lock. Synthetic accounts and numbers only.
\set ON_ERROR_STOP on
SET client_min_messages = notice;

RESET ROLE;
SELECT t.signup(n, 'customer') FROM unnest(ARRAY['founder','staff','member','nophone','shortnum','plainfounder']) n;
UPDATE public.user_roles SET role = 'admin' WHERE user_id IN (t.id('founder'), t.id('staff'));
UPDATE public.profiles SET phone = '+1 (555) 010-0199' WHERE user_id = t.id('member');
UPDATE public.profiles SET phone = '1234' WHERE user_id = t.id('shortnum');

-- Calls the lookup the way the backend function does and checks outcome and value.
CREATE FUNCTION t.phone(label text, actor text, target text, action text, reason text, founder text,
  failed boolean, aal text, mfa_at timestamptz, want text, want_value text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE r record;
BEGIN
  SELECT * INTO r FROM public.member_phone_access(t.id(actor), coalesce(t.id(target), gen_random_uuid()),
    action, reason, t.id(founder), failed, aal, mfa_at);
  PERFORM t.ok(label, r.result_outcome = want AND r.result_value IS NOT DISTINCT FROM want_value);
END $$;
SELECT date_trunc('second', clock_timestamp()) AS fresh \gset

-- App users can reach neither the lookup nor the log, whatever they claim.
SET ROLE anon; SELECT t.act('nobody');
SELECT t.denied('anon cannot call the phone lookup', $$SELECT * FROM public.member_phone_access(gen_random_uuid(), gen_random_uuid(), 'masked', NULL, NULL, false, NULL, NULL)$$);
SELECT t.denied('anon cannot read the phone log', $$SELECT * FROM public.phone_access_audit$$);
SET ROLE authenticated; SELECT t.act('founder');
SELECT t.denied('even the founder cannot call the lookup directly and name a founder', format($q$SELECT * FROM public.member_phone_access(%L, %L, 'reveal', 'account_support', %L, false, 'aal2', now())$q$, t.id('founder'), t.id('member'), t.id('founder')));
SELECT t.denied('admin cannot read the phone log', $$SELECT * FROM public.phone_access_audit$$);
SELECT t.denied('admin cannot forge a log entry', format($q$INSERT INTO public.phone_access_audit (actor_id, target_id, action, outcome) VALUES (%L, %L, 'reveal', 'allowed')$q$, t.id('founder'), t.id('member')));
SELECT t.denied('admin cannot change the log', $$UPDATE public.phone_access_audit SET outcome = 'allowed'$$);
SELECT t.denied('admin cannot delete from the log', $$DELETE FROM public.phone_access_audit$$);

-- Members and owners.
SELECT t.act('member');
SELECT t.ok('member reads own number', (SELECT phone FROM public.my_profile()) = '+1 (555) 010-0199');
SELECT t.rows('member edits own number', format($q$UPDATE public.profiles SET phone = '+1 (555) 010-0199' WHERE user_id = %L$q$, t.id('member')), 1);
SELECT t.act('customer');
SELECT t.ok('ordinary member cannot read another number', NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = t.id('member')));
SELECT t.ok('published app profile load still works before the lock', (SELECT count(*) FROM (SELECT name, business_name, avatar_url, phone FROM public.profiles WHERE user_id = t.id('customer')) q) = 1);
SELECT t.act('staff');
SELECT t.ok('KNOWN until cutover: an admin can still read numbers directly', (SELECT phone FROM public.profiles WHERE user_id = t.id('member')) IS NOT NULL);

SET ROLE service_role; SELECT t.act('nobody');
SELECT t.denied('backend role cannot write the log itself', format($q$INSERT INTO public.phone_access_audit (actor_id, target_id, action, outcome) VALUES (%L, %L, 'reveal', 'allowed')$q$, t.id('founder'), t.id('member')));
SELECT t.denied('backend role cannot change the log', $$UPDATE public.phone_access_audit SET outcome = 'allowed'$$);

-- Ordinary users.
SELECT t.phone('ordinary user gets no last four', 'customer', 'member', 'masked', NULL, 'founder', false, NULL, NULL, 'denied_not_admin');
SELECT t.phone('configured founder id alone is not enough without admin', 'plainfounder', 'member', 'reveal', 'account_support', 'plainfounder', false, 'aal2', :'fresh', 'denied_not_admin');
-- General admins: last four only.
SELECT t.phone('admin sees last four', 'staff', 'member', 'masked', NULL, 'founder', false, NULL, NULL, 'allowed', '0199');
SELECT t.phone('very short entry is not partly shown', 'staff', 'shortnum', 'masked', NULL, 'founder', false, NULL, NULL, 'allowed');
SELECT t.phone('no saved number', 'staff', 'nophone', 'masked', NULL, 'founder', false, NULL, NULL, 'no_number');
SELECT t.phone('own account is refused', 'staff', 'staff', 'masked', NULL, 'founder', false, NULL, NULL, 'denied_own_account');
SELECT t.phone('admin status never makes a founder', 'staff', 'member', 'reveal', 'account_support', NULL, false, 'aal2', :'fresh', 'denied_founder_unconfigured');
SELECT t.phone('another admin cannot reveal', 'staff', 'member', 'reveal', 'account_support', 'founder', false, 'aal2', :'fresh', 'denied_not_founder');
-- Founder checks.
SELECT t.phone('free text reason is refused', 'founder', 'member', 'reveal', 'call 555-010-0199 please', 'founder', false, 'aal2', :'fresh', 'denied_invalid_reason');
SELECT t.phone('missing reason is refused', 'founder', 'member', 'reveal', NULL, 'founder', false, 'aal2', :'fresh', 'denied_invalid_reason');
SELECT t.phone('rejected code is refused and logged', 'founder', 'member', 'reveal', 'account_support', 'founder', true, 'aal2', :'fresh', 'denied_mfa_failed');
SELECT t.phone('password-only sign-in is refused', 'founder', 'member', 'reveal', 'account_support', 'founder', false, 'aal1', NULL, 'denied_mfa_required');
SELECT t.phone('old code is refused', 'founder', 'member', 'reveal', 'account_support', 'founder', false, 'aal2', clock_timestamp() - interval '3 minutes', 'denied_mfa_stale');
SELECT t.phone('future-dated code is refused', 'founder', 'member', 'reveal', 'account_support', 'founder', false, 'aal2', clock_timestamp() + interval '5 minutes', 'denied_mfa_stale');
SELECT t.phone('founder with a fresh code and reason sees the number', 'founder', 'member', 'reveal', 'account_security', 'founder', false, 'aal2', :'fresh', 'allowed', '+1 (555) 010-0199');
SELECT t.phone('the same code cannot be used twice', 'founder', 'member', 'reveal', 'account_security', 'founder', false, 'aal2', :'fresh', 'denied_mfa_reused');
SELECT t.phone('unknown account', 'founder', 'no-such-account', 'reveal', 'account_security', 'founder', false, 'aal2', clock_timestamp(), 'denied_no_target');

-- Revoked privilege takes effect at once.
RESET ROLE;
DELETE FROM public.user_roles WHERE user_id IN (t.id('founder'), t.id('staff'));
SET ROLE service_role;
SELECT t.phone('revoked founder is refused', 'founder', 'member', 'reveal', 'account_support', 'founder', false, 'aal2', clock_timestamp(), 'denied_not_admin');
SELECT t.phone('revoked admin is refused', 'staff', 'member', 'masked', NULL, 'founder', false, NULL, NULL, 'denied_not_admin');
RESET ROLE;
INSERT INTO public.user_roles (user_id, role) VALUES (t.id('founder'), 'admin'), (t.id('staff'), 'admin');

-- The log.
SELECT t.ok('every attempt was logged, refusals included', (SELECT count(*) FROM public.phone_access_audit) = 19);
SELECT t.ok('log holds actor, target, server time and outcome', NOT EXISTS (SELECT 1 FROM public.phone_access_audit WHERE actor_id IS NULL OR target_id IS NULL OR occurred_at IS NULL OR outcome IS NULL));
SELECT t.ok('log never holds a number or typed text', NOT EXISTS (SELECT 1 FROM public.phone_access_audit a WHERE to_jsonb(a)::text ~ '010-0199|5550100199|please'));
SELECT t.ok('log has only the expected fields', (SELECT string_agg(column_name::text, ',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_name = 'phone_access_audit') = 'id,occurred_at,actor_id,target_id,action,reason,outcome,mfa_verified_at');
SELECT t.denied('log entries cannot be rewritten by the table owner', $$UPDATE public.phone_access_audit SET outcome = 'allowed'$$);
SELECT t.denied('log entries cannot be deleted by the table owner', $$DELETE FROM public.phone_access_audit$$);
SELECT t.denied('log cannot be emptied', $$TRUNCATE public.phone_access_audit$$);

-- Fail closed: if the entry cannot be written, nothing comes back.
CREATE FUNCTION t.break_log() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'log unavailable'; END $$;
CREATE TRIGGER broken_log BEFORE INSERT ON public.phone_access_audit FOR EACH ROW EXECUTE FUNCTION t.break_log();
SET ROLE service_role;
SELECT t.denied('no last four without a log entry', format($q$SELECT * FROM public.member_phone_access(%L, %L, 'masked', NULL, NULL, false, NULL, NULL)$q$, t.id('staff'), t.id('member')), 'log unavailable');
SELECT t.denied('no full number without a log entry', format($q$SELECT * FROM public.member_phone_access(%L, %L, 'reveal', 'account_support', %L, false, 'aal2', clock_timestamp())$q$, t.id('founder'), t.id('member'), t.id('founder')), 'log unavailable');
RESET ROLE;
DROP TRIGGER broken_log ON public.phone_access_audit;
\echo ALL PHONE PRIVACY TESTS PASSED
