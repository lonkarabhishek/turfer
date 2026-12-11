import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { READY_ADMIN_COPY, READY_FOLD_ID, citiesLine, cityName, errorWords, foldLine, pickedLine, stateWords, toReadyList } from "./readyPlayers";

const row = (o: Record<string, unknown> = {}) => ({ name: "Asha Rao", username: "asha_rao", public: true, city: "pune", sports: ["football", "cricket"], areas: ["Baner", "Aundh"], from: "2026-12-11", to: "2026-12-13", bands: ["evening"], at: "2026-12-11T08:00:00Z", on: true, off: false, ...o });

test("the admin's ready list is read without trusting it", () => {
  assert.equal(toReadyList(null), null);
  assert.equal(toReadyList({ rows: [] }), null);
  const l = toReadyList({
    on: 2, all: 3.9,
    cities: [{ city: "pune", n: 2 }, { city: "some-new-town", n: 1 }, { city: "<b>", n: 4 }, { city: "nashik", n: 0 }],
    rows: [row(), row({ name: "  ", username: "Not A Name", public: true, on: false, off: true }), row({ sports: ["kabaddi-x"] }), row({ to: "2026-12-01" }), { name: "x" }, null, row({ username: "rohan", public: false, city: "some-new-town", areas: [], bands: [], on: false })],
  });
  assert.ok(l);
  assert.deepEqual([l.on, l.all], [2, 3]);
  assert.deepEqual(l.cities, [{ city: "pune", label: "Pune", n: 2 }, { city: "some-new-town", label: "Some New Town", n: 1 }]);
  assert.equal(l.rows.length, 3, "a row that is no Ready to Play choice is left out");
  assert.deepEqual([l.rows[1].name, l.rows[1].username, l.rows[1].public], ["No name", null, false], "a username that is none is no link");
  assert.deepEqual([l.rows[2].username, l.rows[2].public], ["rohan", false]);
  assert.equal(pickedLine(l.rows[0], "2026-12-11"), "Football and cricket · Evenings · Today to Sun 13 Dec · Baner, Aundh");
  assert.equal(pickedLine(l.rows[2], "2026-12-11"), "Football and cricket · Any time · Today to Sun 13 Dec · Anywhere in Some New Town");
  assert.deepEqual(l.rows.map(stateWords), ["Ready now", "Turned off", "Days passed"]);
  assert.equal(foldLine(l), "2 ready now in 2 cities");
  assert.equal(citiesLine(l), "Pune 2 · Some New Town 1");
  assert.equal(foldLine({ on: 0, all: 3, cities: [], rows: [] }), "Nobody is ready right now");
  assert.equal(foldLine({ on: 4, all: 4, cities: [{ city: "pune", label: "Pune", n: 4 }], rows: [] }), "4 ready now in Pune");
  assert.equal(cityName("navi-mumbai").length > 0, true);
  assert.equal(errorWords("not_set_up"), READY_ADMIN_COPY.notSetUp);
  assert.equal(READY_FOLD_ID, "ready-to-play");
});

test("the read carries nothing to reach a player by, and the policy says the team sees who is ready", () => {
  const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf8");
  const sql = read("supabase/migrations/20270109_admin_ready_players.sql").replace(/^\s*--.*$/gm, "");
  assert.doesNotMatch(sql, /phone|email/i);
  assert.match(sql, /public\._is_site_owner\(p_firebase_token\) is not true/);
  const page = read("app/privacy/page.tsx").replace(/\s+/g, " ");
  assert.match(page, /TapTurf&rsquo;s team can also see who is ready, with your name, your username and what you picked/);
  assert.doesNotMatch(page, /Who is ready is shown only to the host/, "the sentence from before, which is no longer the whole truth, is gone");
  assert.match(read("components/admin/ReadyPlayers.tsx"), /\/api\/admin\/ready-players/);
});
