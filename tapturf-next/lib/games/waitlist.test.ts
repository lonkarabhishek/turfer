import { test } from "node:test";
import assert from "node:assert/strict";
import { waitlistOf } from "./waitlist";

test("the waitlist's answer: waiting or told, a place and how many wait; anything else is nothing", () => {
  assert.deepEqual(waitlistOf({ r: "ok", mine: "waiting", place: 2, waiting: 5 }), { mine: "waiting", place: 2, waiting: 5 });
  assert.deepEqual(waitlistOf({ r: "ok", mine: "told", place: 1, waiting: 1 }), { mine: "told", place: 1, waiting: 1 });
  assert.deepEqual(waitlistOf({ r: "ok", mine: "left", place: -1, waiting: "3" }), { mine: null, place: 0, waiting: 0 });
  assert.deepEqual(waitlistOf({}), { mine: null, place: 0, waiting: 0 });
});
