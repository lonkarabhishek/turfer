import assert from "node:assert/strict";
import { test } from "node:test";
import { expoMessages, expoResults, parseExpoToken } from "./expo";

const T = "ExponentPushToken[abcdefghij1234567890]";

test("parseExpoToken takes an Expo token and ios or android only", () => {
  assert.deepEqual(parseExpoToken({ token: T, platform: "ios" }), { ok: { token: T, platform: "ios" } });
  assert.deepEqual(parseExpoToken({ token: ` ${T} `, platform: "android" }), { ok: { token: T, platform: "android" } });
  assert.deepEqual(parseExpoToken({ token: "https://fcm.googleapis.com/x", platform: "ios" }), { bad: "token" });
  assert.deepEqual(parseExpoToken({ token: "ExponentPushToken[short]", platform: "ios" }), { bad: "token" });
  assert.deepEqual(parseExpoToken({ token: T, platform: "web" }), { bad: "platform" });
  assert.deepEqual(parseExpoToken(null), { bad: "token" });
});

test("expoMessages sends the web push's own title, text and page", () => {
  const m = expoMessages({ id: "n1", type: "game_request", title: "New request", message: "Asha wants to join", url: "/game/123" }, [{ id: "a", token: T }]);
  assert.equal(m.length, 1);
  assert.equal(m[0].to, T);
  assert.equal(m[0].title, "New request");
  assert.equal(m[0].body, "Asha wants to join");
  assert.equal(m[0].data.url, "/game/123");
  assert.equal(m[0].priority, "high");
  const n = expoMessages({ id: "n2", type: "game_changed", title: "", message: "x", url: "https://evil.example/" }, [{ id: "a", token: T }]);
  assert.equal(n[0].title, "TapTurf");
  assert.ok(n[0].data.url.startsWith("/"), "never an outside address");
  assert.equal(n[0].priority, "default");
});

test("expoResults reads Expo's tickets in order", () => {
  const targets = [{ id: "a", token: T }, { id: "b", token: T }, { id: "c", token: T }];
  const answer = { data: [{ status: "ok", id: "x" }, { status: "error", details: { error: "DeviceNotRegistered" } }, { status: "error", details: { error: "MessageRateExceeded" } }] };
  assert.deepEqual(expoResults(targets, answer), [{ id: "a", result: "ok" }, { id: "b", result: "gone" }, { id: "c", result: "failed" }]);
  assert.deepEqual(expoResults(targets.slice(0, 1), null), [{ id: "a", result: "failed" }]);
  assert.deepEqual(expoResults(targets.slice(0, 2), { data: [{ status: "ok" }] }), [{ id: "a", result: "ok" }, { id: "b", result: "failed" }]);
});
