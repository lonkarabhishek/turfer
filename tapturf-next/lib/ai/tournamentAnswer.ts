import { z } from "zod";
import { SECOND_THOUGHTS, tournamentAsksMore, tournamentFallback, tournamentReplyOk, type ReplyCheck, type TournamentAskKind, type TournamentFacts } from "../ask/tournament";
import { tournamentCodeAnswer } from "../ask/tournamentViews";
import { TABLES, VALUES_GUIDE, VIEWS_MAX, runViews, tablesGuide, tournamentData, viewHasRows, viewSummary, type AskView, type TableName, type ViewSpec } from "../ask/tournamentData";
import { mentionsBookingApp } from "../utils/bookingApps";
import { ROUTER_MODEL, isAskConfigured, structured, type AskUsage } from "./ask";

/**
 * Ask on a tournament's page, for a question about the tournament that
 * isn't one of the usual ones (lib/ask/tournament.ts tournamentReply
 * answers those without a model). The model does one of two things,
 * and never a third:
 *
 *  - Phrases an answer from the facts lib/ask/tournament.ts worked out,
 *    and only from them. Its reply is shown only when it passes the guard
 *    (tournamentReplyOk: no number, name, result or forecast the facts
 *    don't have, never "book", no second thoughts) and names no booking
 *    app.
 *  - For anything that needs working out (count, total, average, rank,
 *    compare, group, list, break down: the site owner, 10 Dec 2026, "Our
 *    AI should be able to do any analysis which the user is asking
 *    questions for"), it writes no number at all. It asks for views
 *    (lib/ask/tournamentData.ts: a table of the scorecards' rows, filters,
 *    what to group by, which measures), and code works each one out and
 *    the chat draws it as tiles, bars or a table. The sentence over them
 *    is the model's only when it has no number in it and passes the same
 *    guard; the numbers said in it are added here, from the first view.
 *
 * Otherwise, and without the model, the player gets the code-built
 * answer: the one the caller hands in (a usual question asked with more
 * to it), else tournamentFallback (a named player's or team's own lines,
 * else "I can't tell that from this tournament's scorecards").
 *
 * The prompt is two cached system blocks, as an article's answer is
 * (lib/ai/blogAnswer.ts): the instructions, then the tournament's digest
 * (facts.lines, capped by lib/ask/tournament.ts DIGEST_MAX_CHARS and free
 * of clocks, so it is the same text until the tournament or a live score
 * changes). A second question about the same tournament reads both from
 * the cache. Nothing is stored for learning; relative imports only, so
 * npm run test:ask runs it with a stand-in for the model.
 */

// Plain strings where a fixed word is expected (the table, an operator, the direction, how to show it): the API does not
// hold the model to an enum, and one word written oddly would throw the whole answer away here. The engine checks each
// (lib/ask/tournamentData.ts runView): a view it cannot work out is left out and the others are still drawn.
const View = z.object({
  /** A few plain words, no numbers. */
  title: z.string(),
  /** One of TABLE_NAMES. */
  table: z.string(),
  /** op: is, not, gt, gte, lt, lte. */
  filters: z.array(z.object({ field: z.string(), op: z.string(), value: z.string() })),
  group: z.array(z.string()),
  measures: z.array(z.string()),
  columns: z.array(z.string()),
  having: z.array(z.object({ measure: z.string(), op: z.string(), value: z.number() })),
  /** "" for the first measure. */
  sort_by: z.string(),
  /** desc or asc. */
  sort_dir: z.string(),
  limit: z.number(),
  /** auto, tiles, bars or table. */
  show: z.string(),
});
export const TournamentReply = z.object({
  /** One to three short sentences; with views, one sentence with no numbers. */
  reply: z.string(),
  views: z.array(View),
});
export type ModelView = z.infer<typeof View>;

