import { test } from "node:test";
import assert from "node:assert/strict";
import { CERT_COPY, PLAYER_MAX, certWhen, certificateOf, certificatesReady, finishedDay, type CertInput } from "./certificate";

// Tournament certificates: what one says. A made-up tournament.

const input = (o: Partial<CertInput> = {}): CertInput => ({ code: "abcdefghijkl", tournament: "Nashik Winter Cup 2026", team: "Titans", champion: true, format: "League + final", venue: "Kings Turf Arena", when: "12 to 14 Dec", organiser: "Asha Rao", ...o });

test("the champions' certificate, for the team and for a player of it", () => {
  const c = certificateOf(input());
  assert.deepEqual(c, {
    kind: "champions",
    heading: "CHAMPIONS",
    lead: "This certificate is awarded to",
    name: "Titans",
    line: "winners of Nashik Winter Cup 2026",
    detail: "League + final · Kings Turf Arena · 12 to 14 Dec",
    organiser: "Organised by Asha Rao",
    link: "tapturf.in/tournament/abcdefghijkl",
    footer: "Made on TapTurf",
    fileName: "certificate-titans-champions.png",
  });
  const p = certificateOf(input({ player: "  Vikas   Patil " }));
  assert.equal(p?.name, "Vikas Patil");
  assert.equal(p?.line, "of Titans, winners of Nashik Winter Cup 2026");
  assert.equal(p?.fileName, "certificate-vikas-patil-champions.png");
});

test("every other team: a certificate of participation", () => {
  const c = certificateOf(input({ team: "Strikers", champion: false }));
  assert.equal(c?.kind, "participation");
  assert.equal(c?.heading, "CERTIFICATE OF PARTICIPATION");
  assert.equal(c?.name, "Strikers");
  assert.equal(c?.line, "for taking part in Nashik Winter Cup 2026");
  assert.equal(c?.fileName, "certificate-strikers.png");
  assert.equal(certificateOf(input({ team: "Strikers", champion: false, player: "Meera" }))?.line, "of Strikers, for taking part in Nashik Winter Cup 2026");
  // It never says a team won that did not.
  assert.doesNotMatch(JSON.stringify(c), /winners|CHAMPIONS/);
});

test("only what is known is said", () => {
  const bare = certificateOf(input({ format: null, venue: null, when: null, organiser: null }));
  assert.equal(bare?.detail, "");
  assert.equal(bare?.organiser, null);
  assert.equal(certificateOf(input({ venue: null }))?.detail, "League + final · 12 to 14 Dec");
  // No team, no tournament, or a code that is not one: no certificate.
  for (const bad of [input({ team: " " }), input({ tournament: "" }), input({ code: "ABC" }), input({ code: "abcdefghijkl/../x" })]) assert.equal(certificateOf(bad), null);
  // A long name is cut, a name in another script keeps a safe file name, and markup is only ever text.
  assert.equal(certificateOf(input({ player: "x".repeat(80) }))?.name.length, PLAYER_MAX);
  assert.equal(certificateOf(input({ player: "विकास" }))?.fileName, "certificate-tapturf-champions.png");
  assert.equal(certificateOf(input({ player: "<b>V</b>" }))?.name, "<b>V</b>");
});

test("certificates are for a tournament that is over", () => {
  assert.equal(certificatesReady({ played: 3, total: 6, champion: null }), false);
  assert.equal(certificatesReady({ played: 0, total: 0, champion: null }), false);
  assert.equal(certificatesReady({ played: 6, total: 6, champion: null }), true);
  assert.equal(certificatesReady({ played: 7, total: 7, champion: { id: 2 } }), true);
  assert.equal(certificatesReady({ played: 2, total: 3, champion: { shared: true } }), true, "a series decided before its last match");
});

test("the day it finished, India's date, and the sheet's words", () => {
  assert.equal(finishedDay("2026-12-14T19:30:00+00:00"), "15 Dec 2026");
  assert.equal(finishedDay("2026-12-14T10:00:00+00:00"), "14 Dec 2026");
  assert.equal(finishedDay("soon"), null);
  for (const w of Object.values(CERT_COPY)) assert.doesNotMatch(w, /\bbook|[—–]/i);
});

test("the dates on a certificate: the tournament's own range with its year, else the day it finished", () => {
  assert.equal(certWhen("2026-12-12", "2026-12-14", "12 to 14 Dec", "2026-12-14T10:00:00+00:00"), "12 to 14 Dec 2026");
  assert.equal(certWhen("2026-12-12", null, "From 12 Dec", "2026-12-14T10:00:00+00:00"), "14 Dec 2026", "never From 12 Dec");
  assert.equal(certWhen(null, null, null, "2026-12-14T10:00:00+00:00"), "14 Dec 2026");
  assert.equal(certWhen(null, null, null, "soon"), null);
});
