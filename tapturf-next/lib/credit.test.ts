import { test } from "node:test";
import assert from "node:assert/strict";
import { CREDIT_HREF, CREDIT_LABEL, CREDIT_LEAD, creditOnPhone } from "./credit";

test("the credit names the studio's address and no person", () => {
  assert.equal(CREDIT_LEAD, "This site was developed by");
  assert.equal(CREDIT_LABEL, "studio.workwithabhi.online");
  assert.equal(CREDIT_HREF, `https://${CREDIT_LABEL}`);
});

test("a phone shows the credit under a page, not under a tool in use or a private desk", () => {
  for (const p of ["/", "/turfs", "/games", "/dashboard", "/turf/kings-turf-arena", "/tools", "/auction", "/auction/abcdefghijkl", "/live", "/mapping", "/mystery", null, undefined, ""]) {
    assert.equal(creditOnPhone(p), true, String(p));
  }
  for (const p of ["/map", "/map/x", "/admin", "/admin/tools", "/my", "/my/turf/1", "/login", "/auction/abcdefghijkl/manage", "/auction/abcdefghijkl/bid", "/auction/abcdefghijkl/screen"]) {
    assert.equal(creditOnPhone(p), false, p);
  }
});