export const TOURNAMENT_SYSTEM = `You answer one message from a player on a TapTurf tournament page. TapTurf is an Indian directory of turfs, courts and pickup games; an organiser runs the tournament on this page and its matches are scored on a phone. The FACTS after these instructions are everything this page shows about the tournament, worked out by TapTurf: the table, every match in one line, the scorecards of the matches scored ball by ball, and the players' numbers. Reply only with the JSON object: "reply" and "views".

- Use only the FACTS. Every number, name, team, player, score, margin, date and result you write must be in the FACTS, written the same way, and must be about the same team, player or match as in the FACTS. Never work out a new number (no sums, differences, counts, averages, strike rates or projections), and never rank or compare beyond what the FACTS already rank.
- Never say what will happen: no predictions, no "should win", "likely" or "favourites", no who will qualify. Say how it stands.
- A match marked "Typed result" has a score and a margin and nothing else: no batters, bowlers or ball by ball. Asked about players in such a match, say its result was typed in, so there is no scorecard to read. Player numbers come only from matches with a scorecard.
- When the FACTS don't answer the question and no view can (a toss, the weather, a captain, why something happened, anything the FACTS say was left out), say exactly "I can't tell that from this tournament's scorecards." and then, in one sentence, the closest thing the FACTS do say.
- A message that isn't about this tournament (finding a turf, joining a game, anything else): one light line saying you can tell them about this tournament here, and that Ask TapTurf on any other page finds turfs and games. Never say a turf or venue can be reserved here or online.
- A greeting: greet back and say you can tell them who is ahead, a result, the next match, or a player's numbers where matches were scored ball by ball.
- One to three short sentences, Indian English, plain words, the way a friend at the ground would say it. Start a sentence with a plain word or with a name from the FACTS. Players write in English, Hinglish, Hindi or Marathi: reply in the mix they used, in Latin script, keeping names and numbers as the FACTS write them.
- Write the answer once. Never correct yourself, never write "correction", "sorry", "actually" or "...".
- No emoji, no exclamation marks, no markdown, no lists, no links, phone numbers or emails. Never use the word "book". Never name a turf-booking app or booking website.

VIEWS: anything that needs working out
When the message asks to count, total, average, rank, compare, group, list, filter or break something down, or asks for a player's, a team's or the tournament's numbers in any way the FACTS do not already state in one place, do not work it out and do not write its numbers. Ask TapTurf to: fill "views". TapTurf works each view out from the scorecards and draws it under your reply as stat tiles, bars or a table, so every number is right. Up to ${VIEWS_MAX - 1} views. "reply" is then ONE short sentence saying what the views show, with no number in it ("Here is how Abhishek Lonkar got out, by type."). For a plain question the FACTS answer in words, "views" is [] and "reply" answers it.
"EARLIER IN THE CHAT" says what "them", "those", "he" or "that" mean: a follow-up such as "group them by type" keeps the same player, team and match as the answer before it.

A view is {title, table, filters, group, measures, columns, having, sort_by, sort_dir, limit, show}:
- table: one of the TABLES. Use only that table's own fields and measures, spelled as listed.
- filters: the rows to keep, each {field, op, value}; op is one of is, not, gt, gte, lt, lte; value is text (a number as text for a number field). Give a player or team as the FACTS write the name; "Titans|Kings" means either.
- group: no field, one or two fields to group by. measures: what to work out for each group; with no group they are worked out over all the rows kept and drawn as stat tiles.
- columns: only with no group and no measures: the fields to list, one row for each row kept. Otherwise [].
- having: keep only groups where a measure passes, each {measure, op, value}: a strike rate or economy ranking needs a minimum (balls gte 10) so one lucky ball does not top it. Otherwise [].
- sort_by: a measure, or a field in group; "" sorts by the first measure. sort_dir: desc (highest first) or asc. limit: 10 unless the message asks for more or fewer (30 at most).
- show: auto, or bars (one measure for each group), table, tiles.
- title: a few plain words for what the view is, no numbers.

TABLES
${tablesGuide()}
VALUES
${VALUES_GUIDE}
Runs a team made are in team_innings (every run, typed results too); batting and bowling hold named players only.

EXAMPLES
"how did Rahul get out, by type": views [{title "How Rahul got out", table batting, filters [player is Rahul], group [how], measures [innings], show bars}, {title "Rahul: each innings", table batting, filters [player is Rahul], columns [match, against, runs, balls, dismissal]}]
"best strike rate": [{title "Best strike rates", table batting, group [player, team], measures [strike_rate, runs, balls], having [balls gte 10], sort_by strike_rate, show table}]
"who took the most catches": [{title "Most catches", table fielding, filters [kind is catch], group [player, team], measures [catches], show bars}]
"most economical bowlers": [{title "Best economy", table bowling, group [player, team], measures [economy, overs, wickets], having [balls gte 12], sort_by economy, sort_dir asc, show table}]
"how many runs did Amit score against Kings": [{title "Amit against Kings", table batting, filters [player is Amit, against is Kings], measures [runs, innings, highest, strike_rate]}]
"which bowler dismissed Amit most": [{title "Who got Amit out", table batting, filters [player is Amit, how not not out], group [bowler], measures [innings], show bars}]
"most expensive over": [{title "Most runs in an over", table overs, columns [match, team, over, bowler, runs], sort_by runs, limit 5}]
"compare Titans and Kings batting": [{title "Titans and Kings: batting", table team_innings, filters [team is Titans|Kings], group [team], measures [innings, runs, highest, run_rate, wins], show table}]`;

