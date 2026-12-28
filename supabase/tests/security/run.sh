#!/usr/bin/env sh
# Replays the project's migrations into a throwaway local database and runs the
# authorization tests. Never connects to the hosted database.
# Usage: nix shell nixpkgs#postgresql_17 -c sh supabase/tests/security/run.sh [extra.sql ...]
set -eu
# Postgres refuses to run as root, so drop to an unprivileged user when needed.
if [ "$(id -u)" = 0 ]; then
  exec setpriv --reuid=65534 --regid=65534 --clear-groups env HOME=/tmp "PATH=$PATH" sh "$0" "$@"
fi
root=$(cd "$(dirname "$0")/../../.." && pwd)
work=$(mktemp -d)
trap 'pg_ctl -D "$work/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$work"' EXIT
initdb -D "$work/data" -U postgres -A trust >/dev/null
pg_ctl -D "$work/data" -o "-k $work -c listen_addresses=''" -l "$work/log" -w start >/dev/null
run() { psql -X -q -v ON_ERROR_STOP=1 -h "$work" -U postgres -d postgres "$@"; }

run -f "$root/supabase/tests/security/stub.sql"
# Hosted-only extensions are not available locally; their objects are stubbed above.
for f in "$root"/supabase/migrations/*.sql \
         "$root"/drizzle/migrations/0003_*.sql "$root"/drizzle/migrations/000[4-9]_*.sql \
         "$root"/drizzle/migrations/00[1-9][0-9]_*.sql "$@"; do
  [ -f "$f" ] || continue
  sed -e '/^CREATE EXTENSION/d' -e 's/CREATE EXTENSION pg_cron;/NULL;/' "$f" > "$work/next.sql"
  run -1 -f "$work/next.sql" >/dev/null 2>"$work/err" || { echo "migration failed: $f"; cat "$work/err"; exit 1; }
done
suite() { # sql file
  status=0
  run -o /dev/null -f "$1" > "$work/out" 2>&1 || status=$?
  sed -n 's/^psql:[^ ]*: NOTICE: *ok/ok/p; /ERROR\|FAIL\|PASSED/p' "$work/out"
  [ $status = 0 ] || exit $status
}
suite "$root/supabase/tests/security/authorization.sql"
suite "$root/supabase/tests/security/phone_privacy.sql"
suite "$root/supabase/tests/security/location.sql"
suite "$root/supabase/tests/security/account_safety.sql"
suite "$root/supabase/tests/security/security_scan.sql"
. "$root/supabase/tests/security/concurrency.sh"
echo ALL CONCURRENCY TESTS PASSED
# Rehearse the release step that is not applied to the hosted database yet.
run -1 -f "$root/supabase/release/phone_read_lock.sql" >/dev/null
suite "$root/supabase/tests/security/after_phone_lock.sql"
