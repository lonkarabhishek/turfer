import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { namesWithOwner, ownerOf, withOwner } from "./owners";
import { readOp, readSettings } from "./payload";
import { SETTINGS_ROOM, SQUAD_COPY, SQUAD_MAX, SQUAD_NAME_MAX, fitsRoom, hasSquads, keepSquads, readSquadName, readSquadText, readSquads, squadOf, storedBytes, withSquad } from "./squads";
import type { Settings } from "./types";

const S: Settings = { format: "league", legs: 1, matches: 0, playoffs: "final", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue: null, starts: null, ends: null };
const src = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

test("a team's players are kept in the settings, by team", () => {
  const one = withSquad(S, 2, ["  Rohan   Patil ", "Imran Shaikh", "rohan patil", ""]);
  assert.deepEqual(one.squads, { "2": ["Rohan Patil", "Imran Shaikh"] }, "tidied, and a name is on the list once");
  assert.deepEqual(squadOf(one, 2), ["Rohan Patil", "Imran Shaikh"]);
  assert.deepEqual(squadOf(one, 1), []);
  assert.deepEqual(squadOf(one, null), []);
  assert.deepEqual(squadOf(S, 2), [], "a tournament from before squads has none");
  assert.equal(hasSquads(S), false);
  assert.equal(hasSquads(one), true);
  const two = withSquad(one, 1, ["Asha Rao"]);
  assert.deepEqual(two.squads, { "1": ["Asha Rao"], "2": ["Rohan Patil", "Imran Shaikh"] });
  // An empty list takes the team's players away; the key stays (empty), which is how a save says "I mean it".
  const none = withSquad(one, 2, []);
  assert.deepEqual(none.squads, {});
  assert.equal(hasSquads(none), false);
  // Everything else in the settings is as it was, the owners among it.
  const owned = withOwner(S, 2, { name: "Asha Rao", plays: true });
  const both = withSquad(owned, 2, ["Ravi"]);
  assert.deepEqual(both.owners, owned.owners);
  const { squads: _s, ...rest } = both;
  void _s;
  assert.deepEqual(rest, owned);
});

test("what is stored is read whole: a name is a name, a team is one of the teams", () => {
  assert.deepEqual(readSquads({ "1": ["Asha", "asha", " Ravi  K "], "16": ["Meera"], "0": ["X"], "17": ["Y"], x: ["Z"], "2": [], "3": "Ravi", "4": ["98765 43210", "a@b.in", "www.site.com", 7, null, "Kabir"] }), {
    "1": ["Asha", "Ravi K"],
    "16": ["Meera"],
    "4": ["Kabir"],
  });
  assert.equal(readSquads(null), null);
  assert.equal(readSquads([["Asha"]]), null);
  assert.equal(readSquads({ "1": [] }), null, "no names is no squads");
  assert.equal(readSquads({ "1": Array.from({ length: 40 }, (_, i) => `Player ${String.fromCharCode(65 + (i % 26))}${i}`) })?.["1"].length, SQUAD_MAX);
  assert.equal(readSquadName("x".repeat(60)).length, SQUAD_NAME_MAX);
  assert.equal(readSquadName("Call 98765 43210"), "", "no phone number reaches a public page");
});

test("the server's settings reader keeps squads, only of teams the tournament has", () => {
  const read = readSettings({ ...S, squads: { "1": ["Asha"], "3": ["Ravi"], "5": ["Nobody"] } }, 4);
  assert.deepEqual(read?.squads, { "1": ["Asha"], "3": ["Ravi"] });
  assert.ok(!("squads" in (readSettings(S, 4) ?? {})), "none typed: no key");
  assert.ok(!("squads" in (readSettings({ ...S, squads: {} }, 4) ?? {})), "an empty one is not kept");
  const op = readOp({ secret: "a".repeat(64), op: "settings", name: "Sunday League", settings: withSquad(S, 2, ["Asha", "Ravi"]) }, 4);
  assert.ok("ok" in op && op.ok.op.op === "settings" && op.ok.op.settings.squads?.["2"].length === 2, "a settings change carries them");
});

