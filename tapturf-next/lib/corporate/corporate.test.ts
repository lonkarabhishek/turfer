import { test } from "node:test";
import assert from "node:assert/strict";
import { BANNED_COPY } from "../seo/defaults";
import { CORPORATE_FOLD_ID, CORP_STATUS_ACTIONS, corpCopyText, corpFacts, corpFoldLine, corpLine, corpMailLine, corpMailto, corpTitle, corpTurfText, parseCorpSetBody, toCorpList, toCorpRow } from "../admin/corporateRequests";
import { CONFIRM_COPY, TEAM_TO, THREAD_CC, resendBody, sendMail, teamMail, themMail, themSubject, whatsappLink, type Mail, type MailConfig } from "./mail";
import { AI_FIELDS, aiPrompt, exampleRequest, prefillFrom, prefillFromText, prefillLink, readPrefill } from "./prefill";
import {
  CORPORATE_COPY,
  CORPORATE_PATH,
  FIELDS,
  HOURS,
  KINDS,
  LIMITS,
  NEEDS,
  SPORTS,
  START_TIMES,
  addDays,
  checkDraft,
  clockWords,
  contactFacts,
  dayWords,
  emailOf,
  emptyDraft,
  hasLink,
  indiaDay,
  mailtoFor,
  needFacts,
  oneLineOf,
  parseRequest,
  phone10,
  readStart,
  requestBody,
  timeWords,
  type CorporateDraft,
  type CorporateRequest,
} from "./request";
import { SENDS_PER_NET, dataOf, postCorporateRequest, type CorporateDeps } from "./route";

const TODAY = "2026-12-08";
const SITE = "https://www.tapturf.in";
const good = (o: Partial<CorporateDraft> = {}): CorporateDraft =>
  emptyDraft({ company: "Acme India", name: "Asha Rao", email: "Asha.Rao@Acme.in", phone: "+91 98200 12345", city: "Pune", area: "Baner", sport: "box-cricket", kind: "match", date: "2026-12-19", flexible: true, start: "18:00", hours: "2", players: "16", grounds: "1", budget: "About 3000 an hour", needs: ["floodlights", "parking"], note: "Two teams of 8.", ...o });
const request = (o: Partial<CorporateDraft> = {}): CorporateRequest => {
  const c = checkDraft(good(o), TODAY);
  assert.ok(c.request, JSON.stringify(c.errors));
  return c.request;
};

/* ------------------------------------------------------------------ */
/* What a request is                                                    */
/* ------------------------------------------------------------------ */

test("a good draft becomes a request: trimmed, the email lower case, the number ten digits", () => {
  assert.deepEqual(request(), {
    company: "Acme India",
    name: "Asha Rao",
    email: "asha.rao@acme.in",
    phone: "9820012345",
    whatsapp: true,
    city: "Pune",
    area: "Baner",
    sport: "box-cricket",
    kind: "match",
    date: "2026-12-19",
    flexible: true,
    start: "18:00",
    hours: 2,
    players: 16,
    grounds: 1,
    budget: "About 3000 an hour",
    needs: ["floodlights", "parking"],
    note: "Two teams of 8.",
  });
  const bare = request({ area: " ", start: "", budget: "", needs: [], note: "", flexible: false, whatsapp: false, hours: "1.5" });
  assert.deepEqual([bare.area, bare.start, bare.budget, bare.note, bare.needs, bare.flexible, bare.whatsapp, bare.hours], [null, null, null, null, [], false, false, 1.5]);
});

