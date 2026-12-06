import { test } from "node:test";
import assert from "node:assert/strict";
import { CREDIT_HREF, CREDIT_LABEL, CREDIT_LEAD, creditOnPage } from "./credit";

test("the credit names the studio's address and no person", () => {
  assert.equal(CREDIT_LEAD, "This site was developed by");
  assert.equal(CREDIT_LABEL, "studio.workwithabhi.online");
  assert.equal(CREDIT_HREF, `https://${CREDIT_LABEL}`);
});

test("only the home page carries the credit, under the address the browser has and the one the server renders", () => {
  for (const p of ["/", "/c/nashik", "/c/pick/pune", "/c/pick/none"]) assert.equal(creditOnPage(p), true, p);
  for (const p of ["/turfs", "/games", "/dashboard", "/turf/kings-turf-arena", "/tools", "/tools/cricket-toss", "/auction", "/auction/abcdefghijkl", "/live", "/nashik", "/privacy", "/map", "/admin", "/my", "/login", "/c", "/c/", "/cricket", null, undefined, ""]) {
    assert.equal(creditOnPage(p), false, String(p));
  }
});
