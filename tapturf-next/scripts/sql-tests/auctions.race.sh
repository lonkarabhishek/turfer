#!/usr/bin/env bash
# Simultaneous bids on a real Postgres (PGlite runs one statement at a time, so
# auctions.check.mjs cannot show this). Applies 20261216_auctions.sql to a
# scratch database and fires bids from many connections at once:
#   1. 40 phones bid the same amount at the same moment: exactly one stands.
#   2. 3 teams race upwards, 60 bids in all: the highest bid on the lot is the
#      largest one the database took, and every bid it took is in the trail.
#   3. the hammer and 20 bids at once: the player is sold once, at a bid that
#      stood, and no bid lands after the sale.
#   4. 12 pages call time on an expired lot at once: it closes once.
# Never run it against a database you care about: it makes its own.
# Run: PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres bash scripts/sql-tests/auctions.race.sh supabase/migrations
set -euo pipefail
M="${1:?the migrations folder}"
DB="auction_race_$$"
P="psql -X -q -v ON_ERROR_STOP=1"
$P -d postgres -c "create database $DB"
trap '$P -d postgres -c "select pg_terminate_backend(pid) from pg_stat_activity where datname = '"'"'$DB'"'"'" >/dev/null; dropdb "$DB"' EXIT
$P -d "$DB" <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;
create schema private;
create table private.app_secrets (name text primary key, value text not null);
insert into private.app_secrets values ('live_write', 'k');
create function private.live_key_ok(p_key text) returns boolean language sql stable security definer set search_path = '' as
  $$ select p_key is not null and p_key = (select s.value from private.app_secrets s where s.name = 'live_write') $$;
SQL
$P -d "$DB" -f "$M/20261216_auctions.sql"
S=$(printf 'ab%.0s' {1..32})
one() { $P -d "$DB" -At -c "$1"; }
act() { one "select public.auction_act('k', 'race00000001', '$S', '$1', '$2'::jsonb) ->> 'r'"; }
SET='{"purse":1000000,"minSquad":1,"maxSquad":30,"basePrice":1000,"steps":[{"upTo":null,"by":100}],"timer":60,"bidTimer":60,"mode":"online","autoSell":false,"autoNext":"off","unit":"points","registration":false,"tournament":null}'
TEAMS='[{"name":"One","color":"#e11d48"},{"name":"Two","color":"#0ea5e9"},{"name":"Three","color":"#16a34a"}]'
one "select public.auction_create('k', 'race00000001', '$S', gen_random_uuid(), jsonb_build_object('name', 'Race', 'settings', '$SET'::jsonb, 'teams', '$TEAMS'::jsonb), repeat('0', 32)) ->> 'r'" >/dev/null
act players_add '{"players":[{"name":"P1"},{"name":"P2"},{"name":"P3"},{"name":"P4"}]}' >/dev/null
act start '{}' >/dev/null
T1=$(one "select token from private.auction_teams where code = 'race00000001' and id = 1")
T2=$(one "select token from private.auction_teams where code = 'race00000001' and id = 2")
T3=$(one "select token from private.auction_teams where code = 'race00000001' and id = 3")
OUT=$(mktemp -d)
fail() { echo "FAIL: $1"; exit 1; }

# 1. The same amount from 40 connections at once.
act open '{"player":1}' >/dev/null
for i in $(seq 1 40); do
  tok=$T1; [ $((i % 2)) -eq 0 ] && tok=$T2
  one "select public.auction_bid('k', 'race00000001', '$tok', 1, 1000) ->> 'r'" > "$OUT/a$i" &
done
wait
OKS=$(cat "$OUT"/a* | grep -c '^ok$' || true)
LOWS=$(cat "$OUT"/a* | grep -c -E '^(low|leader)$' || true)
[ "$OKS" = "1" ] || fail "same amount from 40 phones: $OKS stood, expected 1"
[ "$LOWS" = "39" ] || fail "the other 39 should be refused as low (or leader), got $LOWS"
[ "$(one "select count(*) from private.auction_events where code = 'race00000001' and k = 'bid' and lot = 1")" = "1" ] || fail "one bid line in the trail"
echo "1. same amount from 40 phones at once: 1 stood, 39 refused"
act sold '{"player":1}' >/dev/null

# 2. Three teams racing upwards.
act open '{"player":2}' >/dev/null
for i in $(seq 1 60); do
  case $((i % 3)) in 0) tok=$T1 ;; 1) tok=$T2 ;; *) tok=$T3 ;; esac
  amt=$((1000 + (RANDOM % 30) * 100))
  ( r=$(one "select public.auction_bid('k', 'race00000001', '$tok', 2, $amt) ->> 'r'"); echo "$r $amt" > "$OUT/b$i" ) &
