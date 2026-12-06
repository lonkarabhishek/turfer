import { test } from "node:test";
import assert from "node:assert/strict";
import type { LocalTournament } from "./planned";
import { SHELF_COPY, SHELF_KEY, SHELF_MAX, keptLine, removeAsk, shelfLine, shelfName, shelve, unshelve } from "./shelf";

const at = (iso: string) => Date.parse(iso);
const T = (name: string, startedAt: number, o: Partial<LocalTournament> = {}): LocalTournament => ({ v: 1, format: "tri", name, teams: ["A", "B", "C"], points: { win: 2, tie: 1, nr: 1, loss: 0, oversPerSide: 6 }, matches: [], startedAt, ...o });

test("New tournament puts the open one aside, newest first, and never twice", () => {
  const a = T("Friday Box Cricket", at("2026-12-05T10:00:00Z"));
  const b = T("Sunday Cup", at("2026-12-06T10:00:00Z"));
  assert.deepEqual(shelve([], a), [a]);
  assert.deepEqual(shelve([a], b).map((x) => x.name), ["Sunday Cup", "Friday Box Cricket"]);
  // The same tournament again takes the place of its older copy (a result was added since).
  const later = { ...a, matches: [{ id: "1", teamA: "A", teamB: "B" } as never] };
  assert.deepEqual(shelve([b, a], later), [b, later]);
  // The oldest drops off past the most kept.
  const many = Array.from({ length: SHELF_MAX + 3 }, (_, i) => T(`T${i}`, 1_000 + i));
  const kept = many.reduce<LocalTournament[]>((list, t) => shelve(list, t), []);
  assert.equal(kept.length, SHELF_MAX);
  assert.equal(kept[0].name, `T${SHELF_MAX + 2}`);
  assert.ok(!kept.some((x) => x.name === "T0"));
});

test("opening one takes it off the list; one that is not there changes nothing", () => {
  const a = T("Friday Box Cricket", 1);
  const b = T("Sunday Cup", 2);
  assert.deepEqual(unshelve([b, a], 1), { list: [b], picked: a });
  assert.deepEqual(unshelve([b, a], 9), { list: [b, a], picked: null });
  // Opening one while another is open swaps them: nothing is lost.
  const open = T("Open One", 3);
  const { list, picked } = unshelve([b, a], 2);
  assert.deepEqual([picked?.name, shelve(list, open).map((x) => x.name)], ["Sunday Cup", ["Open One", "Friday Box Cricket"]]);
});

test("a row's words", () => {
  const t = T("Tri-Series Friday Box Cricket", at("2026-12-05T10:00:00Z"));
  assert.equal(shelfLine(t), "Tri-series · 3 teams · no results yet · started 5 Dec");
  assert.equal(shelfLine({ ...t, format: "bilateral", teams: ["A", "B"], matches: [{} as never] }), "Series · 2 teams · 1 result · started 5 Dec");
  assert.equal(shelfLine({ ...t, format: "roundrobin", teams: ["A", "B", "C", "D"], matches: [{} as never, {} as never], startedAt: at("2026-12-06T19:00:00Z") }), "Round robin · 4 teams · 2 results · started 7 Dec", "India's day");
  assert.equal(shelfName({ name: "  " }), "Untitled tournament");
  assert.equal(keptLine(t), 'Tri-Series Friday Box Cricket is kept under "Your tournaments on this phone". Open it again any time.');
  assert.equal(removeAsk({ name: "" }), "Delete Untitled tournament from this phone? Its results go with it.");
  assert.equal(SHELF_KEY, "tapturf_tournaments_saved_v1");
  for (const s of [...Object.values(SHELF_COPY), keptLine(t), removeAsk(t)]) assert.doesNotMatch(s, /\bbook|!/i);
});