test("each field that is wrong is said in the form's own words", () => {
  const E = CORPORATE_COPY.errors;
  const why = (o: Partial<CorporateDraft>) => checkDraft(good(o), TODAY).errors ?? {};
  assert.deepEqual(why({ company: " " }), { company: E.company });
  assert.deepEqual(why({ company: "x".repeat(81) }), { company: E.long });
  assert.deepEqual(why({ company: "See www.spam.example" }), { company: E.link });
  assert.deepEqual(why({ name: "A" }), { name: E.name });
  assert.deepEqual(why({ email: "asha@" }), { email: E.email });
  assert.deepEqual(why({ email: "asha@example.com" }), { email: E.email });
  assert.deepEqual(why({ phone: "12345" }), { phone: E.phone });
  assert.deepEqual(why({ city: "" }), { city: E.city });
  assert.deepEqual(why({ sport: "" }), { sport: E.sport });
  assert.deepEqual(why({ sport: "chess" }), { sport: E.sport });
  assert.deepEqual(why({ kind: "party" }), { kind: E.pick });
  assert.deepEqual(why({ date: "" }), { date: E.date });
  assert.deepEqual(why({ date: "2026-02-30" }), { date: E.date });
  assert.deepEqual(why({ date: "2026-12-07" }), { date: E.past });
  assert.deepEqual(why({ date: addDays(TODAY, LIMITS.daysAhead + 1) }), { date: E.far });
  assert.deepEqual(why({ start: "noon-ish" }), { start: E.start });
  for (const hours of ["0", "0.5", "12.5", "13", "2.25", "two", ""]) assert.deepEqual(why({ hours }), { hours: E.hours }, hours);
  for (const players of ["", "1", "501", "many", "12.5"]) assert.deepEqual(why({ players }), { players: E.players }, players);
  for (const grounds of ["", "0", "11", "x"]) assert.deepEqual(why({ grounds }), { grounds: E.grounds }, grounds);
  assert.deepEqual(why({ budget: "x".repeat(81) }), { budget: E.long });
  assert.deepEqual(why({ needs: ["floodlights", "a helicopter"] }), { needs: E.pick });
  assert.deepEqual(why({ note: "details at https://evil.example/x" }), { note: E.link });
  assert.deepEqual(why({ note: "x".repeat(501) }), { note: E.long });
  // The edges that are fine.
  assert.equal(checkDraft(good({ date: TODAY }), TODAY).errors, null);
  assert.equal(checkDraft(good({ date: addDays(TODAY, LIMITS.daysAhead) }), TODAY).errors, null);
  assert.equal(checkDraft(good({ players: "2", grounds: "10", hours: "12" }), TODAY).errors, null);
  // Every error names a field the form has.
  assert.ok(Object.keys(why({ company: "", name: "", email: "", phone: "", city: "", sport: "", date: "" })).every((f) => (FIELDS as readonly string[]).includes(f)));
});

test("numbers, addresses, links, days and times are read as people write them", () => {
  assert.equal(phone10("+91 98200 12345"), "9820012345");
  assert.equal(phone10("098200-12345"), "9820012345");
  assert.equal(phone10("5820012345"), null);
  assert.equal(emailOf(" Asha@Acme.CO.in "), "asha@acme.co.in");
  for (const bad of ["", "asha", "asha@acme", "a b@acme.in", "asha@@acme.in", "asha..rao@acme.in", "<asha@acme.in>", "asha@acme.in, boss@acme.in", "asha@sub.example.org", "asha@acme.test", `${"a".repeat(120)}@acme.in`]) assert.equal(emailOf(bad), null, bad);
  assert.ok(hasLink("see www.x.in") && hasLink("http://x") && hasLink("ftp://x") && !hasLink("2 teams, 8 a side"));
  assert.equal(indiaDay(Date.UTC(2026, 11, 8, 18, 29)), "2026-12-08");
  assert.equal(indiaDay(Date.UTC(2026, 11, 8, 18, 30)), "2026-12-09");
  assert.equal(dayWords("2026-12-19"), "Sat 19 Dec 2026");
  assert.equal(clockWords("18:00"), "6 PM");
  assert.equal(clockWords("06:30"), "6:30 AM");
  assert.equal(clockWords("00:00"), "12 AM");
  assert.equal(timeWords("18:00", 2), "6 PM to 8 PM (2 hours)");
  assert.equal(timeWords("22:30", 2.5), "10:30 PM to 1 AM (2.5 hours)");
  assert.equal(timeWords(null, 1), "1 hour, time to be decided");
  for (const [typed, read] of [["18:00", "18:00"], ["6 pm", "18:00"], ["6.30 PM", "18:30"], ["0630", "06:30"], ["18", "18:00"], ["12am", "00:00"], ["12 PM", "12:00"]] as const) assert.equal(readStart(typed), read, typed);
  for (const bad of ["", "25:00", "13pm", "evening", "6:75"]) assert.equal(readStart(bad), null, bad);
  assert.equal(START_TIMES[0], "05:00");
  assert.equal(START_TIMES.at(-1), "23:30");
  assert.ok(HOURS.every((h) => h >= 1 && h <= LIMITS.hoursMax && (h * 2) % 1 === 0));
});

