import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DRAFT_FOR_MS, DRAFT_KEY, SIGN_IN_COPY, readDraft, writeDraft, type Draft } from "./draft";
import { DEFAULT_TOURNAMENT_POINTS } from "./types";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const FORM: Draft = {
  name: "Sunday Box League",
  kind: "playoffs",
  legs: 1,
  playoffs: "semis",
  triFinal: true,
  series: 3,
  teams: [
    { name: "Titans", short: "TIT" },
    { name: "Strikers", short: "" },
    { name: "", short: "" },
    { name: "Kings", short: "KNG" },
  ],
  overs: 6,
  points: DEFAULT_TOURNAMENT_POINTS,
  venue: { id: "0b6c9a52-6f2b-4d0e-9a53-3a5d8c1e2f11", slug: "kings-turf-arena-nashik", name: "Kings Turf Arena", area: "Gangapur Road" },
  starts: "2026-12-05",
  ends: "",
};
const NOW = Date.UTC(2026, 10, 29, 6, 0, 0);

test("what was filled in comes back whole after the trip to sign in", () => {
  assert.equal(DRAFT_KEY, "tapturf_tournament_draft_v1");
  assert.deepEqual(readDraft(writeDraft(FORM, NOW), NOW + 60_000), FORM);
  // No venue, no dates, a half-typed form: still a draft.
  const bare: Draft = { ...FORM, name: "", venue: null, starts: "", ends: "", teams: [{ name: "", short: "" }, { name: "", short: "" }] };
  assert.deepEqual(readDraft(writeDraft(bare, NOW), NOW), bare);
  // The form's own largest points.
  const big: Draft = { ...FORM, points: { win: 99, tie: 0, nr: 50, loss: 0 } };
  assert.deepEqual(readDraft(writeDraft(big, NOW), NOW), big);
  // Public or Private, kept across the trip so a pick of Private is not lost (lib/live/visibility.ts).
  for (const listed of [true, false]) assert.deepEqual(readDraft(writeDraft({ ...FORM, listed }, NOW), NOW), { ...FORM, listed });
  assert.equal(Object.hasOwn(readDraft(writeDraft(FORM, NOW), NOW)!, "listed"), false);
});

test("a draft lasts 30 minutes and never comes from the future", () => {
  const raw = writeDraft(FORM, NOW);
  assert.ok(readDraft(raw, NOW + DRAFT_FOR_MS));
  assert.equal(readDraft(raw, NOW + DRAFT_FOR_MS + 1), null);
  assert.equal(readDraft(raw, NOW - 61_000), null);
  assert.equal(DRAFT_FOR_MS, 30 * 60_000);
});

test("a draft that does not read whole is no draft", () => {
  assert.equal(readDraft(null, NOW), null);
  assert.equal(readDraft("", NOW), null);
  assert.equal(readDraft("{", NOW), null);
  assert.equal(readDraft("[]", NOW), null);
  assert.equal(readDraft(JSON.stringify({ v: 2, at: NOW, form: FORM }), NOW), null);
  assert.equal(readDraft(JSON.stringify({ v: 1, at: "now", form: FORM }), NOW), null);
  const bad = (change: Record<string, unknown>) => readDraft(JSON.stringify({ v: 1, at: NOW, form: { ...FORM, ...change } }), NOW);
  assert.equal(bad({ kind: "knockout" }), null);
  assert.equal(bad({ listed: "private" }), null);
  assert.equal(bad({ legs: 5 }), null);
  assert.equal(bad({ playoffs: "quarters" }), null);
  assert.equal(bad({ awards: "all" }), null);
  // The awards picked are kept across the trip; ones it does not know are left out.
  assert.deepEqual(readDraft(writeDraft({ ...FORM, awards: ["fielder", "match"] }, NOW), NOW)!.awards, ["match", "fielder"]);
  assert.deepEqual(readDraft(JSON.stringify({ v: 1, at: NOW, form: { ...FORM, awards: ["match", "trophy"] } }), NOW)!.awards, ["match"]);
  assert.equal(Object.hasOwn(readDraft(writeDraft(FORM, NOW), NOW)!, "awards"), false);
  assert.equal(bad({ playoffs: "none" }), null);
  assert.equal(bad({ triFinal: "yes" }), null);
  assert.equal(bad({ series: 10 }), null);
  assert.equal(bad({ overs: 0 }), null);
  assert.equal(bad({ overs: 6.5 }), null);
  assert.equal(bad({ points: { win: 2, tie: 1, nr: 1 } }), null);
  assert.equal(bad({ points: { win: 100, tie: 1, nr: 1, loss: 0 } }), null);
  assert.equal(bad({ venue: { id: "x" } }), null);
  assert.equal(bad({ venue: { id: "x", name: "Kings", slug: 5, area: null } }), null);
  assert.equal(bad({ starts: "5 Dec" }), null);
  assert.equal(bad({ teams: [{ name: "Solo", short: "" }] }), null);
  assert.equal(bad({ teams: Array.from({ length: 17 }, () => ({ name: "", short: "" })) }), null);
  assert.equal(bad({ teams: [{ name: "A" }, { name: "B", short: "" }] }), null);
  assert.equal(bad({ name: "x".repeat(500) }), null);
  assert.equal(readDraft(`${writeDraft(FORM, NOW)}${" ".repeat(20_000)}`, NOW), null);
  // Nothing but the form is kept: no secret, no account.
  assert.deepEqual(Object.keys(JSON.parse(writeDraft(FORM, NOW)) as object).sort(), ["at", "form", "v"]);
  assert.doesNotMatch(writeDraft(FORM, NOW), /secret|acct|token/);
});

