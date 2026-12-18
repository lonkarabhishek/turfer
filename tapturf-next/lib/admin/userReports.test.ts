import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ageWords,
  reportLine,
  reportsFoldLine,
  toReport,
  toReports,
} from "./userReports";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const row = (o: Record<string, unknown> = {}) => ({
  id: "11111111-2222-3333-4444-555555555555",
  reported: "AAAAAAAA-2222-3333-4444-555555555555",
  name: " Ravi ",
  u: "ravi_k",
  reason: "abuse",
  note: "  said rude things ",
  context: "request",
  status: "new",
  at: "2026-12-15T10:00:00Z",
  times: 3,
  ...o,
});

test("a report is read, trimmed and lower-cased", () => {
  const r = toReport(row());
  assert.ok(r);
  assert.equal(r.name, "Ravi");
  assert.equal(r.reported, "aaaaaaaa-2222-3333-4444-555555555555");
  assert.equal(r.note, "said rude things");
  assert.equal(r.username, "ravi_k");
  assert.equal(
    reportLine(r),
    "Abuse or harassment · from a join request · reported 3 times",
  );
});

test("bad rows are dropped; unknown bits fall back", () => {
  assert.equal(toReport(row({ id: "x" })), null);
  assert.equal(toReport(row({ reason: "nope" })), null);
  assert.equal(toReport(row({ at: "not a date" })), null);
  const r = toReport(
    row({
      u: "Bad Name!",
      context: "elsewhere",
      status: "weird",
      times: 0,
      name: "",
    }),
  );
  assert.ok(r);
  assert.equal(r.username, null);
  assert.equal(r.context, null);
  assert.equal(r.status, "new");
  assert.equal(r.times, 1);
  assert.equal(r.name, "A player");
  assert.equal(toReports("nope"), null);
  assert.equal(toReports([row(), { id: 1 }])?.length, 1);
});

test("age and the 24 hour line", () => {
  assert.deepEqual(ageWords(NOW - 30 * 60_000, NOW), {
    words: "30 min ago",
    late: false,
  });
  assert.deepEqual(ageWords(NOW - 25 * 3_600_000, NOW), {
    words: "25 h ago",
    late: true,
  });
  assert.equal(ageWords(NOW - 3 * 86_400_000, NOW).words, "3 days ago");
  const fresh = toReport(row())!;
  const old = toReport(
    row({
      id: "21111111-2222-3333-4444-555555555555",
      at: "2026-12-13T10:00:00Z",
    }),
  )!;
  const seen = toReport(
    row({ id: "31111111-2222-3333-4444-555555555555", status: "acted" }),
  )!;
  assert.deepEqual(reportsFoldLine([fresh, old, seen], NOW), {
    line: "2 new, 1 past 24 hours",
    waiting: 2,
  });
  assert.deepEqual(reportsFoldLine([seen], NOW), {
    line: "1 report, none new",
    waiting: 0,
  });
  assert.deepEqual(reportsFoldLine([], NOW), {
    line: "No reports",
    waiting: 0,
  });
});

import { parseAct, toSuspended } from "./userReports";

test("what the admin can post", () => {
  const id = "11111111-2222-3333-4444-555555555555";
  assert.deepEqual(parseAct({ id: id.toUpperCase(), status: "seen" }), {
    id,
    status: "seen",
  });
  assert.equal(parseAct({ id, status: "closed" }), null);
  assert.equal(parseAct({ id, status: "seen", extra: 1 }), null);
  assert.deepEqual(
    parseAct({ user: id, suspend: true, note: "  rude  ", report: id }),
    { user: id, suspend: true, note: "rude", report: id },
  );
  assert.deepEqual(parseAct({ user: id, suspend: false }), {
    user: id,
    suspend: false,
    note: null,
    report: null,
  });
  assert.equal(parseAct({ user: id, suspend: "yes" }), null);
  assert.equal(
    parseAct({ user: id, suspend: true, note: "x".repeat(301) }),
    null,
  );
  assert.equal(parseAct({ user: "nope", suspend: true }), null);
  assert.deepEqual(toSuspended([{ id: id.toUpperCase() }, { id: 3 }, null]), [
    id,
  ]);
  assert.equal(toSuspended("no"), null);
});