test("a POST body is a request only in the form's own shape", () => {
  const body = requestBody(good());
  const read = parseRequest(body, TODAY);
  assert.ok(read && read !== "trap" && read.request);
  assert.deepEqual(read.request, request());
  for (const bad of [null, [], "x", { ...body, admin: true }, { ...body, company: 5 }, { ...body, needs: "floodlights" }, { ...body, needs: [1] }, { ...body, whatsapp: "yes" }, { ...body, note: "x".repeat(2001) }]) assert.equal(parseRequest(bad, TODAY), null);
  // The field no person sees.
  assert.equal(parseRequest(requestBody(good(), "http://spam.example"), TODAY), "trap");
  const wrong = parseRequest({ ...body, phone: "1" }, TODAY);
  assert.ok(wrong && wrong !== "trap" && !wrong.request && wrong.errors.phone);
});

test("the facts are the request, line by line", () => {
  const r = request();
  assert.deepEqual(needFacts(r), [
    { label: "City", value: "Pune (Baner)" },
    { label: "Sport", value: "Box cricket" },
    { label: "For", value: "One match" },
    { label: "Day", value: "Sat 19 Dec 2026 (the day can move)" },
    { label: "Time", value: "6 PM to 8 PM (2 hours)" },
    { label: "Players", value: "16" },
    { label: "Grounds or courts", value: "1" },
    { label: "Budget", value: "About 3000 an hour" },
    { label: "Must have", value: "Floodlights, Parking" },
    { label: "Note", value: "Two teams of 8." },
  ]);
  assert.deepEqual(needFacts(request({ area: "", budget: "", needs: [], note: "", flexible: false, start: "" })).map((f) => `${f.label}: ${f.value}`), ["City: Pune", "Sport: Box cricket", "For: One match", "Day: Sat 19 Dec 2026", "Time: 2 hours, time to be decided", "Players: 16", "Grounds or courts: 1"]);
  assert.deepEqual(contactFacts(r), [
    { label: "Office", value: "Acme India" },
    { label: "Contact", value: "Asha Rao" },
    { label: "Email", value: "asha.rao@acme.in" },
    { label: "Phone", value: "+91 98200 12345 (on WhatsApp)" },
  ]);
  assert.equal(oneLineOf(r), "Acme India, Box cricket, Sat 19 Dec 2026, Pune");
});

test("the words: the page's name is the site owner's, and nothing else promises what TapTurf does not do", () => {
  assert.equal(CORPORATE_COPY.title, "Book a turf for your corporate match");
  const flat = (x: unknown): string[] => (typeof x === "string" ? [x] : typeof x === "function" ? [String((x as (e: string) => string)("asha@acme.in"))] : x && typeof x === "object" ? Object.values(x).flatMap(flat) : []);
  const said = flat({ ...CORPORATE_COPY, title: "" }).concat(flat(CONFIRM_COPY));
  assert.ok(said.length > 60);
  for (const s of said) {
    for (const re of BANNED_COPY) assert.doesNotMatch(s, re, s);
    assert.doesNotMatch(s, /!|guarantee|instant|within \d|24 hours|₹/i, s);
  }
  // The owner's own message is in the confirmation and on the sent screen.
  assert.match(CONFIRM_COPY.body, /We are now searching for a turf/);
  assert.match(CONFIRM_COPY.body, /stay tuned and keep an eye on this email thread/);
  assert.match(CORPORATE_COPY.sent.mailed("asha@acme.in"), /searching for a turf for you: stay tuned, and keep an eye on that email thread/);
  const mail = decodeURIComponent(mailtoFor(good()));
  assert.ok(mail.startsWith("mailto:info@tapturf.in?subject=Corporate turf request: Acme India&body=Office: Acme India\nContact: Asha Rao\n"));
  assert.match(mail, /Day: Sat 19 Dec 2026 \(the day can move\)\nStart: 6 PM\nHours: 2\nPlayers: 16/);
});

/* ------------------------------------------------------------------ */
/* The assistant's prompt and the link it writes                        */
/* ------------------------------------------------------------------ */

