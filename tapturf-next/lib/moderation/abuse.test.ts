import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { ABUSE_MESSAGE, ABUSE_PAIRS, ABUSE_WORDS, abuseHit, abuseIn, abuseProblem, abuseTokens, abuseWords } from "./abuse";

const CASES = JSON.parse(fs.readFileSync(path.join(process.cwd(), "lib/moderation/abuse.cases.json"), "utf8")) as { cases: { text: string; hit: string | null }[] };

test("every shared case reads as the cases file says (the SQL check runs the same file)", () => {
  for (const c of CASES.cases) assert.equal(abuseHit(c.text), c.hit, JSON.stringify(c.text));
});

test("names, places and cricket words that look close pass", () => {
  // "Shital Kings" is a real team on TapTurf (17 Dec 2026).
  for (const t of ["Shital Kings", "BKC Turf", "FK Nashik", "chakka maara", "Gandhinagar", "bench", "Scunthorpe", "therapist", "who rented"]) assert.equal(abuseHit(t), null, t);
});

test("look-alikes, spacing, stretching and two words are read", () => {
  assert.deepEqual(abuseWords("F*CK y0u"), ["f", "ck", "you"]);
  assert.equal(abuseHit("f.u.c.k"), "fuck");
  assert.equal(abuseHit("biiiiitch"), "bitch");
  assert.equal(abuseHit("mother fucker"), "fuck");
  assert.equal(abuseHit("bhen chod"), "bhenchod");
  assert.ok(abuseTokens("a b c d").includes("abcd"));
});

test("only the listed pair stems are read across two words", () => {
  assert.equal(abuseHit("who rented it"), null);
  assert.equal(abuseHit("as shole"), null);
  for (const p of ABUSE_PAIRS) assert.ok(ABUSE_WORDS.some((x) => x.how === "inside" && (x.w === p || p.includes(x.w))), p);
});

test("the list is lower case, unique, and has no letter run of 3", () => {
  const seen = new Set<string>();
  for (const x of ABUSE_WORDS) {
    assert.equal(x.w, x.w.toLowerCase(), x.w);
    assert.ok(!seen.has(x.w), `twice: ${x.w}`);
    seen.add(x.w);
    assert.ok(!/(.)\1\1/u.test(x.w), x.w);
  }
});

test("empty and missing pass; abuseIn names the first that trips", () => {
  assert.equal(abuseProblem(null), false);
  assert.equal(abuseProblem(""), false);
  assert.equal(abuseIn(["Titans", "Gandu XI", "Kings"]), "Gandu XI");
  assert.equal(abuseIn(["Titans", "Kings"]), null);
  assert.ok(!/book/i.test(ABUSE_MESSAGE));
});

test("the routes' reply: 400, the reason code and the sentence; live reads the setup and the newest 30 entries", async () => {
  const { abuseReply, abuseInLive, textsIn, isAbuseError } = await import("./refuse");
  assert.equal(abuseReply({ description: "Need 2 more, bring water", turf_id: "4b00b5e1-0000-4000-8000-000000000000" }), null);
  const r = abuseReply({ description: "gandu log" });
  assert.ok(r);
  assert.equal(r.status, 400);
  assert.deepEqual(await r.json(), { error: ABUSE_MESSAGE, reason: "abusive_text" });
  assert.deepEqual(textsIn({ a: ["x", { b: "y" }], n: 3 }), ["x", "y"]);
  const ev = (name: string) => ({ k: "addPlayer", name });
  assert.equal(abuseInLive({ setup: { teamA: "Titans" }, events: [ev("Asha")] }), false);
  assert.equal(abuseInLive({ setup: { teamA: "Chutiya XI" }, events: [] }), true);
  assert.equal(abuseInLive({ setup: {}, events: [ev("bsdk")] }), true);
  assert.equal(abuseInLive({ setup: {}, events: [ev("bsdk"), ...Array.from({ length: 30 }, () => ({ k: "run" }))] }), false, "an old entry from before the check does not stop the scoring");
  assert.equal(isAbuseError({ message: "abusive_text" }), true);
  assert.equal(isAbuseError(new Error("other")), false);
});
