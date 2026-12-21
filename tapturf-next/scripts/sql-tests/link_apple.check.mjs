// 20270129_link_apple.sql: a phone account adds Apple from the TapTurf app (the site owner, 21 Dec 2026: "confirming
// account with Apple and google is broken when someone logs in through phone and wants to add apple or gmail").
// Builds the same stand-in as account_links.check.mjs (its own setup, read from that file up to its first scenario,
// so the two can't drift), shows the refusal as production had it (an Apple account is 'bad' at the attach step),
// then applies the file twice and checks: Apple is linked end to end and then opens the phone account; Apple with
// email and apple providers (an account made with an email first) is taken too; every other rule still refuses (on
// another account, its own used account, no email, not Google or Apple at all); a user with both keeps the Google
// email first; the file leaves private.email_proven alone (emails stay Google-only). The Google flows are checked by
// account_links.check.mjs run with this file layered on its core file (see the run line).
// Never touches a real database.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/link_apple.check.mjs supabase/migrations
// And the Google flows with this file in place:
//   cat supabase/migrations/20261026_account_links.sql supabase/migrations/20270129_link_apple.sql > /tmp/core.sql
//   PGLITE=... node scripts/sql-tests/account_links.check.mjs supabase/migrations /tmp/core.sql supabase/migrations/20261026_account_links_reads.sql
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const M = path.resolve(process.argv[2] ?? "supabase/migrations");
const src = fs.readFileSync(path.join(here, "account_links.check.mjs"), "utf8");
const cut = src.indexOf("// ── 1. The trigger makes no row");
if (cut < 0) throw new Error("account_links.check.mjs has changed: its first scenario's heading is not there");
const setup = src
  .slice(0, cut)
  .replace(`new URL("./build_account_links_reads.mjs", import.meta.url).pathname`, JSON.stringify(path.join(here, "build_account_links_reads.mjs")));

