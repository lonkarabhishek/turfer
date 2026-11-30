// Run with: npm run test:live
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LISTING_COPY, listingKey, listingOf, parseHideBody, toVisibility } from "./liveListing";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const M = "aaaaaaaaaaa1";
const T = "ttttttttttt1";

test("where a match or a tournament stands: taken off first, then its host's Private, else public", () => {
  const rows = toVisibility([
    { kind: "match", code: M, listed: true, hidden: true, hidden_at: "2026-11-30T10:00:00+00:00" },
    { kind: "match", code: "aaaaaaaaaaa2", listed: false, hidden: false, hidden_at: null },
    { kind: "match", code: "aaaaaaaaaaa3", listed: null, hidden: false, hidden_at: "2026-11-30T10:00:00+00:00" },
    { kind: "tournament", code: T, listed: false, hidden: true, hidden_at: "not a time" },
    { kind: "game", code: M, listed: true, hidden: true },
    { kind: "match", code: "NOPE", hidden: true },
    { kind: "match", code: 7 },
    null,
    "junk",
  ]);
  assert.equal(rows.size, 4, "a row that is not one is left out");
  assert.deepEqual(listingOf(rows, "match", M), { state: "off", hiddenAt: "2026-11-30T10:00:00+00:00" }, "taken off, whatever its host picked");
  assert.deepEqual(listingOf(rows, "match", "aaaaaaaaaaa2"), { state: "private", hiddenAt: null });
  assert.deepEqual(listingOf(rows, "match", "aaaaaaaaaaa3"), { state: "public", hiddenAt: null }, "no choice: public; a time on a row that is not off is not kept");
  assert.deepEqual(listingOf(rows, "tournament", T), { state: "off", hiddenAt: null }, "off comes before private; a time that is not one is dropped");
  assert.deepEqual(listingOf(rows, "tournament", "ttttttttttt9"), { state: "public", hiddenAt: null }, "no row at all: never chose, public");
  assert.deepEqual(listingOf(rows, "tournament", M), { state: "public", hiddenAt: null }, "a match's row says nothing of a tournament with the same code");
  assert.equal(listingKey("match", M), `match:${M}`);
  assert.equal(toVisibility(null).size + toVisibility("x").size + toVisibility({}).size, 0);
});

test("what the button sends is read back strictly", () => {
  assert.deepEqual(parseHideBody({ kind: "match", code: M, hidden: true, extra: 1 }), { kind: "match", code: M, hidden: true });
  assert.deepEqual(parseHideBody({ kind: "tournament", code: T, hidden: false }), { kind: "tournament", code: T, hidden: false });
  for (const bad of [null, "x", [], {}, { kind: "game", code: M, hidden: true }, { kind: "match", code: "ABCDEFGHIJKL", hidden: true }, { kind: "match", code: `${M}/../x`, hidden: true }, { kind: "match", code: M }, { kind: "match", code: M, hidden: "true" }, { kind: "match", code: M, hidden: 1 }]) {
    assert.equal(parseHideBody(bad), null);
  }
});

test("the admin's button: the site owner only, asks before taking one off, and says what it does", () => {
  const route = read("app/api/admin/live-listing/route.ts");
  const order = ["if (!(await isAdmin()))", "parseHideBody(", "await ownerDb()", 'rpc("admin_live_hide", { p_firebase_token: token, p_kind: body.kind, p_code: body.code, p_hidden: body.hidden })'].map((x) => route.indexOf(x));
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), "the admin check, then the body, then the owner's own call (the database checks the site owner again)");
  assert.doesNotMatch(route, /export async function (GET|PUT|PATCH|DELETE)/, "one method");
  assert.doesNotMatch(route, /live_matches|tournaments"|from\("/, "it touches no table itself");
  const button = read("components/admin/LiveTakeDown.tsx");
  assert.match(button, /if \(busy \|\| \(!off && !window\.confirm\(W\.sure\[kind\]\)\)\) return;/, "taking one off asks first; putting back does not");
  assert.match(button, /body: JSON\.stringify\(\{ kind, code, hidden: !off \}\)/);
  assert.match(button, /if \(!failed\) router\.refresh\(\);/, "then the table is read again");
  const page = read("app/admin/[view]/page.tsx");
  assert.match(page, /\{l\.state !== "private" && <LiveTakeDown kind=\{kind\} code=\{code\} off=\{l\.state === "off"\} \/>\}/, "no button on one its host already made private");
  assert.match(page, /<ListingCell vis=\{vis\} kind="tournament" code=\{t\.code\} why=\{t\.status === "removed" \? LISTING_COPY\.nothing : t\.organiser \? null : LISTING_COPY\.noAccount\} \/>/);
  assert.match(page, /<ListingCell vis=\{vis\} kind="match" code=\{l\.code\} why=\{l\.status !== "live" && l\.status !== "done" \? LISTING_COPY\.nothing : l\.starter \? null : LISTING_COPY\.noAccount\} \/>/);
  assert.match(page, /if \(!vis\.ok\) \{/, "when the standings can't be read it says so and shows no button");
  for (const k of ["match", "tournament"] as const) {
    assert.match(LISTING_COPY.sure[k], /It still opens by its link/);
    assert.match(LISTING_COPY.sure[k], /is not told\.$/);
  }
  assert.match(LISTING_COPY.note, /whatever its host picks; it still opens by its link, and nobody is told\.$/);
  assert.doesNotMatch(JSON.stringify(LISTING_COPY), /\bbook|[—–]/i);
  // The reader and the write are the migration's two owner-only functions.
  const sql = read("supabase/migrations/20261206_live_takedown.sql");
  assert.match(sql, /create or replace function public\.admin_live_hide\(p_firebase_token text, p_kind text, p_code text, p_hidden boolean\)/);
  assert.match(sql, /create or replace function public\.admin_live_visibility\(p_firebase_token text default null\)/);
  assert.match(read("lib/queries/adminLiveListing.ts"), /rpc\("admin_live_visibility", \{ p_firebase_token: token \}\)/);
});
