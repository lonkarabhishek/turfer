import { test } from "node:test";
import assert from "node:assert/strict";
import {
  INVITE_COPY,
  INVITE_LIMITS,
  answerText,
  parseInvited,
  parseMyInvite,
  parsePastPlayers,
  parseReadyPlayers,
  parseWhy,
  pastPlayerLine,
  readyPlayerLine,
  sendProblem,
  type NoWhy,
  type SendResult,
} from "./invites";
import { INVITE_TO_HOST_FILL, INVITE_TO_PLAYER, notificationLink } from "../my/claimNotice";

const REF = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";
const GAME = "bbbbbbbb-bbbb-4bbb-8bbb-000000000001";
const TODAY = "2026-12-01";

test("invites: the limits are the migration's", () => {
  assert.deepEqual(INVITE_LIMITS, { waiting: 10, hostDay: 20, playerDay: 3, hostPlayerWeek: 2, coolDays: 14, pastDays: 180, list: 30, invited: 40 });
});

test("invites: a ready player is read strictly, and never more than the list says", () => {
  const row = { ref: REF, name: "Ravi K.", photo: "https://img.example/1.jpg", areas: ["Baner"], from: TODAY, to: "2026-12-07", bands: ["evening", "dawn"], fits: true, near: 1, user_id: "x", phone: "9876543210" };
  assert.deepEqual(parseReadyPlayers([row]), [{ ref: REF, name: "Ravi K.", areas: ["Baner"], from: TODAY, to: "2026-12-07", bands: ["evening"], fits: true, near: false }],
    "these keys only: anything else in a row is not kept, a photo least of all (its address would name the account)");
  assert.deepEqual(parseReadyPlayers([{ ...row, ref: "nope" }, { ...row, name: "" }, { ...row, from: "soon" }, null, 7]), [], "a row that is not one is left out");
  assert.equal(parsePastPlayers([{ ref: REF, name: "Priya S.", photo: "javascript:alert(1)", games: 1, last: "2026-11-22" }])[0].photo, null, "a photo that is not an https address is no photo");
  assert.equal(parseReadyPlayers(Array.from({ length: 50 }, () => row)).length, 30, "30 at most");
  assert.deepEqual(parseReadyPlayers("x"), []);
});

test("invites: an earlier player, the invited, and one's own invitation", () => {
  assert.deepEqual(parsePastPlayers([{ ref: REF, name: "Priya S.", photo: null, games: 3, last: "2026-11-22", series: true, user_id: "x" }]), [{ ref: REF, name: "Priya S.", photo: null, games: 3, last: "2026-11-22", series: true }]);
  assert.deepEqual(parsePastPlayers([{ ref: REF, name: "Priya S.", last: "x" }]), []);
  assert.deepEqual(parseInvited([{ name: "Ravi K.", photo: null, status: "pending", source: "ready", at: "2026-12-01T10:00:00Z" }, { name: "X", status: "maybe", source: "ready", at: "" }, { name: "Y", status: "yes", source: "friend", at: "" }]),
    [{ name: "Ravi K.", photo: null, status: "pending", source: "ready", at: "2026-12-01T10:00:00Z" }]);
  assert.deepEqual(parseMyInvite({ source: "squad", by: "Asha", id: "x" }), { source: "squad", by: "Asha" });
  assert.equal(parseMyInvite({ source: "ready" }), null);
  assert.equal(parseMyInvite(null), null);
  assert.deepEqual(["closed", "full", "sport", "city", "other", null].map(parseWhy), ["closed", "full", "sport", "city", null, null]);
});

test("invites: the lines under a name", () => {
  assert.equal(readyPlayerLine({ areas: ["Baner"], from: TODAY, to: "2026-12-07", bands: ["evening"] }, TODAY, "Pune"), "Evenings · Today to Mon 7 Dec · Baner");
  assert.equal(readyPlayerLine({ areas: [], from: TODAY, to: TODAY, bands: [] }, TODAY, "Pune"), "Any time · Today · Anywhere in Pune");
  assert.equal(pastPlayerLine({ games: 1, last: "2026-11-22" }), "1 game with you · last on Sun 22 Nov");
  assert.equal(pastPlayerLine({ games: 3, last: "2026-11-22" }), "3 games with you · last on Sun 22 Nov");
  assert.equal(INVITE_COPY.title(1), "Fill your 1 open spot");
  assert.equal(INVITE_COPY.title(3), "Fill your 3 open spots");
  assert.equal(INVITE_COPY.left(19, 1), "1 invite waiting. You can send 19 more today.");
  assert.equal(INVITE_COPY.left(0, 10), "10 invites waiting. You can send no more today.");
});