const scenarios = String.raw`
const APPLE_FILE = fs.readFileSync(${JSON.stringify(path.join(M, "20270129_link_apple.sql"))}, "utf8");
assert.doesNotMatch(APPLE_FILE, /\bdrop\b|\bdelete\b|\btruncate\b/i, "no destructive keywords");
assert.doesNotMatch(APPLE_FILE, /[\u2014\u2013]/, "no em or en dashes");
ok(!APPLE_FILE.includes("\\"), "no backslashes");
const apple = async (id, email, o = {}) => {
  await q("insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data) values ($1, $2, now(), $3)",
    [id, email, JSON.stringify(o.meta ?? { provider: "apple", providers: ["apple"] })]);
  await q("insert into auth.identities (user_id, provider, identity_data) values ($1, 'apple', $2)",
    [id, JSON.stringify(email && !o.noIdentityEmail ? { email, email_verified: true } : { email_verified: true })]);
};
const linkOf = async (uid) => (await one("select private.google_account($1) a", [uid])).a;

// ── Before the file: production's rule. An Apple account is refused at the attach step as 'bad'. ──
const PA = "+919100000001";
const A = (await resolve({ kind: "phone", phone: PA, name: "Asha", create: true })).id;
await apple(U(901), "abc123@privaterelay.appleid.com");
eq((await start(PA, "x1")).r, "ok", "start");
eq((await attach("x1", U(901))).r, "bad", "before the file: Apple is refused (the bug)");
eq((await rpc("account_link_cancel", [KEY, H("x1")])).r, "ok");

// ── The guard: only production's bodies or this file's. ──
const real = (await one("select p.prosrc s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'google_verified_email'")).s;
await db.exec("create or replace function private.google_verified_email(p_auth_uid uuid) returns text language sql stable security definer set search_path = '' as $f$ select null::text $f$");
await assert.rejects(db.exec(APPLE_FILE), /not the body this file expects/, "refuses a body it doesn't know");
passed++;
await q("select 1");
await db.exec("create or replace function private.google_verified_email(p_auth_uid uuid) returns text language sql stable security definer set search_path = '' as $f$" + real + "$f$");
await db.exec(APPLE_FILE);
await db.exec(APPLE_FILE);
ok(true, "applies twice");

// Signatures, settings and grants unchanged (as 20261026_account_links.sql made them).
eq((await q("select p.proname || ' ' || pg_get_function_identity_arguments(p.oid) || ' ' || p.prosecdef::text || ' ' || p.provolatile::text || ' ' || array_to_string(p.proconfig, ',') || ' ' || has_function_privilege('anon', p.oid, 'execute')::text || ' ' || has_function_privilege('authenticated', p.oid, 'execute')::text s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname in ('google_link_problem', 'google_verified_email') order by 1")).map((x) => x.s),
  ['google_link_problem p_auth_uid uuid, p_user_id uuid true s search_path="" false false', 'google_verified_email p_auth_uid uuid true s search_path="" false false'],
  "signatures, security definer, stable, search_path and no grants, as before");

// ── After: the same phone account adds the same Apple account, end to end. ──
eq((await start(PA, "x2")).r, "ok");
eq((await attach("x2", U(901))).r, "ok", "Apple attaches");
let s = await status("x2", "fb-" + PA);
eq([s.state, s.google_email], ["attached", "abc123@privaterelay.appleid.com"], "the confirm step shows Apple's address");
s = await complete("x2", PA);
eq([s.r, s.id, s.google_email], ["ok", A, "abc123@privaterelay.appleid.com"], "linked: the profile has the Apple address");
eq(await count("private.account_google_links", "auth_uid = '" + U(901) + "' and user_id = '" + A + "' and ended_at is null"), 1, "one open link");
eq(await linkOf(U(901)), A, "signing in with Apple now opens the phone account");
eq((await resolve({ kind: "google", uid: U(901), email: "abc123@privaterelay.appleid.com", create: true })).id, A, "account_resolve lands on it too");
eq(await count("public.users", "id = '" + U(901) + "'"), 0, "no second account is made");
ok(!/email_proven/.test(APPLE_FILE.replace(/^--.*$/gm, "")), "emails: private.email_proven is not touched (still Google-confirmed addresses only)");

// An account made with an email first, then Apple (production's account_link_intents 42: provider email, providers email and apple).
const PB = "+919100000002";
const B = (await resolve({ kind: "phone", phone: PB, name: "Ravi", create: true })).id;
await apple(U(902), "ravi@icloud.com", { meta: { provider: "email", providers: ["email", "apple"] } });
eq((await start(PB, "y1")).r, "ok");
eq((await attach("y1", U(902))).r, "ok", "email first, then Apple: taken");
eq((await complete("y1", PB)).r, "ok");
eq(await linkOf(U(902)), B);

// Every other rule still refuses, Apple or not.
const PC = "+919100000003";
const C = (await resolve({ kind: "phone", phone: PC, name: "Kiran", create: true })).id;
eq((await start(PC, "z1")).r, "ok");
eq((await attach("z1", U(901))).r, "other_account", "Apple already on another account");
eq((await leg("z1", "fb-" + PC, "z2")).r, "ok");
await apple(U(903), null);
eq((await attach("z2", U(903))).r, "unverified", "Apple with no email: refused as before");
eq((await leg("z2", "fb-" + PC, "z3")).r, "ok");
await q("insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data) values ($1, 'mail@example.com', now(), $2)", [U(904), JSON.stringify({ provider: "email", providers: ["email"] })]);
eq((await attach("z3", U(904))).r, "bad", "an email-only sign-in is still not Google or Apple");
eq((await leg("z3", "fb-" + PC, "z4")).r, "ok");
await apple(U(905), "used@icloud.com");
await resolve({ kind: "google", uid: U(905), email: "used@icloud.com", name: "Used", create: true });
await q("insert into public.reviews (user_id, rating, comment) values ($1, 5, 'Good')", [U(905)]);
eq((await attach("z4", U(905))).r, "has_account", "Apple with its own used TapTurf account: refused, as Google is");
eq(C !== null, true);

// Google and Apple on one Supabase user: the Google address first.
await google(U(906), "both@gmail.com");
await q("insert into auth.identities (user_id, provider, identity_data, created_at) values ($1, 'apple', $2, now() + interval '1 minute')", [U(906), JSON.stringify({ email: "both@privaterelay.appleid.com", email_verified: true })]);
eq((await one("select private.google_verified_email($1) e", [U(906)])).e, "both@gmail.com", "Google's address first");
eq((await one("select private.google_verified_email($1) e", [U(2)])).e ?? null, null, "a user with no identity: none");

console.log("link_apple: " + passed + " checks passed");
`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "link-apple-"));
const file = path.join(dir, "check.mjs");
fs.writeFileSync(file, setup + scenarios);
try {
  execFileSync(process.execPath, [file, M, path.join(M, "20261026_account_links.sql"), path.join(M, "20261026_account_links_reads.sql")], { stdio: "inherit" });
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
