// Applies 20261025_claims_account.sql's public._caller_key and then 20270107_apple_sign_in.sql (twice) to an in-memory
// Postgres (PGlite) with a stand-in auth.jwt(), and checks Sign in with Apple's rule: the file's rules; that it refuses
// to run without the function or over a body it does not know; that a Google session counts exactly as before, an
// Apple session now counts the same way (keyed by its email), and that neither counts without amr oauth or an email,
// nor an email and password session, nor anything else. Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/apple_sign_in.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: apple_sign_in.check.mjs <supabase/migrations>");
const OLD = fs.readFileSync(`${M}/20261025_claims_account.sql`, "utf8");
const FILE = fs.readFileSync(`${M}/20270107_apple_sign_in.sql`, "utf8");
const grab = (t) => {
  const i = t.indexOf("create or replace function public._caller_key(p_token text)");
  return t.slice(i, t.indexOf("$$;", t.indexOf("as $$", i) + 5) + 3);
};
let passed = 0;
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };

const code = FILE.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(FILE, /drop|delete|truncate/i, "none of the destructive words");
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash anywhere");
assert.doesNotMatch(FILE, /[—–]/, "no em or en dashes");
assert.match(FILE, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /insert into|create table|create (unique )?index|alter table|create trigger|\bupdate\s/i, "no table, index, row or trigger");
assert.deepEqual([...FILE.matchAll(/create or replace function ([a-z_.]+)/g)].map((m) => m[1]), ["public._caller_key"], "one function, made again");
passed += 6;

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(`
create role anon; create role authenticated;
create schema private; create schema auth;
create table auth.claims (j jsonb);
insert into auth.claims values ('{}');
create function auth.jwt() returns jsonb language sql stable as $$ select j from auth.claims limit 1 $$;
create function private.tapturf_token(p jsonb) returns boolean language sql as $$ select false $$;
create function private.token_claims(p text) returns jsonb language sql as $$ select '{}'::jsonb $$;
create function public._phone10(p text) returns text language sql as $$ select right(p, 10) $$;
`);
await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /apply 20261025_claims_account.sql first/, "without the function it stops");
await db.exec("rollback");
passed++;
await db.exec(`create function public._caller_key(p_token text) returns text language sql as $$ select null::text $$;`);
await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /not the body this file expects/, "over a body it doesn't know it stops");
await db.exec("rollback");
passed++;
await db.exec(grab(OLD));
const key = async (claims) => {
  await q(`update auth.claims set j = $1::jsonb`, [JSON.stringify(claims)]);
  return (await q(`select public._caller_key(null) as k`))[0].k;
};
const GOOGLE = { email: "Asha@Example.com", app_metadata: { providers: ["google"] }, amr: [{ method: "oauth", timestamp: 1 }] };
const APPLE = { email: "x1y2@privaterelay.appleid.com", app_metadata: { providers: ["apple"] }, amr: [{ method: "oauth", timestamp: 1 }] };
eq(await key(GOOGLE), "e:asha@example.com", "before the file: a Google session counts");
eq(await key(APPLE), null, "before the file: an Apple session does not");
await db.exec(`begin; ${FILE}; commit;`);
await db.exec(`begin; ${FILE}; commit;`); // safe to run again
eq(await key(GOOGLE), "e:asha@example.com", "a Google session counts exactly as before");
eq(await key(APPLE), "e:x1y2@privaterelay.appleid.com", "an Apple session now counts, keyed by its email");
eq(await key({ ...APPLE, app_metadata: { providers: ["email", "apple"] } }), "e:x1y2@privaterelay.appleid.com", "Apple added to an email account counts when this session came from it");
eq(await key({ ...APPLE, amr: [{ method: "password", timestamp: 1 }] }), null, "not this session's Apple sign-in: refused");
eq(await key({ ...GOOGLE, amr: [{ method: "password", timestamp: 1 }] }), null, "an email and password session on a Google account: refused, as before");
eq(await key({ ...APPLE, email: "" }), null, "no email: refused");
eq(await key({ ...APPLE, app_metadata: { providers: ["email"] } }), null, "email only: refused");
eq(await key({ ...APPLE, app_metadata: { providers: ["github"] } }), null, "another provider: refused");
eq(await key({}), null, "no session: nothing");
const [{ can }] = await q(`select has_function_privilege('anon', 'public._caller_key(text)', 'execute') as can`);
eq(can, false, "nobody may call it directly");
console.log(`apple_sign_in.check: ${passed} checks passed`);