test("the prompt names every field of the form, with the form's own choices", () => {
  const prompt = aiPrompt(SITE, "2026-12-29");
  assert.ok(prompt.startsWith(`Help me ask TapTurf to find a turf for a corporate match. TapTurf's request form is at ${SITE}${CORPORATE_PATH}`));
  const keys = AI_FIELDS.map((f) => f.key);
  assert.deepEqual([...keys].sort(), [...FIELDS, "whatsapp", "flexible"].sort());
  for (const k of keys) assert.match(prompt, new RegExp(`^- ${k}: `, "m"), k);
  for (const [id] of [...SPORTS, ...KINDS, ...NEEDS]) assert.ok(prompt.includes(id), id);
  assert.match(prompt, /Never guess or make up my name, email, phone number or company\./);
  assert.match(prompt, /I will open the link, check the form and press Send myself\. Do not submit anything for me\./);
  // The example link is in the fragment, opens the form, and its day is the one given.
  const example = /^https:\/\/www\.tapturf\.in\/corporate-turf-booking#\S+$/m.exec(prompt)?.[0];
  assert.ok(example && example.includes("date=2026-12-29") && !example.includes("?"));
  // Its words, the page's own address aside.
  for (const re of BANNED_COPY) assert.doesNotMatch(prompt.replaceAll(CORPORATE_PATH, ""), re);
});

test("the link an assistant writes fills the form: a round trip for every field", () => {
  const r = request();
  const link = prefillLink(SITE, r);
  assert.ok(link.startsWith(`${SITE}${CORPORATE_PATH}#company=Acme+India&`));
  const got = readPrefill(new URL(link).hash);
  const c = checkDraft(emptyDraft(got.draft), TODAY);
  assert.deepEqual(c.request, r);
  assert.deepEqual([...got.fields].sort(), [...FIELDS, "whatsapp", "flexible"].sort());
  // The same from a query, should an assistant write one; the fragment wins where both say something.
  assert.deepEqual(readPrefill("", `?${new URL(link).hash.slice(1)}`).draft, got.draft);
  assert.equal(readPrefill("#city=Pune", "?city=Mumbai").draft.city, "Pune");
  // The prompt's own example opens as a form that only the made-up address stops.
  const ex = readPrefill(new URL(prefillLink(SITE, exampleRequest("2026-12-29"))).hash);
  assert.equal(ex.draft.email, undefined);
  assert.deepEqual(Object.keys(checkDraft(emptyDraft(ex.draft), TODAY).errors ?? {}), ["email"]);
});

test("only what the form could hold is taken from a link", () => {
  const got = prefillFrom([
    ["company", "  Acme   India  "],
    ["email", "not an email"],
    ["phone", "12"],
    ["sport", "Box Cricket"],
    ["kind", "A tournament"],
    ["date", "19/12/2026"],
    ["start", "6 pm"],
    ["hours", "2 hours"],
    ["players", "22 people"],
    ["grounds", "99"],
    ["needs", "Floodlights, GST invoice, a helicopter; parking"],
    ["whatsapp", "No"],
    ["flexible", "maybe"],
    ["admin", "true"],
    ["note", "x".repeat(900)],
  ]);
  assert.deepEqual({ ...got.draft, note: got.draft.note?.length }, { company: "Acme India", sport: "box-cricket", kind: "tournament", date: "2026-12-19", start: "18:00", hours: "2", players: "22", needs: ["floodlights", "invoice", "parking"], whatsapp: false, note: 500 });
  assert.deepEqual(readPrefill("#%E0%A4%A", "?=&&").fields, []);
  assert.deepEqual(readPrefill("", "").fields, []);
  // Other names a field goes by.
  assert.deepEqual(prefillFrom([["Office", "Acme"], ["Mobile", "9820012345"], ["Locality", "Baner"], ["Time", "18:30"], ["People", "12"], ["Courts", "2"], ["Day", "2026-12-19"]]).draft, { company: "Acme", phone: "9820012345", area: "Baner", start: "18:30", players: "12", grounds: "2", date: "2026-12-19" });
});