done
wait
TOOK=$(cat "$OUT"/b* | grep -c '^ok ' || true)
MAXOK=$(cat "$OUT"/b* | grep '^ok ' | awk '{print $2}' | sort -n | tail -1)
LOT=$(one "select lot_bid from private.auctions where code = 'race00000001'")
LINES=$(one "select count(*) from private.auction_events where code = 'race00000001' and k = 'bid' and lot = 2")
[ "$LOT" = "$MAXOK" ] || fail "the highest bid on the lot ($LOT) is not the largest bid taken ($MAXOK)"
[ "$LINES" = "$TOOK" ] || fail "$TOOK bids taken but $LINES in the trail"
[ "$(one "select count(*) from (select amount, lag(amount) over (order by id) as prev from private.auction_events where code = 'race00000001' and k = 'bid' and lot = 2) x where prev is not null and amount < prev + 100")" = "0" ] || fail "a bid in the trail is not a full step over the one before"
[ "$(one "select count(*) from (select team, lag(team) over (order by id) as prev from private.auction_events where code = 'race00000001' and k = 'bid' and lot = 2) x where team = prev")" = "0" ] || fail "a team outbid itself"
echo "2. 60 racing bids: $TOOK stood, each a full step over the last, highest $LOT"
act sold '{"player":2}' >/dev/null

# 3. The hammer against 20 bids.
act open '{"player":3}' >/dev/null
one "select public.auction_bid('k', 'race00000001', '$T1', 3, 1000) ->> 'r'" >/dev/null
for i in $(seq 1 20); do
  tok=$T2; [ $((i % 2)) -eq 0 ] && tok=$T3
  ( r=$(one "select public.auction_bid('k', 'race00000001', '$tok', 3, $((1000 + i * 100))) ->> 'r'"); echo "$r $((1000 + i * 100))" > "$OUT/c$i" ) &
  [ "$i" = "10" ] && ( act sold '{"player":3}' > "$OUT/hammer" ) &
done
wait
[ "$(cat "$OUT/hammer")" = "ok" ] || fail "the hammer did not fall: $(cat "$OUT/hammer")"
PRICE=$(one "select price from private.auction_players where code = 'race00000001' and id = 3")
LASTBID=$(one "select amount from private.auction_events where code = 'race00000001' and k = 'bid' and lot = 3 order by id desc limit 1")
[ "$PRICE" = "$LASTBID" ] || fail "sold at $PRICE but the last bid taken was $LASTBID"
[ "$(one "select count(*) from private.auction_events where code = 'race00000001' and k = 'sold' and lot = 3")" = "1" ] || fail "sold more than once"
[ "$(one "select count(*) from private.auction_events b, private.auction_events s where b.code = 'race00000001' and s.code = b.code and b.k = 'bid' and b.lot = 3 and s.k = 'sold' and s.lot = 3 and b.id > s.id")" = "0" ] || fail "a bid landed after the sale"
echo "3. the hammer against 20 bids: sold once at $PRICE, the last bid that stood; $(cat "$OUT"/c* | grep -c '^closed ' || true) bids after it refused"

# 4. Twelve pages call time at once.
one "select public.auction_act('k', 'race00000001', '$S', 'settings', jsonb_build_object('name', 'Race', 'settings', '$SET'::jsonb || '{\"autoSell\":true}'::jsonb)) ->> 'r'" >/dev/null
act open '{"player":4}' >/dev/null
one "select public.auction_bid('k', 'race00000001', '$T2', 4, 1000) ->> 'r'" >/dev/null
one "update private.auctions set lot_ends_at = now() - interval '1 second' where code = 'race00000001'"
for i in $(seq 1 12); do one "select public.auction_settle('k', 'race00000001') ->> 'r'" > "$OUT/d$i" & done
wait
[ "$(cat "$OUT"/d* | grep -c '^ok$' || true)" = "1" ] || fail "time called once should close once"
[ "$(one "select count(*) from private.auction_events where code = 'race00000001' and k = 'sold' and lot = 4")" = "1" ] || fail "the clock sold it more than once"
echo "4. 12 pages calling time at once: closed once"

# The money always adds up: nobody spent more than their purse, and every sold player has one team.
[ "$(one "select count(*) from private.auction_teams t where t.code = 'race00000001' and private.auction_left(t.code, t.id) < 0")" = "0" ] || fail "a purse went under zero"
[ "$(one "select count(*) from private.auction_players where code = 'race00000001' and status = 'sold'")" = "4" ] || fail "four players should be sold"
echo "auctions.race: all four passed"
