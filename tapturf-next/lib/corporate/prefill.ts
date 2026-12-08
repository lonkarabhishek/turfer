import { CORPORATE_PATH, HOURS, KINDS, LIMITS, NEEDS, SPORTS, emailOf, isDay, oneLine, phone10, readStart, type CorporateDraft, type CorporateField, type CorporateRequest } from "./request";

/**
 * The form filled in by an assistant (the site owner, 8 Dec 2026: "Make it
 * ai friendly maybe they are using ai to find and book ... at the top give
 * a prompt for them to put into copilot or chatgpt or claude for them to
 * automate this form filling"). A chat assistant cannot press buttons on a
 * web page, but it can write a link. So the page shows a prompt
 * (aiPrompt) that has the assistant ask for each field and answer with (1)
 * a link to the page whose fragment carries the answers and (2) the same
 * answers as plain lines. Opening the link fills the form (readPrefill);
 * pasting either the link or the lines into the page's box does the same.
 * A person still reads the form and presses Send: nothing is sent by a
 * link.
 *
 * The answers ride in the link's fragment (after #), never its query: a
 * fragment is not sent to any server, so a name, an email and a phone
 * number in it reach no log and no analytics; the page reads it and takes
 * it off the address at once. A query is read too (an assistant may write
 * one) and taken off the same way.
 *
 * Only values the form itself could hold are taken: a sport or a need by
 * its id or its label, a day as YYYY-MM-DD (or DD-MM-YYYY), a time as
 * people write it. Anything else is left for the person to fill in. Pure
 * (npm run test:corporate).
 */