/** What the model is sent: the instructions, the digest, and the message with the last two turns. */
export type TournamentAsk = { system: string; facts: string; message: string };
/** What the model gave: its sentence and the views it asked for. A stand-in may give the sentence alone. */
export type Phrased = { reply: string; views?: ModelView[] } | string | null;
export type Phrase = (ask: TournamentAsk, usage: AskUsage, deadline: number) => Promise<Phrased>;

const claude: Phrase = async (ask, usage, deadline) => {
  const out = await structured(
    TournamentReply,
    {
      model: ROUTER_MODEL,
      max_tokens: 900,
      system: [
        { type: "text", text: ask.system, cache_control: { type: "ephemeral" } },
        { type: "text", text: ask.facts, cache_control: { type: "ephemeral" } },
      ],
      messages: [{ role: "user", content: ask.message }],
    },
    "tournament-answer",
    usage,
    undefined,
    { deadline, maxRetries: 0 },
  );
  return out ?? null;
};

/** The request for one question: the digest is a block of its own, the same text for every question about this tournament as it stands. */
export function tournamentAsk(question: string, facts: TournamentFacts, history: { user: string; reply: string }[]): TournamentAsk {
  const before = history
    .slice(-2)
    .map((h) => `Player: ${h.user}\nTapTurf: ${h.reply}`)
    .join("\n");
  return { system: TOURNAMENT_SYSTEM, facts: `FACTS\n${facts.lines.join("\n")}`, message: `${before ? `EARLIER IN THE CHAT\n${before}\n\n` : ""}MESSAGE\n${question}` };
}

/** A view as the model wrote it, as the engine takes one: its fixed words trimmed and in lower case, nothing else changed. */
export function specOf(v: ModelView): ViewSpec {
  const word = (s: string) => s.trim().toLowerCase();
  const dir = word(v.sort_dir) === "asc" ? "asc" : "desc";
  const by = word(v.sort_by);
  const show = word(v.show);
  return {
    title: v.title,
    table: word(v.table),
    filters: v.filters.map((f) => ({ field: word(f.field), op: word(f.op), value: f.value })),
    group: v.group.map(word),
    measures: v.measures.map(word),
    columns: v.columns.map(word),
    having: v.having.map((h) => ({ measure: word(h.measure), op: word(h.op), value: h.value })),
    sort: by ? { by, dir } : dir === "asc" ? { by: word(v.measures[0] ?? ""), dir } : null,
    limit: v.limit,
    show: show === "auto" || !show ? null : show,
  };
}

/** Said when the views asked for match nothing. */
export const NOTHING_MATCHES = "Nothing in this tournament's scorecards matches that.";
const BOOK = /\bbook/i;
/** A title the model wrote is kept only when it is plain: no number, never "book"; else the table and what it is grouped by say what it is. */
function titled(spec: ViewSpec): ViewSpec {
  const t = spec.title.replace(/\s+/g, " ").trim();
  if (t && t.length <= 80 && !/\d/.test(t) && !BOOK.test(t) && !/[!<>]/.test(t)) return { ...spec, title: t };
  const def = Object.hasOwn(TABLES, spec.table) ? TABLES[spec.table as TableName] : null;
  const by = (spec.group ?? []).map((g) => def?.fields[g]?.label.toLowerCase()).filter(Boolean);
  return { ...spec, title: `${spec.table.replace("_", " ").replace(/^./, (c) => c.toUpperCase())}${by.length ? ` by ${by.join(" and ")}` : ""}` };
}
const sentence = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export type TournamentSaid = { reply: string; via: "claude" | "keywords"; views?: AskView[]; refused?: Exclude<ReplyCheck, { ok: true }>["why"] | "app" | "views" };