test("invites: every refusal has plain words for the host", () => {
  const whys: NoWhy[] = ["own", "gone", "joined", "asked", "tagged", "declined", "invited", "cool", "waiting", "often", "busy"];
  const results: SendResult[] = [...whys.map((why) => ({ r: "no" as const, why })), ...(["closed", "full", "away", "many", "limit", "off", "unavailable", "login", "bad", "not_host", "gone", "slow"] as const).map((r) => ({ r }))];
  for (const r of results) {
    const words = sendProblem(r);
    assert.ok(words.length > 8, `${JSON.stringify(r)} says something`);
    assert.ok(!/\bbook/i.test(words) && !/[—–]/.test(words), `no "book", no long dash: ${words}`);
  }
  assert.equal(sendProblem({ r: "ok", waiting: 1, left: 19 }), "");
  assert.ok(sendProblem({ r: "no", why: "cool" }).includes("14 days"), "the cooling-off says how long");
  assert.ok(sendProblem({ r: "many" }).startsWith("10 invites"), "and the waiting limit its number");
  assert.ok(sendProblem({ r: "limit" }).includes("20 invites"));
});

test("invites: what a player is told after answering", () => {
  assert.deepEqual(answerText({ r: "ok", status: "yes", current_players: 5 }), { text: "You're in. See you there.", done: true, joined: true });
  assert.deepEqual(answerText({ r: "ok", status: "no", current_players: 4 }), { text: "Thanks for letting the host know.", done: true, joined: false });
  assert.equal(answerText({ r: "full" }).done, false, "a full game leaves the invitation open");
  assert.equal(answerText({ r: "closed" }).done, true);
  assert.equal(answerText({ r: "gone" }).done, true);
  assert.equal(answerText({ r: "unavailable" }).done, false, "a failed answer can be tried again");
  for (const w of [INVITE_COPY.cardLine("Asha"), INVITE_COPY.lead, INVITE_COPY.readyHint, INVITE_COPY.full, ...Object.values(INVITE_COPY.why)]) {
    assert.ok(!/\bbook/i.test(w) && !/hurry|last chance/i.test(w), `no "book", no hurry: ${w}`);
  }
  assert.ok(/never a photo or a number/i.test(INVITE_COPY.readyHint), "the host's list says a photo and a number are never shown");
});

test("invites: where their alerts open", () => {
  for (const type of INVITE_TO_PLAYER) assert.match(notificationLink(type, { gameId: GAME })?.href ?? "", /^\/game\/.+#invited$/, `${type} opens the game at the invitation's card`);
  for (const type of INVITE_TO_HOST_FILL) assert.match(notificationLink(type, { gameId: GAME })?.href ?? "", /^\/game\/.+#fill$/, `${type} opens the host's fill card`);
  assert.doesNotMatch(notificationLink("game_invite_yes", { gameId: GAME })?.href ?? "", /#/, "an accepted invitation just opens the game");
  assert.equal(notificationLink("game_invite", {}), null, "an invitation with no game goes nowhere");
});

test("squads: the lists are read strictly, and every refusal has words", async () => {
  const { SQUAD_COPY, SQUAD_MAX, parseCandidates, parseSquad, squadProblem } = await import("./squads");
  assert.equal(SQUAD_MAX, 30, "the migration's private.squad_max");
  assert.deepEqual(parseSquad([{ ref: REF, name: "Ravi K.", photo: null, user_id: "x" }, { ref: "no", name: "X" }, { ref: REF, name: "" }]), [{ ref: REF, name: "Ravi K.", photo: null }]);
  assert.deepEqual(parseCandidates([{ ref: REF, name: "Priya S.", photo: "https://img.example/1.jpg", games: 2, series: true }, { ref: REF, name: "Dev" }]),
    [{ ref: REF, name: "Priya S.", photo: "https://img.example/1.jpg", games: 2, series: true }, { ref: REF, name: "Dev", photo: null, games: 1, series: false }]);
  assert.deepEqual(parseSquad("x"), []);
  for (const r of [{ r: "no", why: "left" }, { r: "no", why: "own" }, { r: "no", why: "cool" }, { r: "many" }, { r: "limit" }, { r: "away" }, { r: "closed" }, { r: "off" }, { r: "login" }, { r: "unavailable" }, { r: "slow" }] as const) {
    const words = squadProblem(r);
    assert.ok(words.length > 8 && !/\bbook/i.test(words), `${JSON.stringify(r)}: ${words}`);
  }
  assert.equal(squadProblem({ r: "ok" }), "");
  assert.equal(SQUAD_COPY.count(4), "4 of 30");
  assert.equal(SQUAD_COPY.games(1), "1 game with you");
  assert.ok(/3 days before each game/.test(SQUAD_COPY.lead) && /holds no spot/.test(SQUAD_COPY.lead), "the card says when regulars are asked, and that it holds no spot");
});
