import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { HELPERS_MAX, HELPER_COPY, SCORER_OPS, asHelperError, helperErrorText, helperName, helpingLine, isHelperRole, mayDo, powers, toHelpers, toRole } from "./helpers";
import { toMine } from "./read";
import { keep, readStore } from "./store";
import type { OpName } from "./types";

const OPS: OpName[] = ["settings", "team", "fixture_add", "fixture_edit", "fixture_remove", "fixture_order", "result", "live_link", "live_unlink", "remove"];
const SQL = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261225_tournament_helpers.sql"), "utf8");

test("what each role may change: the organiser everything, a manager all but taking it down, a scorer results and the live scorecard", () => {
  assert.deepEqual(OPS.filter((o) => mayDo("host", o)), OPS);
  assert.deepEqual(OPS.filter((o) => !mayDo("manager", o)), ["remove"]);
  assert.deepEqual(OPS.filter((o) => mayDo("scorer", o)), ["result", "live_link", "live_unlink"]);
  assert.deepEqual([...SCORER_OPS], ["result", "live_link", "live_unlink"]);
});

test("the database's rule is the same list (20261225_tournament_helpers.sql)", () => {
  assert.ok(SQL.includes("when 'manager' then p_op is distinct from 'remove'"), "a manager: all but remove");
  assert.ok(SQL.includes(`when 'scorer' then coalesce(p_op in (${SCORER_OPS.map((o) => `'${o}'`).join(", ")}), false)`), "a scorer: the same three ops, in the same words");
  assert.ok(SQL.includes(`>= ${HELPERS_MAX} then`) && SQL.includes(`'max', ${HELPERS_MAX},`), "and the same number of helpers at a time");
  assert.ok(SQL.includes("role in ('manager', 'scorer')"), "the two roles");
});

test("what the page offers by role", () => {
  assert.deepEqual(powers(null), { score: false, manage: false, host: false });
  assert.deepEqual(powers("scorer"), { score: true, manage: false, host: false });
  assert.deepEqual(powers("manager"), { score: true, manage: true, host: false });
  assert.deepEqual(powers("host"), { score: true, manage: true, host: true });
  assert.deepEqual([toRole("scorer"), toRole("manager"), toRole(undefined), toRole("owner")], ["scorer", "manager", "host", "host"]);
  assert.deepEqual([isHelperRole("scorer"), isHelperRole("manager"), isHelperRole("host"), isHelperRole(null)], [true, true, false, false]);
});

test("the organiser's list is read whole, and a row that is not well formed is left out", () => {
  const read = toHelpers({
    r: "ok",
    max: 8,
    list: [
      { n: 1, role: "scorer", name: "  Umpire Suresh ", u: "umpire_suresh", photo: "https://example.test/u.jpg", on: true },
      { n: 2, role: "manager", name: "Ravi", u: null, photo: null, on: false },
      { n: 3, role: "scorer", name: null, u: null, photo: null, on: false },
      { n: 4, role: "owner", name: "Nope" },
      { n: 0, role: "scorer", name: "Nope" },
      { n: 5, role: "scorer", name: "Bad link", u: "Has Spaces", photo: "javascript:alert(1)", on: "yes" },
      "x",
      null,
    ],
  });
  assert.equal(read.max, 8);
  assert.deepEqual(read.list, [
    { n: 1, role: "scorer", name: "Umpire Suresh", username: "umpire_suresh", photo: "https://example.test/u.jpg", on: true },
    { n: 2, role: "manager", name: "Ravi", username: null, photo: null, on: false },
    { n: 3, role: "scorer", name: null, username: null, photo: null, on: false },
    { n: 5, role: "scorer", name: "Bad link", username: null, photo: null, on: false },
  ]);
  assert.deepEqual(toHelpers(null), { list: [], max: HELPERS_MAX });
  assert.deepEqual(toHelpers({ list: "x", max: "9" }), { list: [], max: HELPERS_MAX });
  assert.deepEqual(read.list.map(helperName), ["Umpire Suresh", "Ravi", HELPER_COPY.gone, "Bad link"]);
  assert.equal(helperName({ name: null, username: "ravi_k" }), "@ravi_k");
});