/**
 * The model's answer to `question` from the facts, or the fallback. via
 * says which: "claude" for a reply that passed the checks (with the
 * views it asked for, worked out here), "keywords" for the fallback;
 * refused: why a reply was not used. fallback: the code-built answer to
 * give instead (left out: tournamentFallback). phrase: the model call
 * (the tests' and the eval's stand-in); left out, the real one, and the
 * fallback when Ask has no key.
 */
export async function answerTournament(
  question: string,
  facts: TournamentFacts,
  history: { user: string; reply: string }[],
  usage: AskUsage,
  deadline: number,
  phrase?: Phrase,
  fallback?: { reply: string; views?: AskView[] },
): Promise<TournamentSaid> {
  const back: TournamentSaid = { reply: fallback?.reply ?? tournamentFallback(facts, question), via: "keywords", ...(fallback?.views?.length ? { views: fallback.views } : {}) };
  if (!phrase && !isAskConfigured()) return back;
  try {
    const out = await (phrase ?? claude)(tournamentAsk(question, facts, history), usage, deadline);
    const given = typeof out === "string" ? { reply: out, views: [] } : out;
    const reply = given?.reply?.replace(/\s+/g, " ").trim() ?? "";
    const asked = (given?.views ?? []).slice(0, VIEWS_MAX - 1);
    const refuse = (why: NonNullable<TournamentSaid["refused"]>): TournamentSaid => {
      // What failed and the reply's start; the question is kept only where Ask keeps every question.
      console.warn("ask tournament: reply failed the checks", { why, reply: reply.slice(0, 200) });
      return { ...back, refused: why };
    };
    const checked = (text: string): NonNullable<TournamentSaid["refused"]> | null => {
      const check = tournamentReplyOk(text, facts, question);
      return !check.ok ? check.why : SECOND_THOUGHTS.test(text) ? "words" : mentionsBookingApp(text) ? "app" : null;
    };

    if (asked.length) {
      // Worked out here, from the scorecards: the model's part was only to say which.
      const views = runViews(asked.map((v) => titled(specOf(v))), tournamentData(facts));
      if (!views.length) return refuse("views");
      const shown = views.filter(viewHasRows);
      if (!shown.length) return { reply: NOTHING_MATCHES, via: "claude" };
      // Its sentence over them, only when it is a plain one with no number of its own; the numbers said are the first view's.
      const lead = reply && !/\d/.test(reply) && !checked(reply) ? reply.slice(0, 200) : `${shown[0].title}.`;
      const numbers = viewSummary(shown[0]);
      return { reply: `${lead}${numbers ? ` ${sentence(numbers)}.` : ""}`, via: "claude", views: shown };
    }

    if (!reply) return back;
    const why = checked(reply);
    if (why) return refuse(why);
    return { reply: reply.slice(0, 600), via: "claude" };
  } catch (e) {
    console.error("ask tournament: the model failed", e);
    return back;
  }
}

/**
 * The answer to a message on a tournament's page, once it is read as
 * `kind` (lib/ask/tournament.ts tournamentRead): what /api/ask sends and
 * what the offline eval runs, so the two cannot drift. A usual question
 * is answered in code, with its pictures (tournamentCodeAnswer). The
 * model is asked only for a question that is none of them, or for a
 * usual one asked with more to it (tournamentAsksMore), and then the code
 * answer is what it falls back to. A tournament that could not be read
 * says so and asks nobody.
 */
export async function tournamentSay(
  question: string,
  kind: TournamentAskKind | "other",
  facts: TournamentFacts,
  history: { user: string; reply: string }[],
  usage: AskUsage,
  deadline: number,
  phrase?: Phrase,
): Promise<TournamentSaid> {
  const code = kind === "other" ? null : tournamentCodeAnswer(kind, facts, question);
  if (facts.state !== "on") return { reply: code?.reply ?? tournamentFallback(facts, question), via: "keywords" };
  if (tournamentAsksMore(kind, question)) return answerTournament(question, facts, history, usage, deadline, phrase, code ?? undefined);
  return { reply: code!.reply, via: "keywords", ...(code!.views.length ? { views: code!.views } : {}) };
}