test("the Players box: one per line or commas, numbered lists too", () => {
  assert.deepEqual(readSquadText("Rohan Patil\nImran Shaikh, Asha Rao;\n\n  Kabir  "), { ok: ["Rohan Patil", "Imran Shaikh", "Asha Rao", "Kabir"] });
  assert.deepEqual(readSquadText("1. Rohan\n2) Imran\n 3. Asha"), { ok: ["Rohan", "Imran", "Asha"] }, "a pasted numbered list");
  assert.deepEqual(readSquadText(""), { ok: [] });
  assert.deepEqual(readSquadText("  \n , "), { ok: [] });
  assert.deepEqual(readSquadText("Rohan\nrohan\nROHAN"), { ok: ["Rohan"] });
  const bad = readSquadText("Rohan\n98765 43210\nImran");
  assert.ok("error" in bad && bad.error === SQUAD_COPY.badName("98765 43210"));
  assert.ok("error" in readSquadText("Rohan\nrohan@mail.com"));
  assert.ok("error" in readSquadText("https://wa.me/919876543210"));
  const many = readSquadText(Array.from({ length: SQUAD_MAX + 1 }, (_, i) => `Player ${String.fromCharCode(65 + i)}`).join("\n"));
  assert.deepEqual(many, { error: SQUAD_COPY.tooMany });
  const full = readSquadText(Array.from({ length: SQUAD_MAX }, (_, i) => `Player ${String.fromCharCode(65 + i)}`).join("\n"));
  assert.ok("ok" in full && full.ok.length === SQUAD_MAX);
});

test("the size the database will find: its own way of writing the settings, counted in bytes", () => {
  // Both numbers are production's own answer for these values (octet_length of the jsonb as text), asked on 18 Dec 2026.
  const sample = { ...S, listed: true, owners: { "2": { name: "Asha Rao", plays: true } }, squads: { "1": ["Rohan Patil", "Imran Shaikh", 'José "JD" D\'Souza', "सचिन"], "2": ["Asha Rao"] } };
  assert.equal(storedBytes(sample), 354);
  assert.equal(storedBytes({ a: [], b: {}, c: [1, 2.5, -3], d: "x\\y" }), 50);
  assert.equal(storedBytes({ a: undefined, b: 1 }), storedBytes({ b: 1 }), "a key with nothing in it is not sent");
  assert.equal(fitsRoom(sample as Settings), true);
  // Sixteen teams of twenty long names do not fit, and are refused before the database is asked.
  let big = S;
  for (let team = 1; team <= 16; team++) big = withSquad(big, team, Array.from({ length: SQUAD_MAX }, (_, i) => `Player Number ${team}-${String.fromCharCode(65 + i)}`));
  assert.ok(storedBytes(big) > SETTINGS_ROOM);
  assert.equal(fitsRoom(big), false);
  // Eight teams of eleven everyday names fit with room to spare.
  let usual = S;
  for (let team = 1; team <= 8; team++) usual = withSquad(usual, team, Array.from({ length: 11 }, (_, i) => `Rohan Patil ${String.fromCharCode(65 + i)}`));
  assert.ok(storedBytes(usual) < 2000, String(storedBytes(usual)));
  assert.ok(SETTINGS_ROOM < 4000, "under the database's own limit");
});