test("the words about signing in never say book and never hurry anyone", () => {
  const words = Object.values(SIGN_IN_COPY).join(" ");
  assert.doesNotMatch(words, /book|hurry|now!|only \d/i);
  assert.equal(SIGN_IN_COPY.button, "Sign in to create");
  assert.equal(SIGN_IN_COPY.goLive, "Sign in to go live");
});

test("starting a tournament takes a sign-in: the route refuses anyone else before anything is made", () => {
  const route = read("app/api/tournament/route.ts");
  const post = route.slice(route.indexOf("export async function POST"));
  const noToken = post.indexOf('if (!bearerToken(req)) return reply({ error: "login" }, 401);');
  const signer = post.indexOf("const signer = await liveSigner(req);");
  const refused = post.indexOf('if (!("ok" in signer)) return reply({ error: "unavailable" in signer ? "unavailable" : "login" }, "unavailable" in signer ? 503 : 401);');
  const limit = post.indexOf("limits.create(ip)");
  const body = post.indexOf("readLiveBody(req");
  const made = post.indexOf("await createTournament(");
  for (const [name, at] of Object.entries({ noToken, signer, refused, limit, body, made })) assert.ok(at > 0, name);
  // No sign-in sent: refused before it counts against the network; a sign-in is checked before the body is read or anything made.
  assert.ok(noToken < limit && limit < signer && signer < refused && refused < body && body < made);
  // One check, used for the game's rule and for keeping it with the account.
  assert.equal(post.split("liveSigner(req)").length - 1, 1);
  assert.match(post, /claimTournament\(made\.code, input\.ok\.secret, signer\.ok\.userId\)/);
});

test("each of the three places that start one sends a signed-out organiser to sign in", () => {
  const create = read("components/tournament/TournamentCreate.tsx");
  assert.match(create, /if \(!\(await signedInNow\(\)\)\) \{\s+setBusy\(false\);\s+return signInFirst\(\);\s+\}\s+const res = await createTournament\(body\);/);
  assert.match(create, /if \(res\.status === 401\) return signInFirst\(\);/);
  assert.match(create, /sessionStorage\.setItem\(DRAFT_KEY, writeDraft\(/);
  assert.match(create, /readDraft\(sessionStorage\.getItem\(DRAFT_KEY\), Date\.now\(\)\)/);
  assert.match(create, /\{signedOut \? SIGN_IN_COPY\.button : "Create and get the link"\}/);
  assert.match(create, /const signedOut = settled && !user;/, "never said while the sign-in is still being read");
  assert.doesNotMatch(create, /No sign-up needed/);
  const live = read("components/tournament/GoLive.tsx");
  assert.match(live, /if \(!\(await signedInNow\(\)\)\) \{\s+setBusy\(false\);\s+trackTool\("tool_action", tool, \{ action: "go_live_sign_in" \}\);\s+return login\(\);\s+\}\s+const res = await createTournament\(/);
  assert.match(live, /\{settled && !user \? SIGN_IN_COPY\.goLive : "Go live: share a link"\}/);
  // A turf session's live link: the server's 401 is its "login" state, and it goes on by itself after the sign-in.
  const sync = read("components/tools/session/useSessionSync.ts");
  assert.match(sync, /if \(r\.status === 401\) return setError\(s\.id, "login"\);/);
  assert.match(read("components/tools/session/SessionHub.tsx"), /fromGame \? "Log in again to show this on the game page\." : "Log in to share a live link\. Your session stays on this phone\."/);
  // Managing one never took a sign-in and still doesn't: a change goes with the secret alone.
  assert.match(read("components/tournament/api.ts"), /changeTournament\(code: string, secret: string, op: Op\) \{\s+return call<PatchResponse>\(`\/api\/tournament\/\$\{code\}`, \{ method: "PATCH", body: JSON\.stringify\(\{ secret, \.\.\.op \}\) \}\);/);
});

test("the privacy page says a sign-in is needed to start one", () => {
  const page = read("app/privacy/page.tsx").replace(/\s+/g, " ");
  assert.match(page, /From 29 November 2026 you need to be signed in to start one \(or to share a turf session&rsquo;s live link\), and it is kept with your account so you can manage it from another phone; one started before then without signing in still works from the phone that set it up\./);
  assert.doesNotMatch(page, /No login is needed to run one/);
  assert.match(read("lib/policy.ts"), /export const PRIVACY_UPDATED = "2026-12-03";/);
});
