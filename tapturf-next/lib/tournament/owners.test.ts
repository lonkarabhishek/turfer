import { test } from "node:test";
import assert from "node:assert/strict";
import { OWNER_COPY, namesWithOwner, ownerLine, ownerOf, ownerTagNames, readOwnerName, readOwners, withOwner, withOwnerTags } from "./owners";
import { readSettings } from "./payload";
import type { Settings } from "./types";

const S: Settings = { format: "league", legs: 1, matches: 0, playoffs: "final", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue: null, starts: null, ends: null };

test("a team's owner is kept in the settings, by team", () => {
  const one = withOwner(S, 2, { name: "  Asha   Rao ", plays: true });
  assert.deepEqual(one.owners, { "2": { name: "Asha Rao", plays: true } });
  assert.deepEqual(ownerOf(one, 2), { name: "Asha Rao", plays: true });
  assert.equal(ownerOf(one, 1), null);
  assert.equal(ownerOf(one, null), null);
  assert.equal(ownerOf(S, 2), null, "a tournament from before owners has none");
  const two = withOwner(one, 1, { name: "Ravi", plays: false });
  assert.deepEqual(two.owners, { "1": { name: "Ravi", plays: false }, "2": { name: "Asha Rao", plays: true } });
  // Changing the toggle keeps the name; no name takes the owner away; the last one gone leaves no key.
  assert.deepEqual(withOwner(two, 2, { name: "Asha Rao", plays: false }).owners?.["2"], { name: "Asha Rao", plays: false });
  assert.deepEqual(withOwner(two, 1, null).owners, { "2": { name: "Asha Rao", plays: true } });
  assert.deepEqual(withOwner(one, 2, { name: "  ", plays: true }), S);
  assert.ok(!("owners" in withOwner(one, 2, null)));
  // Everything else in the settings is as it was.
  const { owners: _o, ...rest } = two;
  void _o;
  assert.deepEqual(rest, S);
});

test("what is stored is read whole: a name is a name, a team is one of the teams", () => {
  assert.deepEqual(readOwners({ "1": { name: "Asha", plays: true }, "16": { name: "Meera", plays: "yes" }, "0": { name: "X" }, "17": { name: "Y" }, x: { name: "Z" }, "2": { name: "" }, "3": "Ravi", "4": { name: "call 98765 43210", plays: true }, "5": { name: "see www.example.com" } }), { "1": { name: "Asha", plays: true }, "16": { name: "Meera", plays: false } });
  for (const none of [null, undefined, [], "x", {}, { "1": {} }]) assert.equal(readOwners(none), null);
  assert.equal(readOwnerName("  Asha\n Rao "), "Asha Rao");
  assert.equal(readOwnerName("a@b.co"), "");
  assert.equal(readOwnerName("x".repeat(50)).length <= 30, true);
  // The settings as saved and served keep them (lib/tournament/payload.ts readSettings), and leave no key when there are none.
  const saved = readSettings({ ...S, owners: { "1": { name: "Asha", plays: true }, "9": { name: "No Such Team", plays: true } } }, 4);
  assert.deepEqual(saved?.owners, { "1": { name: "Asha", plays: true } }, "an owner of a team the tournament does not have is not kept");
  assert.ok(!("owners" in (readSettings(S, 4) ?? {})));
  assert.ok(!("owners" in (readSettings({ ...S, owners: { "1": { name: "" } } }, 4) ?? {})));
});

test("the words, and the owner's name in a team's list when the owner plays", () => {
  assert.equal(ownerLine({ name: "Asha", plays: true }), "Owner: Asha, also plays");
  assert.equal(ownerLine({ name: "Asha", plays: false }), "Owner: Asha");
  assert.deepEqual(namesWithOwner(["Ravi", "Kiran"], { name: "Asha", plays: true }), ["Asha", "Ravi", "Kiran"]);
  assert.deepEqual(namesWithOwner(["Ravi", "asha"], { name: "Asha", plays: true }), ["Ravi", "asha"], "never twice");
  assert.deepEqual(namesWithOwner(["Ravi"], { name: "Asha", plays: false }), ["Ravi"]);
  assert.deepEqual(namesWithOwner([], { name: "Asha", plays: true }), ["Asha"]);
  assert.deepEqual(namesWithOwner(["Ravi"], null), ["Ravi"]);
  for (const s of [...Object.values(OWNER_COPY), ownerLine({ name: "A", plays: true })]) assert.doesNotMatch(s, /\bbook|!/i);
});

test("an owner's TapTurf username: kept when well formed, and served only as the tag check says", () => {
  assert.deepEqual(readOwners({ "1": { name: "Asha", plays: true, u: "asha_rao" } }), { "1": { name: "Asha", plays: true, u: "asha_rao" } });
  assert.deepEqual(readOwners({ "1": { name: "Asha", plays: false, u: "Bad Name!" } }), { "1": { name: "Asha", plays: false } }, "a username that isn't one is left out");
  assert.deepEqual(readOwners({ "1": { name: "Asha", plays: false, u: 42 } }), { "1": { name: "Asha", plays: false } });
  const withTag = withOwner(S, 2, { name: "Meera", plays: false, u: "meera_k" });
  assert.deepEqual(withTag.owners, { "2": { name: "Meera", plays: false, u: "meera_k" } });
  assert.deepEqual(withOwner(withTag, 2, { name: "Meera", plays: false }).owners, { "2": { name: "Meera", plays: false } }, "saved again without one, the tag goes");
  assert.deepEqual(readSettings({ ...S, owners: { "1": { name: "Asha", plays: true, u: "asha_rao" } } }, 4)?.owners, { "1": { name: "Asha", plays: true, u: "asha_rao" } }, "the save path keeps it");
  const both = { ...S, owners: { "1": { name: "Asha", plays: true, u: "asha_rao" }, "2": { name: "Meera", plays: false, u: "meera_k" }, "3": { name: "Ravi", plays: false } } };
  assert.deepEqual(ownerTagNames(both), ["asha_rao", "meera_k"]);
  assert.deepEqual(ownerTagNames(S), []);
  const checked = withOwnerTags(both, new Map([["asha_rao", "asha_r"]]));
  assert.deepEqual(checked.owners, { "1": { name: "Asha", plays: true, u: "asha_r" }, "2": { name: "Meera", plays: false }, "3": { name: "Ravi", plays: false } }, "an old name becomes the current one, a private profile loses its tag, the name stays");
  assert.deepEqual(withOwnerTags(both, new Map()).owners, { "1": { name: "Asha", plays: true }, "2": { name: "Meera", plays: false }, "3": { name: "Ravi", plays: false } }, "a failed check shows no tag at all");
  assert.equal(withOwnerTags(S, new Map()), S, "no owners: the same settings");
});
