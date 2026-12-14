import { test } from "node:test";
import assert from "node:assert/strict";
import { roundCoord, symbolOf } from "./met";

test("coordinates: rounded to about 1 km, in range, numbers only", () => {
  assert.equal(roundCoord("19.99734", 90), "20.00");
  assert.equal(roundCoord("73.7898", 180), "73.79");
  assert.equal(roundCoord("-33.86", 90), "-33.86");
  assert.equal(roundCoord("91", 90), null);
  assert.equal(roundCoord("abc", 90), null);
  assert.equal(roundCoord("1e2", 180), null);
  assert.equal(roundCoord(null, 90), null);
});

test("the next hour's symbol, or nothing", () => {
  assert.equal(symbolOf({ properties: { timeseries: [{ data: { next_1_hours: { summary: { symbol_code: "lightrain" } } } }] } }), "lightrain");
  assert.equal(symbolOf({ properties: { timeseries: [] } }), null);
  assert.equal(symbolOf({ properties: { timeseries: [{ data: { next_1_hours: { summary: { symbol_code: "<script>" } } } }] } }), null);
  assert.equal(symbolOf(null), null);
});
