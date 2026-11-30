// Run with: npm run test:toss
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { RATE_MIN, WEEKS_COPY, WEEKS_SHOWN, addDays, backWords, toToolWeeks, weekLabel } from "./weeks";

const row = (week_start: string, o: Record<string, unknown> = {}) => ({ week_start, signed: 0, guests: 0, signed_back: 0, guests_back: 0, signed_before: 0, guests_before: 0, uses: 0, untagged: 0, ...o });

test("a week is Monday to Sunday, said by its dates", () => {
  assert.equal(weekLabel("2026-11-23"), "23 Nov to 29 Nov");
  assert.equal(weekLabel("2026-11-30"), "30 Nov to 6 Dec", "across a month");
  assert.equal(weekLabel("2026-12-28"), "28 Dec to 3 Jan", "across a year");
  assert.equal(addDays("2026-03-01", -7), "2026-02-22");
});

test("the rows are read back one by one, newest first, with who came back and who is new", () => {
  const weeks = toToolWeeks([
    row("2026-11-16", { signed: 8, guests: 4, uses: 30 }),
    row("2026-11-30", { signed: 1, guests: 0, signed_before: 1, uses: 1 }),
    row("2026-11-23", { signed: 6, guests: 3, signed_back: 3, guests_back: 1, signed_before: 4, guests_before: 1, uses: 21, untagged: 5 }),
    { week_start: "last week" },
    "junk",
    row("2026-11-23", { signed: 99 }),
  ]);
  assert.deepEqual(weeks.map((w) => w.start), ["2026-11-30", "2026-11-23", "2026-11-16"], "newest first; a row that is no week, and a week sent twice, left out");
  assert.deepEqual(weeks.map((w) => w.current), [true, false, false], "the first is the week still running");
  const [, last, first] = weeks;
  assert.deepEqual(
    { people: last.people, back: last.back, fresh: last.fresh, uses: last.uses, untagged: last.untagged, lastWeek: last.lastWeek },
    { people: 9, back: 4, fresh: 4, uses: 21, untagged: 5, lastWeek: 12 },
    "9 people: 4 came back from the 12 the week before, 4 were never seen before",
  );
  assert.equal(first.lastWeek, null, "the oldest week has no week before it in the list");
  assert.equal(backWords(last), "4 of last week's 12 came back (33%)");
  assert.equal(backWords({ back: 2, lastWeek: RATE_MIN - 1 }), "2 of last week's 9 came back", "no share from fewer than 10 people");
  assert.equal(backWords(first), "", "nothing said when the week before is not known");
  assert.equal(backWords({ back: 0, lastWeek: 0 }), "");
  // A week missing from the list is never taken for the week before.
  assert.equal(toToolWeeks([row("2026-11-30", { signed: 2 }), row("2026-11-16", { signed: 5 })])[0].lastWeek, null);
  // Numbers that cannot be are held to what can: never more back or seen before than were there.
  const odd = toToolWeeks([row("2026-11-30", { signed: 2, guests: 1, signed_back: 9, guests_back: 9, signed_before: 9, guests_before: 9, uses: 3, untagged: 8 }), row("2026-11-23", { signed: -4, guests: 1.5, uses: "many" })]);
  assert.deepEqual([odd[0].back, odd[0].fresh, odd[0].untagged], [3, 0, 3]);
  assert.deepEqual([odd[1].people, odd[1].uses], [0, 0], "not a count: zero");
  assert.deepEqual(toToolWeeks(null), []);
});

test("the words say what is counted, and what cannot be", () => {
  assert.equal(WEEKS_SHOWN, 12);
  assert.equal(WEEKS_COPY.people({ signed: 6, guests: 1 }), "6 signed in · 1 guest");
  assert.equal(WEEKS_COPY.untagged(1), "1 more use was by guests with no tag, who can't be counted as people.");
  assert.match(WEEKS_COPY.limits, /only after Accept on the cookie banner, so guests are undercounted/);
  assert.match(WEEKS_COPY.limits, /a guest who signs in counts as new that week/);
  assert.doesNotMatch(JSON.stringify({ ...WEEKS_COPY, people: null, untagged: null }), /\bbook|customers|[—–]/i);
});

test("the admin reads it as the site owner, and the page still loads without it", () => {
  const q = readFileSync(join(process.cwd(), "lib/queries/adminTools.ts"), "utf8");
  assert.match(q, /ownerRead\("admin_tool_weeks", async \(\{ supabase, token \}, signal\) =>\s+rowsOf<ToolWeekRow>\(await supabase\.rpc\("admin_tool_weeks", \{ p_firebase_token: token, p_weeks: WEEKS_SHOWN \}\)\.abortSignal\(signal\), "admin_tool_weeks"\),\s+\);\s+return s\.ok \? toToolWeeks\(s\.data\) : null;/);
  const page = readFileSync(join(process.cwd(), "app/admin/tools/page.tsx"), "utf8");
  assert.match(page, /\{weeks && <WeeksTable weeks=\{weeks\} \/>\}/, "no table when it can't be read (before the file is applied too): the rest of the page is as it was");
  const sql = readFileSync(join(process.cwd(), "supabase/migrations/20261204_tool_weeks.sql"), "utf8");
  assert.match(sql, /returns table \(\s+week_start date,\s+signed integer,\s+guests integer,\s+signed_back integer,\s+guests_back integer,\s+signed_before integer,\s+guests_before integer,\s+uses integer,\s+untagged integer\s+\)/, "the columns this file reads");
});