test("a settings change from a page or an app that knows no squads leaves the ones kept alone", () => {
  const stored = withSquad(S, 1, ["Asha", "Ravi"]);
  const fromApp = { ...S, overs: 8 };
  assert.deepEqual(keepSquads(fromApp, fromApp, stored).squads, { "1": ["Asha", "Ravi"] }, "the key was not sent: kept");
  assert.equal(keepSquads(fromApp, fromApp, stored).overs, 8, "and the change itself goes through");
  const cleared = readSettings({ ...S, squads: {} }, 4)!;
  assert.ok(!("squads" in keepSquads(cleared, { ...S, squads: {} }, stored)), "the key was sent empty: taken away");
  const changed = withSquad(S, 1, ["Meera"]);
  assert.deepEqual(keepSquads(changed, changed, stored).squads, { "1": ["Meera"] }, "the key was sent: taken as it is");
  assert.ok(!("squads" in keepSquads(fromApp, fromApp, S)), "nothing kept, nothing added");
  assert.ok(!("squads" in keepSquads(fromApp, fromApp, null)), "the stored settings could not be read: the change goes as sent");
  assert.deepEqual(keepSquads(fromApp, null, stored).squads, { "1": ["Asha", "Ravi"] });
});

test("in the scorer a team's typed players follow its playing owner, as an auction's squad does", () => {
  const t = withSquad(withOwner(S, 1, { name: "Asha Rao", plays: true }), 1, ["Rohan", "Imran"]);
  assert.deepEqual(namesWithOwner(squadOf(t, 1), ownerOf(t, 1)), ["Asha Rao", "Rohan", "Imran"]);
  const listed = withSquad(t, 1, ["Rohan", "asha rao", "Imran"]);
  assert.deepEqual(namesWithOwner(squadOf(listed, 1), ownerOf(listed, 1)), ["Rohan", "asha rao", "Imran"], "an owner already on the list is not there twice");
});

test("the privacy page says a team's typed players are shown", () => {
  const page = src("app/privacy/page.tsx").replace(/\s+/g, " ");
  assert.match(page, /If you type a team&rsquo;s players, their names are sent too, shown under Squads on the tournament&rsquo;s page for anyone with the link/);
  assert.match(page, /They are names you typed, not accounts: emptying a team&rsquo;s list takes its names off the page\./);
});

test("the words are plain", () => {
  const words = [SQUAD_COPY.label, SQUAD_COPY.hint, SQUAD_COPY.note, SQUAD_COPY.tooMany, SQUAD_COPY.noRoom, SQUAD_COPY.title, SQUAD_COPY.sub, SQUAD_COPY.rowNone, SQUAD_COPY.created, SQUAD_COPY.badName("x"), SQUAD_COPY.count(1), SQUAD_COPY.count(11)];
  for (const w of words) assert.ok(!/book|!|—|–/i.test(w), w);
  assert.equal(SQUAD_COPY.count(1), "1 player");
  assert.equal(SQUAD_COPY.count(11), "11 players");
});

test("where it is wired: the team's sheet, the page, the scorer's hand-off and the route", () => {
  const sheets = src("components/tournament/OrganiserSheets.tsx");
  assert.ok(sheets.includes('id="ts-players"') && sheets.includes("readSquadText(squad)") && sheets.includes("withSquad(withOwner("), "the organiser types a team's players in its own sheet");
  assert.ok(sheets.includes("!fitsRoom(next)"), "and is told when they would not fit");
  const page = src("components/tournament/TournamentFollow.tsx");
  assert.ok(page.includes("return sold.length ? sold : squadOf(t.settings, team);"), "the scorer gets the typed players when no auction gave the team any");
  assert.ok(page.includes("{!(auction && auctionSquads(auction).length > 0) && <TeamSquads t={t}"), "the page shows them until an auction's squads do");
  assert.ok(page.includes("{SQUAD_COPY.created}"), "a new tournament says where to add them");
  const route = src("app/api/tournament/[code]/route.ts");
  const order = ["abuseInValue(op)", "keepSquads(op.settings, sent, await storedSettings(code))", "!fitsRoom(op.settings)", "updateTournament(code, secret, op)"].map((s) => route.indexOf(s));
  assert.ok(order.every((n) => n > 0) && order.join() === [...order].sort((a, b) => a - b).join(), "checked for abuse, kept, sized, then sent");
  const squadsFile = src("components/tournament/TeamSquads.tsx");
  assert.ok(squadsFile.includes("data-nosnippet") && !/href=|<a |Link/.test(squadsFile), "names only: no links, and out of search snippets");
});
