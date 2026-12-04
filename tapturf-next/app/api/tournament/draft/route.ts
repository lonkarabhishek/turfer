import { NextResponse, after } from "next/server";
import { createHash } from "node:crypto";
import { createReadOnlyClient } from "@/lib/supabase/server";
import { isAskConfigured, newUsage } from "@/lib/ai/ask";
import { draftTournament, indiaToday } from "@/lib/ai/tournamentDraft";
import { applyAssist, ASSIST_TEXT_MAX, ASSIST_TEXT_MIN } from "@/lib/tournament/assist";
import { readForm } from "@/lib/tournament/draft";

// POST /api/tournament/draft { text, form, uid | aid }
// "6 teams, 4 matches each, then IPL style" onto the tournament setup form
// (the site owner, 4 Dec 2026: "let AI help here ... whatever the user
// types help him make the tournament easily"). The model reads the
// message into fields (lib/ai/tournamentDraft.ts); lib/tournament/assist.ts
// fits them to what a tournament can be and words the reply. Nothing is
// made here: the answer is the form filled in, which the organiser checks
// and sends through POST /api/tournament as before.
//
// Who may ask is Ask TapTurf's own rule and budget (ask_begin_v2): an
// account, or a visitor's browser id with a few free tries a day and then
// 401 sign_in; a network that asks too often gets 429. The message is
// kept where every Ask question is, marked [tournament], with what was
// read from it.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
/** A form is a few hundred bytes; sixteen long team names and a venue are under 4 KB. */
const MAX_BYTES = 12_000;
/** One try, and an answer or an apology within this long. */
const DEADLINE_MS = 15_000;

function ipHash(req: Request): string {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  return createHash("sha256").update(`${process.env.ASK_SALT ?? "tapturf"}|${ip}`).digest("hex").slice(0, 32);
}

export async function POST(req: Request) {
  const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });
  if (!isAskConfigured()) return reply({ error: "off" }, 503);
  const raw = await req.text().catch(() => "");
  if (raw.length > MAX_BYTES) return reply({ error: "bad" }, 400);
  let body: { text?: unknown; form?: unknown; uid?: unknown; aid?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return reply({ error: "bad" }, 400);
  }
  const text = typeof body?.text === "string" ? body.text.replace(/\s+/g, " ").trim().slice(0, ASSIST_TEXT_MAX) : "";
  const form = readForm(body?.form);
  if (text.length < ASSIST_TEXT_MIN || !form) return reply({ error: "bad" }, 400);
  const userId = typeof body.uid === "string" && UUID.test(body.uid) ? body.uid : null;
  const anonId = !userId && typeof body.aid === "string" && UUID.test(body.aid) ? body.aid : null;
  if (!userId && !anonId) return reply({ error: "sign_in" }, 401);

  const started = Date.now();
  const supabase = createReadOnlyClient();
  let logId: number | null = null;
  try {
    const { data } = await supabase.rpc("ask_begin_v2", { p_ip_hash: ipHash(req), p_query: `[tournament] ${text}`, p_user_id: userId, p_anon_id: anonId });
    const row = (Array.isArray(data) ? data[0] : data) as { id: number | null; free_left: number | null } | null;
    if (row?.free_left === -1) return reply({ error: "sign_in" }, 401);
    if (row && row.id === null) return reply({ error: "limit" }, 429);
    logId = row?.id ?? null;
  } catch {
    /* the budget's own failure never stops a try; the network's limit still holds at the edge */
  }

  const usage = newUsage();
  let read;
  try {
    read = await draftTournament(text, form, started, usage, started + DEADLINE_MS);
  } catch (e) {
    console.error("tournament draft: the model failed", e);
    return reply({ error: "failed" }, 502);
  }
  if (!read) return reply({ error: "failed" }, 502);

  const out = applyAssist(form, read, indiaToday(started).date);
  if (logId != null) {
    after(async () => {
      await supabase
        .rpc("ask_finish", { p_id: logId, p_filters: read, p_results: out.did.length ? 1 : 0, p_ms: Date.now() - started, p_source: "claude", p_reply: [...out.did, ...out.notes].join(" | ").slice(0, 600), p_intent: "create_tournament" })
        .then(() => {}, () => {});
    });
  }
  return reply(out);
}
