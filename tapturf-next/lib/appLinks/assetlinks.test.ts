import { test } from "node:test";
import assert from "node:assert/strict";
import { ANDROID_CERT_SHA256, ANDROID_PACKAGE, FINGERPRINT_RE, assetLinks } from "./assetlinks";

test("the Android links file: the app's package, App Links' relation, well-formed fingerprints", () => {
  const f = assetLinks();
  assert.equal(f.length, 1);
  assert.deepEqual(f[0].relation, ["delegate_permission/common.handle_all_urls"]);
  assert.equal(f[0].target.namespace, "android_app");
  assert.equal(ANDROID_PACKAGE, "in.tapturf.app");
  assert.equal(f[0].target.package_name, ANDROID_PACKAGE);
  assert.ok(ANDROID_CERT_SHA256.length >= 1);
  for (const s of ANDROID_CERT_SHA256) assert.match(s, FINGERPRINT_RE, s);
  assert.equal(new Set(ANDROID_CERT_SHA256).size, ANDROID_CERT_SHA256.length, "no fingerprint twice");
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(f)));
});