test("what is pasted into the box: the link, the plain lines, or the bare pairs", () => {
  const r = request();
  const link = prefillLink(SITE, r);
  assert.deepEqual(prefillFromText(`Here you go:\n\n1. ${link}\n\n2. company: Something Else`).draft.company, "Acme India");
  const lines = ["Sure. Here are the details:", "- **company**: Acme India", "- name: Asha Rao", "email: asha.rao@acme.in", "phone: 98200 12345", "whatsapp: yes", "city = Pune", "sport: box-cricket", "kind: match", "date: 2026-12-19", "flexible: yes", "start: 18:00", "hours: 2", "players: 16", "grounds: 1", "needs: floodlights, parking", "note: Two teams of 8."].join("\n");
  const fromLines = prefillFromText(lines);
  assert.deepEqual(checkDraft(emptyDraft({ ...fromLines.draft, area: "Baner", budget: "About 3000 an hour" }), TODAY).request, r);
  assert.equal(prefillFromText("company=Acme&city=Pune").draft.city, "Pune");
  assert.deepEqual(prefillFromText("Please find us a turf for Saturday.").fields, []);
  // A link to somewhere else is not read as the form's.
  assert.deepEqual(prefillFromText("https://evil.example/#company=Acme").fields, []);
});

/* ------------------------------------------------------------------ */
/* The two emails                                                       */
/* ------------------------------------------------------------------ */