/** Other names an assistant or a person may give a field. */
const ALIASES: Record<string, CorporateField | "whatsapp" | "flexible"> = {
  company: "company",
  office: "company",
  organisation: "company",
  organization: "company",
  name: "name",
  contact: "name",
  email: "email",
  phone: "phone",
  mobile: "phone",
  whatsapp: "whatsapp",
  city: "city",
  area: "area",
  locality: "area",
  sport: "sport",
  kind: "kind",
  type: "kind",
  date: "date",
  day: "date",
  flexible: "flexible",
  start: "start",
  time: "start",
  hours: "hours",
  duration: "hours",
  players: "players",
  people: "players",
  grounds: "grounds",
  courts: "grounds",
  budget: "budget",
  needs: "needs",
  note: "note",
  notes: "note",
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** A choice by its id or its label, however it is cased or hyphenated. */
function pick(list: readonly (readonly [string, string, ...string[]])[], raw: string): string | null {
  const v = norm(raw);
  if (!v) return null;
  return list.find(([id, label]) => norm(id) === v || norm(label) === v)?.[0] ?? null;
}

const yes = (raw: string): boolean | null => (/^(?:yes|y|true|1)$/i.test(raw.trim()) ? true : /^(?:no|n|false|0)$/i.test(raw.trim()) ? false : null);

/** "2026-12-12", or "12-12-2026" and "12/12/2026" (day first, as India writes it). */
function readDay(raw: string): string | null {
  const s = raw.trim();
  if (isDay(s)) return s;
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (!m) return null;
  const day = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return isDay(day) ? day : null;
}

const wholeIn = (raw: string, min: number, max: number): string | null => {
  const m = /^\s*(\d{1,4})\b/.exec(raw);
  const n = m ? Number(m[1]) : NaN;
  return n >= min && n <= max ? String(n) : null;
};

export type Prefill = { draft: Partial<CorporateDraft>; fields: (CorporateField | "whatsapp" | "flexible")[] };

/** Key and value pairs as a draft: only what the form could hold. */
export function prefillFrom(pairs: Iterable<readonly [string, string]>): Prefill {
  const draft: Partial<CorporateDraft> = {};
  const take = <K extends keyof CorporateDraft>(k: K, v: CorporateDraft[K] | null) => {
    if (v !== null && v !== "" && !(k in draft)) draft[k] = v;
  };
  for (const [rawKey, rawValue] of pairs) {
    const key = ALIASES[norm(rawKey).replace(/ /g, "")];
    const value = oneLine(String(rawValue ?? "")).slice(0, 600);
    if (!key || !value) continue;
    switch (key) {
      case "company":
        take("company", value.slice(0, LIMITS.company));
        break;
      case "name":
        take("name", value.slice(0, LIMITS.name));
        break;
      case "email":
        take("email", emailOf(value));
        break;
      case "phone":
        take("phone", phone10(value));
        break;
      case "whatsapp":
        take("whatsapp", yes(value));
        break;
      case "city":
        take("city", value.slice(0, LIMITS.city));
        break;
      case "area":
        take("area", value.slice(0, LIMITS.area));
        break;
      case "sport":
        take("sport", pick(SPORTS, value));
        break;
      case "kind":
        take("kind", pick(KINDS, value));
        break;
      case "date":
        take("date", readDay(value));
        break;
      case "flexible":
        take("flexible", yes(value));
        break;
      case "start":
        take("start", readStart(value));
        break;
      case "hours": {
        const m = /^\s*(\d{1,2}(?:\.[05])?)\b/.exec(value);
        const n = m ? Number(m[1]) : NaN;
        take("hours", n >= 1 && n <= LIMITS.hoursMax ? String(n) : null);
        break;
      }
      case "players":
        take("players", wholeIn(value, LIMITS.playersMin, LIMITS.players));
        break;
      case "grounds":
        take("grounds", wholeIn(value, 1, LIMITS.grounds));
        break;
      case "budget":
        take("budget", value.slice(0, LIMITS.budget));
        break;
      case "needs": {
        const ids = [...new Set(value.split(/[,;|]/).map((x) => pick(NEEDS, x)).filter((x): x is string => !!x))];
        if (ids.length && !("needs" in draft)) draft.needs = ids;
        break;
      }
      case "note":
        take("note", value.slice(0, LIMITS.note));
        break;
    }
  }
  return { draft, fields: Object.keys(draft) as Prefill["fields"] };
}

const pairsOf = (params: string): [string, string][] => {
  try {
    return [...new URLSearchParams(params.replace(/^[#?]/, "")).entries()];
  } catch {
    return [];
  }
};

/** What an address's fragment and query carry (the fragment first: it is the one the prompt asks for). */
export function readPrefill(hash: string, search = ""): Prefill {
  return prefillFrom([...pairsOf(hash), ...pairsOf(search)]);
}

/**
 * What was pasted into the page's box: the link the assistant gave (its
 * fragment or query), or bare "key=value&key=value", or lines such as
 * "company: Acme India" (a list mark or bold marks in front are fine).
 */
export function prefillFromText(text: string): Prefill {
  const t = text.slice(0, 6000);
  const link = /https?:\/\/[^\s<>"')\]]+/i.exec(t);
  if (link && link[0].includes(CORPORATE_PATH)) {
    const at = link[0].search(/[#?]/);
    const got = at < 0 ? null : prefillFrom(link[0].slice(at + 1).split(/[#?]/).flatMap(pairsOf));
    if (got && got.fields.length) return got;
  }
  // The bare pairs, as they sit after the # of the link.
  if (/^[#?]?[a-z]+=[^\s&]*(?:&[a-z]+=[^\s&]*)+$/i.test(t.trim())) return readPrefill(t.trim());
  const lines: [string, string][] = [];
  for (const raw of t.split(/\r?\n/)) {
    const m = /^[\s>*•\-\d.)]*\**\s*([A-Za-z][A-Za-z ]{1,20}?)\s*\**\s*[:=]\s*\**\s*(.+?)\s*\**\s*$/.exec(raw);
    if (m) lines.push([m[1], m[2]]);
  }
  return prefillFrom(lines);
}

/** The link that opens the form with a request's details in it (the answers in the fragment). */
export function prefillLink(site: string, r: Partial<CorporateRequest>): string {
  const q = new URLSearchParams();
  const put = (k: string, v: unknown) => {
    if (v === null || v === undefined || v === "") return;
    q.set(k, typeof v === "boolean" ? (v ? "yes" : "no") : String(v));
  };
  put("company", r.company);
  put("name", r.name);
  put("email", r.email);
  put("phone", r.phone);
  put("whatsapp", r.whatsapp);
  put("city", r.city);
  put("area", r.area);
  put("sport", r.sport);
  put("kind", r.kind);
  put("date", r.date);
  put("flexible", r.flexible);
  put("start", r.start);
  put("hours", r.hours);
  put("players", r.players);
  put("grounds", r.grounds);
  put("budget", r.budget);
  put("needs", r.needs?.length ? r.needs.join(",") : null);
  put("note", r.note);
  return `${site}${CORPORATE_PATH}#${q.toString()}`;
}

const ids = (list: readonly (readonly [string, ...string[]])[]) => list.map(([id]) => id).join(", ");

/** What each field of the link is, for the prompt and for the page's own notes to assistants: built from the form's lists, so it cannot drift from them. */
export const AI_FIELDS: { key: string; what: string; optional?: boolean }[] = [
  { key: "company", what: "office or company name" },
  { key: "name", what: "my name" },
  { key: "email", what: "my work email" },
  { key: "phone", what: "my 10-digit Indian mobile number" },
  { key: "whatsapp", what: "yes or no: is that number on WhatsApp" },
  { key: "city", what: "the city in India" },
  { key: "area", what: "preferred area or locality", optional: true },
  { key: "sport", what: `one of: ${ids(SPORTS)}` },
  { key: "kind", what: `one of: ${KINDS.map(([id, , what]) => `${id} (${what})`).join(", ")}` },
  { key: "date", what: "the day, as YYYY-MM-DD" },
  { key: "flexible", what: "yes or no: can the day move" },
  { key: "start", what: "start time, 24-hour HH:MM", optional: true },
  { key: "hours", what: `how many hours, 1 to ${LIMITS.hoursMax} (for example ${HOURS.slice(0, 4).join(", ")})` },
  { key: "players", what: `how many people will play, ${LIMITS.playersMin} to ${LIMITS.players}` },
  { key: "grounds", what: `how many grounds or courts, 1 to ${LIMITS.grounds}` },
  { key: "budget", what: "our budget, in my own words", optional: true },
  { key: "needs", what: `any of these, comma separated: ${ids(NEEDS)}`, optional: true },
  { key: "note", what: `anything else, up to ${LIMITS.note} characters, no links`, optional: true },
];

/**
 * The prompt a person pastes into Copilot, ChatGPT or Claude. It has the
 * assistant ask for what it does not know, never make up contact details,
 * and answer with the link and the plain lines. The person opens the link,
 * checks the form and presses Send themselves. `exampleDay`: the day in the
 * example link (the page gives one a few weeks on, so it is never a day
 * gone by).
 */
export function aiPrompt(site: string, exampleDay: string): string {
  const url = `${site}${CORPORATE_PATH}`;
  const fields = AI_FIELDS.map((f) => `- ${f.key}: ${f.what}${f.optional ? " (optional)" : ""}`).join("\n");
  return [
    `Help me ask TapTurf to find a turf for a corporate match. TapTurf's request form is at ${url}`,
    "",
    "Ask me for anything below that I have not already told you, a few questions at a time. Never guess or make up my name, email, phone number or company. For anything optional that I skip, leave it out.",
    "",
    fields,
    "",
    "When you have everything, reply with exactly these two things and nothing else:",
    "",
    `1. One link that opens the form filled in. Start with ${url}# and add each field as key=value joined by &, with every value URL-encoded (spaces as %20) and empty fields left out. For example:`,
    prefillLink(site, exampleRequest(exampleDay)),
    "",
    '2. The same details as plain lines, one per line, such as "company: Acme India", in case the link does not open.',
    "",
    "I will open the link, check the form and press Send myself. Do not submit anything for me.",
  ].join("\n");
}

/** The example in the prompt and in the page's notes: a made-up office (example.com is reserved for examples and the form refuses it; the number is nobody's). */
export const exampleRequest = (day: string): Partial<CorporateRequest> => ({
  company: "Acme India",
  name: "Asha Rao",
  email: "asha@example.com",
  phone: "9000000000",
  whatsapp: true,
  city: "Pune",
  area: "Baner",
  sport: "box-cricket",
  kind: "match",
  date: day,
  flexible: true,
  start: "18:00",
  hours: 2,
  players: 16,
  grounds: 1,
  needs: ["floodlights", "parking"],
});