test("errors: only the ones a helpers call can answer, each with words", () => {
  for (const e of ["forbidden", "gone", "limit", "bad", "unavailable", "none", "self"]) assert.equal(asHelperError(e), e);
  for (const e of ["ok", "known", "taken", "", null, 5, "off"]) assert.equal(asHelperError(e), "unavailable");
  assert.match(helperErrorText("none"), /No public TapTurf profile by that name/);
  assert.match(helperErrorText("self"), /your own account/);
  assert.equal(helperErrorText("limit", 8), "A tournament can have 8 helpers at a time. Take someone off to add another.");
  assert.match(helperErrorText("forbidden"), /Only the organiser/);
  assert.match(helperErrorText(undefined), /Couldn't reach TapTurf/);
});

test("the words: what each role is told, and none of the house's banned ones", () => {
  assert.equal(HELPER_COPY.phoneNow("scorer"), "This phone can score this tournament's matches now.");
  assert.equal(HELPER_COPY.phoneNow("manager"), "This phone can manage the tournament now.");
  assert.equal(HELPER_COPY.add("scorer"), "Add as a scorer");
  assert.equal(HELPER_COPY.added("Umpire Suresh", "scorer"), "Umpire Suresh is a scorer now. They are told in the app: when they open the tournament signed in, their phone can score it.");
  assert.equal(HELPER_COPY.rowSub(0), "Let someone else score or run it with you");
  assert.equal(HELPER_COPY.rowSub(1), "1 person helps");
  assert.equal(HELPER_COPY.rowSub(3), "3 people help");
  assert.equal(helpingLine("scorer"), "You score its matches");
  assert.equal(helpingLine("manager"), "You help manage it");
  const all: string[] = [];
  const walk = (v: unknown): void => {
    if (typeof v === "string") all.push(v);
    else if (typeof v === "function") for (const r of ["scorer", "manager"] as const) all.push(String((v as (a: unknown, b: unknown) => unknown)(typeof (v as { length: number }).length === "number" && (v as { length: number }).length === 2 ? "Asha" : r === "scorer" ? 3 : r, r)));
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(HELPER_COPY);
  for (const e of ["none", "self", "limit", "forbidden", "gone", "slow", "bad", "unavailable"]) all.push(helperErrorText(e));
  assert.ok(all.length > 30);
  for (const s of all) {
    assert.doesNotMatch(s, /book/i, `never "book": ${s}`);
    assert.doesNotMatch(s, /!/, `no exclamation mark: ${s}`);
    assert.doesNotMatch(s, /[—–]/, `no long dash: ${s}`);
  }
  // The notice the database writes follows the same rules.
  const notice = SQL.slice(SQL.indexOf("'tournament_helper_added',"), SQL.indexOf("jsonb_build_object('code', p_code, 'role', p_role),"));
  assert.ok(notice.includes("'You can score matches in '") && notice.includes("' added you as a '"));
  assert.doesNotMatch(notice, /book|!/i);
});

test("this phone's record keeps a helper's role, and nothing that is not one", () => {
  const S = "a".repeat(64);
  const raw = JSON.stringify({ v: 1, list: { t00000000001: { secret: S, name: "Cup", at: 5, acct: "u1", role: "scorer" }, t00000000002: { secret: S, name: "Mine", at: 6 }, t00000000003: { secret: S, name: "Odd", at: 7, role: "owner" } } });
  const s = readStore(raw);
  assert.equal(s.list.t00000000001.role, "scorer");
  assert.equal("role" in s.list.t00000000002, false);
  assert.equal("role" in s.list.t00000000003, false);
  assert.equal(keep(s, "t00000000004", { secret: S, name: "New", at: 9, role: "manager" }).list.t00000000004.role, "manager");
});

test("the Me tab's read: a tournament someone helps with carries its role", () => {
  const row = { code: "t00000000001", name: "Cup", format: "league", status: "on", teams: 3, fixtures: 3, played: 1, created_at: "2026-12-07T00:00:00Z", updated_at: "2026-12-07T00:00:00Z" };
  assert.equal(toMine({ list: [{ ...row, role: "scorer" }] })[0].role, "scorer");
  assert.equal("role" in toMine({ list: [row] })[0], false);
  assert.equal("role" in toMine({ list: [{ ...row, role: "owner" }] })[0], false);
});
