#!/usr/bin/env sh
# Dealer edits racing bids, using two real sessions. Sourced by run.sh after
# authorization.sql, against the same throwaway local database.
dealer="SET ROLE authenticated; SELECT t.act('dealer');"
# $1 = seconds until the start time
new_auction() {
  run -At <<SQL
WITH a AS (INSERT INTO public.auctions (creator_id, title, start_time, end_time, status, starting_price)
  VALUES (t.id('dealer'), 'race', clock_timestamp() + interval '$1 seconds', now() + interval '1 day', 'upcoming', 100) RETURNING id),
v AS (INSERT INTO public.vehicles (auction_id, make, model, year) SELECT id, 'a', 'b', 2020 FROM a RETURNING id)
SELECT a.id || ' ' || v.id FROM a, v;
SQL
}
check() { # label, sql returning a boolean
  [ "$(run -At -c "SELECT ($2)")" = t ] || { echo "FAIL: $1"; exit 1; }
  echo "ok  $1"
}
bid() { echo "SET ROLE service_role; SELECT public.place_bid_atomic(t.id('customer'), '$1', 150);"; }
run -o /dev/null -c "INSERT INTO public.user_roles (user_id, role) SELECT t.id('customer'), 'customer' WHERE NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = t.id('customer'))"

# 1. A bid is in flight (auction row locked) while the dealer edits: the edit waits, then is refused.
set -- $(new_auction 3600); a=$1 v=$2
run -o /dev/null <<SQL &
BEGIN;
SELECT 1 FROM public.auctions WHERE id = '$a' FOR UPDATE;
INSERT INTO public.bids (user_id, vehicle_id, amount) VALUES (t.id('customer'), '$v', 150);
SELECT pg_sleep(2);
COMMIT;
SQL
sleep 0.7
out=$(run -c "$dealer UPDATE public.auctions SET starting_price = 1 WHERE id = '$a'" 2>&1) && { echo "FAIL: price changed during a bid"; exit 1; }
wait
case $out in *"received a bid"*) echo "ok  price edit waits for an in-flight bid and is refused";; *) echo "FAIL: $out"; exit 1;; esac
check "price unchanged after the race" "(SELECT starting_price FROM public.auctions WHERE id = '$a') = 100"

# 2. The dealer's edit holds the lock as the old start time passes: the bid waits and sees the new schedule.
set -- $(new_auction 2); a=$1 v=$2
run -o /dev/null <<SQL &
BEGIN; $dealer
UPDATE public.auctions SET start_time = clock_timestamp() + interval '1 hour' WHERE id = '$a';
SELECT pg_sleep(3);
COMMIT;
SQL
sleep 2.4
out=$(run -c "$(bid "$v")" 2>&1) && { echo "FAIL: bid accepted on the old schedule"; exit 1; }
wait
case $out in *"not currently live"*) echo "ok  bid waits for an in-flight reschedule and is refused";; *) echo "FAIL: $out"; exit 1;; esac

# 3. The dealer's transaction began before the start but acts after it: refused.
set -- $(new_auction 1); a=$1
out=$(run -c "BEGIN; $dealer SELECT pg_sleep(1.5); UPDATE public.auctions SET starting_price = 1 WHERE id = '$a'; COMMIT;" 2>&1) && { echo "FAIL: edited after start"; exit 1; }
case $out in *"has started"*) echo "ok  an edit cannot use a stale clock after the start";; *) echo "FAIL: $out"; exit 1;; esac

# 4. Removing the vehicle while the first bid is being placed must not erase that bid.
set -- $(new_auction 2); a=$1 v=$2
run -o /dev/null <<SQL &
SELECT pg_sleep(2.3);
BEGIN; $(bid "$v")
SELECT pg_sleep(2);
COMMIT;
SQL
out=$(run -c "BEGIN; $dealer SELECT pg_sleep(3); DELETE FROM public.vehicles WHERE id = '$v'; COMMIT;" 2>&1) && { wait; echo "DELETE output: $out"; }
wait
check "the bid survives a concurrent vehicle removal" "EXISTS (SELECT 1 FROM public.bids WHERE vehicle_id = '$v')"

# Two reveal requests with the same authenticator code: only one gets the number.
stamp=$(run -At -c "SELECT date_trunc('second', clock_timestamp())")
reveal="SELECT result_outcome FROM public.member_phone_access(t.id('founder'), t.id('member'), 'reveal', 'account_support', t.id('founder'), false, 'aal2', '$stamp')"
run -o /dev/null <<SQL &
BEGIN;
SET LOCAL ROLE service_role;
$reveal;
SELECT pg_sleep(2);
COMMIT;
SQL
sleep 0.7
second=$(run -At -c "SET ROLE service_role" -c "$reveal")
wait
[ "$second" = denied_mfa_reused ] || { echo "FAIL: simultaneous reveal with one code ($second)"; exit 1; }
echo "ok  one code reveals once, also for simultaneous requests"
