import { test } from "node:test";
import assert from "node:assert/strict";
import { reportOf, targetOf } from "./blocks";

const ID = "0f8e7d6c-5b4a-4321-8abc-0123456789ab";

test("a block names exactly one account: an id or a username", () => {
  assert.deepEqual(targetOf({ id: ID.toUpperCase() }), { id: ID, username: null });
  assert.deepEqual(targetOf({ username: "@Asha_Rao" }), { id: null, username: "asha_rao" });
  assert.equal(targetOf({ id: ID, username: "asha" }), null, "not both");
  assert.equal(targetOf({}), null, "not neither");
  assert.equal(targetOf({ id: "not-an-id" }), null);
  assert.equal(targetOf({ username: "1abc" }), null, "the username rule");
  assert.equal(targetOf(null), null);
});

test("a report: a reason from the list, a short note, a known place", () => {
  assert.deepEqual(reportOf({ reason: "abuse", note: "  rude   words ", context: "profile", block: true }), { reason: "abuse", note: "rude words", context: "profile", block: true });
  assert.deepEqual(reportOf({ reason: "spam" }), { reason: "spam", note: null, context: null, block: false });
  assert.equal(reportOf({ reason: "rude" }), null);
  assert.equal(reportOf({ reason: "other", note: "x".repeat(301) }), null);
  assert.equal(reportOf({ reason: "other", context: "chat" }), null);
  assert.equal(reportOf({ reason: "other", block: "yes" }), null);
  assert.equal(reportOf({ reason: "other", note: 5 }), null);
});
