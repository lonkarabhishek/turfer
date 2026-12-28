// The morning slot reminder's switch (lib/account/slotPush.ts): what the route makes of the function's answer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { slotPushOf } from "./slotPush";

test("slotPushOf: only an ok answer with both facts; anything else is no answer", () => {
  assert.deepEqual(slotPushOf({ r: "ok", owner: true, on: false }), { ready: true, owner: true, on: false });
  assert.deepEqual(slotPushOf({ r: "ok", owner: false, on: true }), { ready: true, owner: false, on: true });
  assert.equal(slotPushOf({ r: "bad" }), null);
  assert.equal(slotPushOf({ r: "ok", owner: "yes", on: true }), null);
  assert.equal(slotPushOf(null), null);
});
