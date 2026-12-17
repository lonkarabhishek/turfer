/**
 * The abuse word check on what people type for others to read (Apple's App
 * Review Guideline 1.2: "a method for filtering objectionable material from
 * being posted"): game descriptions and updates, join notes, names of
 * players, teams, tournaments and auctions, and profile names. A text that
 * trips it is refused with ABUSE_MESSAGE; nothing is stored. It is one list
 * and one reading, the same in JavaScript (here, so routes refuse before the
 * database and the app can say so as you type) and in Postgres
 * (private.abuse_problem in supabase/migrations/20270127_abuse_filter.sql,
 * which has the last word). lib/moderation/abuse.cases.json runs through
 * both (scripts/sql-tests/abuse_filter.check.mjs). Pure.
 *
 * How a text is read (abuseTokens):
 * 1. lower case; look-alike digits and signs as letters (0 o, 1 i, 3 e, 4 a,
 *    5 s, 7 t, @ a, $ s, ! i);
 * 2. split into words of Latin and Devanagari letters (anything else splits);
 * 3. a run of 3 or more of one letter as one ("fuuuck" reads "fuck");
 * 4. single letters in a row joined into one more word ("f u c k");
 * 5. each two words side by side joined into one more word ("madar chod"),
 *    read only against ABUSE_PAIRS.
 *
 * A word on the list matches by how: "word" the whole word, "start" the
 * start of a word, "inside" anywhere in a word. Short or common stems are
 * "word" only, so names and places pass (Gandhi, Scunthorpe, Niger, bench).
 * The list is English and the common Hindi and Marathi abuse written in
 * Latin letters, plus the same in Devanagari. Lower case, already as step 3
 * would leave them.
 */

export type AbuseHow = "word" | "start" | "inside";
export type AbuseWord = { w: string; how: AbuseHow };

const w = (how: AbuseHow, ...words: string[]): AbuseWord[] => words.map((x) => ({ w: x, how }));

export const ABUSE_WORDS: readonly AbuseWord[] = [
  // English.
  ...w("inside", "fuck", "motherfuck", "cocksuck", "bitch", "asshole", "arsehole", "nigger", "nigga", "faggot", "dickhead", "shithead", "bullshit", "whore"),
  ...w("start", "fukin", "fcuk", "bastard", "retard", "slut", "porn", "rapist", "wanker", "twat"),
  ...w("word", "fuk", "fck", "fuq", "shit", "shits", "shitty", "cunt", "cunts", "dick", "dicks", "pussy", "pussies", "fag", "fags", "rape", "raped", "kys", "boobs"),
  // Hindi and Marathi, in Latin letters.
  ...w("inside", "madarchod", "maderchod", "madharchod", "maadarchod", "madarjat", "behenchod", "bhenchod", "behnchod", "bhenchot", "benchod", "betichod", "bhosdi", "bhosda", "bhosad", "chutiy", "chutia", "chootiy", "chodu", "gaandu", "lavdya", "lawdya", "zavadya", "zhavadya", "bhadva", "bhadwa", "bhadve", "bhadwe", "haramkhor", "haraamkhor", "randibaaz", "randwa", "jhaatu", "jhantu"),
  ...w("start", "laude", "lawde", "lavde", "zavl", "zhavl", "jhaat", "jhant"),
  ...w("word", "bsdk", "bkl", "mkc", "chut", "choot", "lauda", "lawda", "lavda", "loda", "lodu", "lund", "gand", "gaand", "gandu", "randi", "raand", "harami", "haraami", "katua", "chinal", "chhinal"),
  // The same in Devanagari.
  ...w("inside", "मादरचोद", "बहनचोद", "बहेनचोद", "भेनचोद", "भोसडी", "भोसड़", "चूतिय", "चुतिय", "झवाड्या", "भडवा", "भडव्या", "हरामखोर", "लवड्या"),
  ...w("word", "चूत", "लौड़ा", "लौडा", "लोडा", "लंड", "गांडू", "गांड", "रंडी", "हरामी"),
];

/**
 * The stems also read across two words side by side ("madar chod", "mother
 * fucker"). Only these: any other "inside" stem would trip on two harmless
 * words ("who rented" reads "whorented").
 */
export const ABUSE_PAIRS: readonly string[] = ["madarchod", "maderchod", "madharchod", "maadarchod", "behenchod", "bhenchod", "behnchod", "benchod", "betichod", "motherfuck", "मादरचोद", "बहनचोद", "बहेनचोद", "भेनचोद"];

export const ABUSE_MESSAGE = "Please take out the offensive words, then try again.";

/** What a field that trips the check answers, for routes: one code, read by the website and the app. */
export const ABUSE_ERROR = "abusive_text";

const LEET_FROM = "013457@$!";
const LEET_TO = "oieastasi";

/** Words of Latin and Devanagari letters; anything else splits (step 2). */
const SPLIT = /[^a-zऀ-ॿ]+/;

/** Runs of 3 or more of one letter as one letter (step 3). */
function squeeze(t: string): string {
  const cs = Array.from(t);
  const out: string[] = [];
  for (let i = 0; i < cs.length; ) {
    let j = i;
    while (j < cs.length && cs[j] === cs[i]) j++;
    const run = j - i;
    out.push(run >= 3 ? cs[i] : cs.slice(i, j).join(""));
    i = j;
  }
  return out.join("");
}

/** The text's words (steps 1 to 3): NFC, lower case, look-alikes as letters, split, runs squeezed. */
export function abuseWords(text: string): string[] {
  const lower = Array.from(text.normalize("NFC").toLowerCase())
    .map((c) => {
      const i = LEET_FROM.indexOf(c);
      return i >= 0 ? LEET_TO[i] : c;
    })
    .join("");
  return lower.split(SPLIT).filter(Boolean).map(squeeze);
}

/** The words the check reads one by one: the text's words, then each run of 3 or more single letters joined (step 4). */
export function abuseTokens(text: string): string[] {
  const words = abuseWords(text);
  const out = [...words];
  let letters: string[] = [];
  for (const t of [...words, ""]) {
    if (Array.from(t).length === 1) letters.push(t);
    else {
      if (letters.length >= 3) out.push(letters.join(""));
      letters = [];
    }
  }
  return out;
}

/** Each two words side by side, joined (step 5). */
export function abusePairs(words: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i + 1 < words.length; i++) out.push(words[i] + words[i + 1]);
  return out;
}

const LIST = ABUSE_WORDS.map((x) => ({ ...x, w: x.w.normalize("NFC") }));
const PAIRS = ABUSE_PAIRS.map((x) => x.normalize("NFC"));

function hits(token: string, x: AbuseWord): boolean {
  if (x.how === "word") return token === x.w;
  if (x.how === "start") return token.startsWith(x.w);
  return token.includes(x.w);
}

/** The listed word a text trips, or null. Empty and missing text pass. */
export function abuseHit(text: string | null | undefined): string | null {
  if (typeof text !== "string" || !text) return null;
  for (const t of abuseTokens(text)) for (const x of LIST) if (hits(t, x)) return x.w;
  for (const t of abusePairs(abuseWords(text))) for (const x of PAIRS) if (t.includes(x)) return x;
  return null;
}

/** True when a text trips the check. */
export function abuseProblem(text: string | null | undefined): boolean {
  return abuseHit(text) !== null;
}

/** The first of several texts (a game's description and names, a team list) that trips the check, or null. */
export function abuseIn(texts: ReadonlyArray<string | null | undefined>): string | null {
  for (const t of texts) if (abuseProblem(t)) return t ?? null;
  return null;
}
