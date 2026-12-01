import { test } from "node:test";
import assert from "node:assert/strict";
import { QR_COPY, QR_MAX_CHARS, QUIET, qrFileName, qrMatrix, qrPath, qrSide, shortLink } from "./qr";

// The QR code of a link: its squares and the path that draws them.

const URL = "https://www.tapturf.in/live/abcdefghijkl";

/** A finder pattern (the big square in three corners): a 7x7 ring, a 5x5 gap, a 3x3 core. */
const finderAt = (m: { size: number; dark: boolean[] }, r0: number, c0: number) => {
  for (let r = 0; r < 7; r++)
    for (let c = 0; c < 7; c++) {
      const ring = r === 0 || r === 6 || c === 0 || c === 6;
      const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      if (m.dark[(r0 + r) * m.size + c0 + c] !== (ring || core)) return false;
    }
  return true;
};

test("a link becomes a square code with its three corner squares", () => {
  const m = qrMatrix(URL);
  assert.ok(m);
  assert.equal(m.dark.length, m.size * m.size);
  assert.equal((m.size - 21) % 4, 0, "a real QR size: 21, 25, 29 ...");
  assert.ok(m.size >= 25 && m.size <= 37, `a 40 character link is a small code: ${m.size}`);
  assert.ok(finderAt(m, 0, 0) && finderAt(m, 0, m.size - 7) && finderAt(m, m.size - 7, 0), "the three finder patterns");
  assert.ok(!finderAt(m, m.size - 7, m.size - 7), "and none in the fourth corner");
  assert.equal(qrSide(m), m.size + QUIET * 2);
  // The same link is always the same code; another link is another.
  assert.deepEqual(qrMatrix(URL), m);
  assert.notDeepEqual(qrMatrix(`${URL}x`)?.dark, m.dark);
});

test("the path draws exactly the dark squares, inside the quiet zone", () => {
  const m = qrMatrix(URL);
  assert.ok(m);
  const d = qrPath(m);
  assert.match(d, /^(?:M\d+ \d+h\d+v1h-\d+z)+$/);
  let drawn = 0;
  for (const run of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)) {
    const [x, y, w, back] = run.slice(1).map(Number);
    assert.equal(w, back);
    assert.ok(x >= QUIET && y >= QUIET && x + w <= m.size + QUIET && y < m.size + QUIET, "never in the quiet zone");
    for (let k = 0; k < w; k++) assert.ok(m.dark[(y - QUIET) * m.size + (x - QUIET) + k], "only dark squares");
    drawn += w;
  }
  assert.equal(drawn, m.dark.filter(Boolean).length, "every dark square once");
});

test("no text, or one too long, is no code", () => {
  assert.equal(qrMatrix(""), null);
  assert.equal(qrMatrix("x".repeat(QR_MAX_CHARS + 1)), null);
  assert.equal(qrMatrix(5 as unknown as string), null);
  assert.ok(qrMatrix("x".repeat(QR_MAX_CHARS)));
  assert.ok(qrMatrix("https://www.tapturf.in/tournament/abcdefghijkl"));
});

test("the words around it", () => {
  assert.equal(shortLink(URL), "tapturf.in/live/abcdefghijkl");
  assert.equal(shortLink("http://localhost:3000/live/x"), "localhost:3000/live/x");
  assert.equal(qrFileName("Royals vs Kings"), "tapturf-qr-royals-vs-kings.png");
  assert.equal(qrFileName("किंग्स"), "tapturf-qr.png");
  assert.equal(qrFileName("  A/B: <x>  "), "tapturf-qr-a-b-x.png");
  for (const w of Object.values(QR_COPY)) assert.doesNotMatch(w, /[—–]/);
});
