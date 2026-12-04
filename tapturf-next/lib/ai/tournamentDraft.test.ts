// Run with: npm run test:ask
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ASSIST_CANNOT, ASSIST_EXPLAIN, NOTHING_READ } from "../tournament/assist";
import type { Draft } from "../tournament/draft";
import { DEFAULT_TOURNAMENT_POINTS } from "../tournament/types";
import { indiaToday, TOURNAMENT_DRAFT_SYSTEM, tournamentDraftMessage } from "./tournamentDraft";

const FORM: Draft = { name: "", kind: "playoffs", legs: 1, playoffs: "semis", triFinal: true, series: 3, teams: Array.from({ length: 5 }, () => ({ name: "", short: "" })), overs: 6, points: DEFAULT_TOURNAMENT_POINTS, venue: null, starts: "", ends: "", listed: true, awards: ["match", "player", "batter", "bowler", "fielder"] };

test("the day the model is told is India's, whatever the server's clock says", () => {
  // 4 Dec 2026, 20:00 UTC is 1:30 am on Saturday 5 Dec in India.
  assert.deepEqual(indiaToday(Date.UTC(2026, 11, 4, 20, 0)), { date: "2026-12-05", weekday: "Saturday" });
  assert.deepEqual(indiaToday(Date.UTC(2026, 11, 4, 18, 29)), { date: "2026-12-04", weekday: "Friday" });
});

test("one message: the day, the form as it stands, then the organiser's words, last", () => {
  const m = tournamentDraftMessage("i want 4 matches per team before playoffs", FORM, Date.UTC(2026, 11, 4, 6, 0));
  assert.match(m, /^TODAY\nFriday 2026-12-04\n\nCURRENT FORM\nname: \(none yet\)\nformat: league\nteams \(5\): /);
  assert.match(m, /\nmatches_each: 4 \(everyone once is 4\)\nplayoffs: semis\novers: 6\n/);
  assert.ok(m.endsWith("\n\nMESSAGE\ni want 4 matches per team before playoffs"));
});

test("the instructions name every field the form takes and every list's own words, and ask the model for no sentence", () => {
  for (const field of Object.keys(NOTHING_READ)) assert.match(TOURNAMENT_DRAFT_SYSTEM, new RegExp(`\\n- ${field === "starts" ? "starts, ends" : field === "ends" ? "starts, ends" : field}:`), field);
  for (const c of ASSIST_CANNOT) assert.ok(TOURNAMENT_DRAFT_SYSTEM.includes(`"${c}"`), c);
  for (const e of ASSIST_EXPLAIN) assert.ok(TOURNAMENT_DRAFT_SYSTEM.includes(`"${e}"`), e);
  assert.match(TOURNAMENT_DRAFT_SYSTEM, /nothing you write is shown, only the fields are used/);
  assert.match(TOURNAMENT_DRAFT_SYSTEM, /Never make up a team name, a date or a number the message does not give\./);
  // The site owner's own example is one the instructions cover.
  assert.match(TOURNAMENT_DRAFT_SYSTEM, /"4 matches per team"/);
  assert.doesNotMatch(TOURNAMENT_DRAFT_SYSTEM, /\bbook/i);
});

test("the reading's schema stays within what the API takes: at most 16 fields that may be null", () => {
  const src = readFileSync(join(process.cwd(), "lib/ai/tournamentDraft.ts"), "utf8");
  const schema = src.slice(src.indexOf("const Read = z.object({"), src.indexOf("export const TOURNAMENT_DRAFT_SYSTEM"));
  const nullable = (schema.match(/\.nullable\(\)/g) ?? []).length;
  assert.equal(nullable, 13);
  assert.ok(nullable <= 16);
});
