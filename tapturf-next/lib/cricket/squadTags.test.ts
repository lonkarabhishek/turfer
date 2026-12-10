// Run with: npm run test:scorer
import { test } from "node:test";
import assert from "node:assert/strict";
import { derive, newMatch, type Match } from "./scoring";
import { NAME_TAGS_MAX, readNameTags, squadTagEvents, withSquadTags } from "./squadTags";

const match = (a: string[], b: string[]): Match => newMatch({ teamA: "Titans", teamB: "Kings", players: { a, b } }, { id: "m1", now: 1 });
const tagsOf = (m: Match, side: "a" | "b") => Object.fromEntries(derive(m).teams[side].players.flatMap((p) => (p.tag ? [[p.name, p.tag.u]] : [])));

test("a squad's profiles are put on the players of that name, and nobody else", () => {
  const m = match(["Asha Rao", "Ravi Kumar", "Imran"], ["Meera", "Gopi"]);
  const tagged = withSquadTags(m, { a: [{ name: "asha  rao", u: "asha_rao" }, { name: "Imran", u: "imran_s" }, { name: "Not Playing", u: "ghost_one" }], b: [{ name: "Gopi", u: "gopi_m" }] }, 5);
  assert.deepEqual(tagsOf(tagged, "a"), { "Asha Rao": "asha_rao", Imran: "imran_s" }, "any case, spaces tidied; a typed name with no profile stays a typed name");
  assert.deepEqual(tagsOf(tagged, "b"), { Gopi: "gopi_m" });
  // They are the scorer's own events, timed, after everything the match already had.
  assert.deepEqual(tagged.events.slice(m.events.length).map((e) => [e.type, (e as { at?: number }).at]), [["tagPlayer", 5], ["tagPlayer", 5], ["tagPlayer", 5]]);
  assert.equal(m.events.length, 0, "the match handed in is not changed");
  // Nothing to tag: the same match back.
  assert.equal(withSquadTags(m, {}), m);
  assert.equal(withSquadTags(m, { a: [{ name: "Nobody Here", u: "ghost_one" }] }), m);
  assert.deepEqual(squadTagEvents(tagged, { a: [{ name: "Asha Rao", u: "asha_rao" }] }), [], "someone tagged already is left alone");
});

test("it never guesses", () => {
  // Two players of one name on a side: neither is tagged.
  assert.deepEqual(tagsOf(withSquadTags(match(["Ravi", "Ravi", "Asha"], ["X", "Y"]), { a: [{ name: "Ravi", u: "ravi_k" }, { name: "Asha", u: "asha_rao" }] }), "a"), { Asha: "asha_rao" });
  // A name two profiles claim: nobody.
  assert.deepEqual(tagsOf(withSquadTags(match(["Ravi", "Asha"], ["X", "Y"]), { a: [{ name: "Ravi", u: "ravi_k" }, { name: "ravi", u: "ravi_two" }] }), "a"), {});
  // One profile under two names in the squad: one player takes it, the first on the list.
  assert.deepEqual(tagsOf(withSquadTags(match(["Ravi", "Ravi K"], ["X", "Y"]), { a: [{ name: "Ravi", u: "ravi_k" }, { name: "Ravi K", u: "ravi_k" }] }), "a"), { Ravi: "ravi_k" });
  // A tag the scorer put on by hand is never changed, and its profile is not given to anyone else of that side.
  let m = match(["Ravi", "Asha"], ["X", "Y"]);
  const ravi = derive(m).teams.a.players[0].id;
  m = { ...m, events: [{ type: "tagPlayer", team: "a", player: ravi, tag: { u: "asha_rao" } }] };
  assert.deepEqual(tagsOf(withSquadTags(m, { a: [{ name: "Ravi", u: "ravi_k" }, { name: "Asha", u: "asha_rao" }] }), "a"), { Ravi: "asha_rao" });
  // The same person in both squads (an owner who plays for one and is listed in the other) is tagged on each side they are named on.
  assert.deepEqual([tagsOf(withSquadTags(match(["Asha"], ["Asha"]), { a: [{ name: "Asha", u: "asha_rao" }], b: [{ name: "Asha", u: "asha_rao" }] }), "a"), tagsOf(withSquadTags(match(["Asha"], ["Asha"]), { a: [{ name: "Asha", u: "asha_rao" }], b: [{ name: "Asha", u: "asha_rao" }] }), "b")], [{ Asha: "asha_rao" }, { Asha: "asha_rao" }]);
});

test("a list of name tags is read whole or not at all", () => {
  assert.deepEqual(readNameTags(null), []);
  assert.deepEqual(readNameTags("x"), []);
  assert.deepEqual(readNameTags([{ name: " Asha\nRao ", u: "asha_rao" }, { name: "", u: "asha_rao" }, { name: "Ravi", u: "Not A Username" }, { name: "x".repeat(41), u: "long_name" }, { name: "Imran" }, "junk", { name: "Gopi", u: "gopi_m", id: "u1", email: "g@example.com" }]), [{ name: "Asha Rao", u: "asha_rao" }, { name: "Gopi", u: "gopi_m" }]);
  assert.equal(readNameTags(Array.from({ length: 50 }, (_, i) => ({ name: `P${i}`, u: `player_${i}` }))).length, NAME_TAGS_MAX);
});
