import { test } from "node:test";
import assert from "node:assert/strict";
import { BAD_FOR_MS, OK_FOR_MS, createHealthProbe } from "./probe";

test("a good answer is kept, a bad one only briefly, and asks together share one read", async () => {
  let clock = 1_000;
  let asks = 0;
  let up = true;
  const probe = createHealthProbe(async () => {
    asks += 1;
    return up;
  }, () => clock);

  const [a, b] = await Promise.all([probe.check(), probe.check()]);
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  assert.equal(asks, 1, "two asks at once are one read");

  clock += OK_FOR_MS - 1;
  assert.equal((await probe.check()).ok, true);
  assert.equal(asks, 1, "the kept answer is used while fresh");

  up = false;
  clock += 2;
  const down = await probe.check();
  assert.deepEqual({ ok: down.ok, why: down.why }, { ok: false, why: "error" });
  assert.equal(asks, 2);

  // A bad answer is kept only a few seconds, so recovery shows quickly.
  up = true;
  clock += BAD_FOR_MS - 1;
  assert.equal((await probe.check()).ok, false);
  assert.equal(asks, 2);
  clock += 2;
  assert.equal((await probe.check()).ok, true);
  assert.equal(asks, 3);
});

test("a database that never answers is a timeout, and one that throws is an error", async () => {
  const hung = createHealthProbe(() => new Promise<boolean>(() => {}), Date.now, 20);
  const h = await hung.check();
  assert.deepEqual({ ok: h.ok, why: h.why }, { ok: false, why: "timeout" });

  const broken = createHealthProbe(async () => {
    throw new Error("no route to host");
  });
  const e = await broken.check();
  assert.deepEqual({ ok: e.ok, why: e.why }, { ok: false, why: "error" });
});