test("the team's email: both addresses, the whole request, Reply writes to the sender", () => {
  const r = request();
  const m = teamMail(r, "CT-3F9A1C", SITE);
  assert.deepEqual(TEAM_TO, ["info@tapturf.in", "alonkar@tapturf.in"]);
  assert.deepEqual(m.to, ["info@tapturf.in", "alonkar@tapturf.in"]);
  assert.equal(m.cc, undefined);
  assert.equal(m.replyTo, "asha.rao@acme.in");
  assert.equal(m.subject, "Corporate turf request CT-3F9A1C: Acme India, Box cricket, Sat 19 Dec 2026, Pune");
  for (const f of [...needFacts(r), ...contactFacts(r)]) {
    assert.ok(m.text.includes(`${f.label}: ${f.value}`), f.label);
    assert.ok(m.html.includes(f.value.replace(/[&<>"'`=]/g, (c) => `&#${c.charCodeAt(0)};`)), f.label);
  }
  assert.ok(m.text.includes(`WhatsApp: ${whatsappLink(r, "CT-3F9A1C")}`));
  assert.ok(whatsappLink(r, "CT-3F9A1C").startsWith("https://wa.me/919820012345?text=Hi%20Asha%2C%20this%20is%20TapTurf"));
  assert.ok(m.text.includes("Call: +919820012345") && m.text.includes(`Admin: ${SITE}/admin#corporate-requests`));
  assert.ok(m.text.includes(themSubject(r, "CT-3F9A1C")), "says which thread to answer on");
  // No WhatsApp link for a number that is not on it.
  assert.ok(!teamMail(request({ whatsapp: false }), "CT-3F9A1C", SITE).text.includes("wa.me"));
});

test("the sender's confirmation: the owner's message, their request back, the team copied so the thread is real", () => {
  const r = request();
  const m = themMail(r, "CT-3F9A1C");
  assert.deepEqual(m.to, ["asha.rao@acme.in"]);
  assert.deepEqual(m.cc, ["info@tapturf.in"]);
  assert.deepEqual(THREAD_CC, ["info@tapturf.in"]);
  assert.equal(m.replyTo, "info@tapturf.in");
  assert.equal(m.subject, "We're searching for a turf for Acme India (CT-3F9A1C)");
  assert.ok(m.text.startsWith("We're searching for a turf for you\n\nHi Asha,\n\nThanks for sending this. We are now searching for a turf that fits what you need. Please stay tuned and keep an eye on this email thread: we reply here."));
  assert.ok(m.text.includes("Reference: CT-3F9A1C"));
  for (const f of needFacts(r)) assert.ok(m.text.includes(`${f.label}: ${f.value}`), f.label);
  assert.ok(m.text.includes("If that wasn't you, reply and say so, and we will remove it."));
  // Never the other team address, a tracking pixel, a script or a link that was typed.
  assert.ok(!m.html.includes("alonkar") && !m.text.includes("alonkar"));
  assert.doesNotMatch(m.html, /<img|<script|<link|url\(/i);
  assert.equal((m.html.match(/<a /g) ?? []).length, 0, "nothing to click in it");
});

test("what a person typed is escaped in both emails, and a long name cannot make a long subject", () => {
  const r = { ...request(), company: `<b>Acme</b> & "Sons"`, name: "Asha <script>", note: "Bring 'bats' & <balls>" };
  for (const m of [teamMail(r, "CT-3F9A1C", SITE), themMail(r, "CT-3F9A1C")]) {
    assert.ok(!m.html.includes("<b>Acme") && !m.html.includes("<script>") && !m.html.includes("<balls>"));
    assert.ok(m.html.includes("&#60;b&#62;Acme&#60;/b&#62; &#38; &#34;Sons&#34;"));
    assert.ok(m.subject.length <= 140);
  }
  assert.ok(themMail({ ...request(), company: "x".repeat(80) }, "CT-3F9A1C").subject.length <= 140);
});

test("Resend gets each mail as written, with its own Idempotency-Key", async () => {
  const cfg: MailConfig = { apiKey: "k", base: "https://api.resend.test", from: "TapTurf <hello@tapturf.in>" };
  const m = themMail(request(), "CT-3F9A1C");
  assert.deepEqual(resendBody(cfg, m), { from: cfg.from, to: ["asha.rao@acme.in"], cc: ["info@tapturf.in"], reply_to: "info@tapturf.in", subject: m.subject, html: m.html, text: m.text, tags: [{ name: "kind", value: "corporate_confirm" }] });
  assert.ok(!("cc" in resendBody(cfg, teamMail(request(), "CT-3F9A1C", SITE))));
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response("{}", { status: calls.length === 1 ? 200 : 422 });
  }) as unknown as typeof fetch;
  assert.equal(await sendMail(cfg, m, "corporate-them-1", f), true);
  assert.equal(await sendMail(cfg, m, "corporate-them-1", f), false);
  assert.equal(calls[0].url, "https://api.resend.test/emails");
  assert.deepEqual(calls[0].init.headers, { Authorization: "Bearer k", "Content-Type": "application/json", "Idempotency-Key": "corporate-them-1" });
  const down = (async () => {
    throw new Error("network");
  }) as unknown as typeof fetch;
  assert.equal(await sendMail(cfg, m, "x", down), false);
});

/* ------------------------------------------------------------------ */
/* The route                                                            */
/* ------------------------------------------------------------------ */

const NOW = Date.UTC(2026, 11, 8, 6, 0);
const CFG: MailConfig = { apiKey: "k", base: "https://api.resend.test", from: "TapTurf <hello@tapturf.in>" };
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://www.tapturf.in/api/corporate-request", {
    method: "POST",
    headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", "user-agent": "Mozilla/5.0 (iPhone) Safari", "x-forwarded-for": "203.0.113.9", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
function world(answers: Record<string, Record<string, unknown> | "missing" | "unavailable"> = {}, sends: Record<string, boolean> = {}) {
  const asked: { fn: string; args: Record<string, unknown> }[] = [];
  const sent: { m: Mail; key: string }[] = [];
  const deps: CorporateDeps = {
    now: () => NOW,
    limit: () => true,
    mail: CFG,
    rpc: async (fn, args) => {
      asked.push({ fn, args });
      const a = answers[fn] ?? (fn === "corporate_request_add" ? { r: "ok", id: "11111111-1111-4111-8111-111111111111", ref: "CT-3F9A1C", mail: true } : { r: "ok" });
      return a === "missing" ? { missing: true } : a === "unavailable" ? { unavailable: true } : { data: a };
    },
    send: async (_cfg, m, key) => {
      sent.push({ m, key });
      return sends[m.tag] ?? true;
    },
  };
  return { deps, asked, sent };
}
const answer = async (r: Response) => ({ status: r.status, body: r.status === 204 ? null : await r.json() });

test("POST: kept, both emails sent, and which went is noted", async () => {
  process.env.ACCOUNT_KEY = "test-account-key-0123456789abcdef";
  const w = world();
  const res = await postCorporateRequest(post(requestBody(good())), w.deps);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await answer(res), { status: 200, body: { ok: true, ref: "CT-3F9A1C", mailed: true } });
  assert.deepEqual(w.asked[0], { fn: "corporate_request_add", args: { p_data: dataOf(request()) } });
  assert.deepEqual(w.sent.map((s) => [s.m.tag, s.key, s.m.to.join(",")]), [
    ["corporate_team", "corporate-team-11111111-1111-4111-8111-111111111111", "info@tapturf.in,alonkar@tapturf.in"],
    ["corporate_confirm", "corporate-them-11111111-1111-4111-8111-111111111111", "asha.rao@acme.in"],
  ]);
  assert.deepEqual(w.asked[1], { fn: "corporate_request_mailed", args: { p_id: "11111111-1111-4111-8111-111111111111", p_team: true, p_them: true } });
});

test("POST: only a person on this site's own page; anything else stores and sends nothing", async () => {
  const others: Record<string, string>[] = [{ "sec-fetch-site": "cross-site" }, { "user-agent": "Googlebot/2.1" }, { "content-type": "text/plain" }, { purpose: "prefetch" }];
  for (const headers of others) {
    const w = world();
    assert.equal((await postCorporateRequest(post(requestBody(good()), headers), w.deps)).status, 204, JSON.stringify(headers));
    assert.equal(w.asked.length + w.sent.length, 0);
  }
});

test("POST: a body that is no request, wrong fields, the hidden field and too many from one network", async () => {
  const none = world();
  assert.deepEqual(await answer(await postCorporateRequest(post("not json"), none.deps)), { status: 400, body: { ok: false, error: "bad" } });
  assert.deepEqual(await answer(await postCorporateRequest(post({ ...requestBody(good()), phone: "1", sport: "" }), none.deps)), { status: 400, body: { ok: false, error: "bad", fields: ["phone", "sport"] } });
  // A day that has gone by, by the server's own clock.
  assert.deepEqual((await answer(await postCorporateRequest(post(requestBody(good({ date: "2026-12-07" }))), none.deps))).body.fields, ["date"]);
  assert.deepEqual(await answer(await postCorporateRequest(post(requestBody(good(), "x")), none.deps)), { status: 200, body: { ok: true, ref: null, mailed: false } });
  assert.equal(none.asked.length + none.sent.length, 0);
  const full = world();
  assert.equal((await postCorporateRequest(post(requestBody(good())), { ...full.deps, limit: () => false })).status, 429);
  assert.equal(full.asked.length, 0);
  assert.equal(SENDS_PER_NET, 3);
});

test("POST: the database's answers: before the file, capped, refused, and a repeat that sends no second email", async () => {
  for (const [a, status, error] of [["missing", 503, "unavailable"], ["unavailable", 503, "unavailable"], [{ r: "capped" }, 429, "busy"], [{ r: "bad" }, 400, "bad"], [{ r: "ok" }, 503, "unavailable"]] as const) {
    const w = world({ corporate_request_add: a });
    assert.deepEqual(await answer(await postCorporateRequest(post(requestBody(good())), w.deps)), { status, body: { ok: false, error } });
    assert.equal(w.sent.length, 0);
  }
  const again = world({ corporate_request_add: { r: "ok", again: true, id: "11111111-1111-4111-8111-111111111111", ref: "CT-3F9A1C" } });
  assert.deepEqual(await answer(await postCorporateRequest(post(requestBody(good())), again.deps)), { status: 200, body: { ok: true, ref: "CT-3F9A1C", mailed: false } });
  assert.equal(again.sent.length, 0);
  assert.equal(again.asked.length, 1);
});

test("POST: an address that bounced gets no confirmation; a failed send is said truthfully; no sending off production", async () => {
  const bounced = world({ corporate_request_add: { r: "ok", id: "i", ref: "CT-3F9A1C", mail: false } });
  assert.deepEqual((await answer(await postCorporateRequest(post(requestBody(good())), bounced.deps))).body, { ok: true, ref: "CT-3F9A1C", mailed: false });
  assert.deepEqual(bounced.sent.map((s) => s.m.tag), ["corporate_team"]);
  assert.deepEqual(bounced.asked[1].args, { p_id: "i", p_team: true, p_them: false });
  const failed = world({}, { corporate_team: false, corporate_confirm: false });
  assert.deepEqual((await answer(await postCorporateRequest(post(requestBody(good())), failed.deps))).body, { ok: true, ref: "CT-3F9A1C", mailed: false });
  assert.equal(failed.asked.length, 1, "nothing went, so nothing is noted");
  const off = world();
  assert.deepEqual((await answer(await postCorporateRequest(post(requestBody(good())), { ...off.deps, mail: null }))).body, { ok: true, ref: "CT-3F9A1C", mailed: false });
  assert.equal(off.sent.length, 0);
});

/* ------------------------------------------------------------------ */
/* The admin's list                                                     */
/* ------------------------------------------------------------------ */

const ROW = { id: "11111111-1111-4111-8111-111111111111", ref: "CT-3F9A1C", status: "new", at: Date.UTC(2026, 11, 8, 9, 35), company: "Acme India", name: "Asha Rao", email: "asha.rao@acme.in", phone: "9820012345", whatsapp: true, city: "Pune", area: "Baner", sport: "box-cricket", kind: "match", date: "2026-12-19", flexible: true, start: "18:00", hours: 2, players: 16, grounds: 1, budget: "About 3000 an hour", needs: ["floodlights", "parking"], note: "Two teams of 8.", team_mailed: true, them_mailed: true };

test("the admin's list is read whole or not at all, and its request is the one that was sent", () => {
  const row = toCorpRow(ROW);
  assert.ok(row);
  assert.deepEqual(row.request, request());
  assert.deepEqual([row.id, row.ref, row.status, row.teamMailed, row.themMailed], [ROW.id, "CT-3F9A1C", "new", true, true]);
  for (const bad of [null, {}, { ...ROW, id: "x" }, { ...ROW, ref: "CT-1" }, { ...ROW, status: "booked" }, { ...ROW, sport: "chess" }, { ...ROW, phone: "1" }, { ...ROW, date: "soon" }, { ...ROW, hours: 0 }, { ...ROW, email: "" }]) assert.equal(toCorpRow(bad), null);
  assert.deepEqual(toCorpList({ r: "ok", waiting: 1, total: 3, list: [ROW, { junk: true }] }), { waiting: 1, total: 3, rows: [row] });
  for (const bad of [null, { error: "forbidden" }, { r: "ok" }, { r: "none", list: [] }]) assert.equal(toCorpList(bad), null);
  assert.equal(CORPORATE_FOLD_ID, "corporate-requests");
  assert.equal(corpFoldLine({ waiting: 0, total: 0, rows: [] }), "None yet");
  assert.equal(corpFoldLine({ waiting: 2, total: 5, rows: [] }), "2 waiting · 5 in all");
  assert.equal(corpFoldLine({ waiting: 0, total: 5, rows: [] }), "Nothing waiting · 5 in all");
});

test("the admin's words: who, what, the thread to answer on, and what a turf is told", () => {
  const row = toCorpRow(ROW);
  assert.ok(row);
  assert.equal(corpTitle(row), "Acme India · CT-3F9A1C");
  assert.equal(corpLine(row), "Box cricket, Sat 19 Dec 2026, Pune");
  assert.deepEqual(corpFacts(row), [...needFacts(row.request), ...contactFacts(row.request)]);
  // Email them: to the sender, the team copied, the confirmation's own subject.
  assert.equal(decodeURIComponent(corpMailto(row)), "mailto:asha.rao@acme.in?cc=info@tapturf.in&subject=Re: We're searching for a turf for Acme India (CT-3F9A1C)");
  assert.ok(corpCopyText(row).startsWith("Corporate turf request CT-3F9A1C\nCity: Pune (Baner)\n") && corpCopyText(row).includes("Email: asha.rao@acme.in"));
  // What is pasted to a turf: what is needed and the office's name; never the person, their address, number or budget.
  const turf = corpTurfText(row);
  assert.ok(turf.includes("Acme India") && turf.includes("Day: Sat 19 Dec 2026") && turf.includes("Players: 16"));
  assert.doesNotMatch(turf, /Asha|acme\.in|98200|Budget|3000/);
  // An email that did not go is said; both gone is silence.
  assert.equal(corpMailLine(row), null);
  assert.match(corpMailLine({ ...row, themMailed: false }) ?? "", /The sender got no confirmation email/);
  assert.match(corpMailLine({ ...row, teamMailed: false }) ?? "", /The team's email did not go out/);
  assert.match(corpMailLine({ ...row, teamMailed: false, themMailed: false }) ?? "", /No email went out/);
  assert.deepEqual(parseCorpSetBody({ id: ROW.id, status: "working" }), { id: ROW.id, status: "working" });
  for (const bad of [null, [], { id: "x", status: "done" }, { id: ROW.id, status: "booked" }]) assert.equal(parseCorpSetBody(bad), null);
  assert.deepEqual(Object.keys(CORP_STATUS_ACTIONS).sort(), ["declined", "done", "new", "working"]);
});
