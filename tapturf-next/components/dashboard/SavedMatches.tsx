"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, CloudUpload, History, Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { hasSignIn, signInKnown, signInToken } from "@/lib/account/client";
import { stampWords } from "@/lib/games/when";
import {
  SAVED_COPY as W,
  battingAverage,
  bestBowling,
  bestScore,
  economy,
  oversOf,
  readSaved,
  savedTitle,
  strikeRate,
  type PlayerStat,
  type SavedCard,
  type SavedMatch,
  type SavedResponse,
} from "@/lib/matches/saved";
import { keptAlready, noteKept, saveToAccount, savedSig, settles } from "@/components/tools/scorer/accountSave";
import { liveToken } from "@/components/tools/scorer/liveToken";
import { loadIndex as loadScorer, loadMatch } from "@/components/tools/scorer/storage";
import { loadBoard, loadIndex as loadBoards } from "@/components/tools/board/storage";

/**
 * "Match history" and "Player stats" on the Me tab's Matches (the site
 * owner, 30 Nov 2026: "Offer optional registration to save match history
 * and player statistics"): the finished matches kept with this account
 * (GET /api/matches, lib/matches/saved.ts has every word and the maths),
 * each opening its scorecard in place, and each named player's batting and
 * bowling across all of them. Shown to the signed-in player alone.
 *
 * Finished matches still only on this phone can be saved from here with
 * one tap ("Save N finished matches from this phone to your account").
 * Before 20261205_saved_matches.sql, or when the history can't be read,
 * nothing is drawn and the tab is as it was.
 */

const FIRST = 5;
const STEP = 10;
const STATS_FIRST = 8;

async function readHistory(): Promise<SavedResponse | null> {
  try {
    if (hasSignIn() === null) await signInKnown(5_000);
    const t = await signInToken();
    if (!("token" in t)) return null;
    const res = await fetch("/api/matches", { cache: "no-store", headers: { Authorization: `Bearer ${t.token}` } });
    return res.ok ? readSaved(await res.json()) : null;
  } catch {
    return null;
  }
}

type Local = { id: string; kind: "cricket" | "board"; headline: string; events: number };

/** This phone's finished matches, from each tool's own list (blocked storage is just none). */
function finishedHere(): Local[] {
  try {
    const out: Local[] = [];
    for (const m of loadScorer().list) {
      const events = m.status === "done" ? loadMatch(m.id)?.events.length : undefined;
      if (events !== undefined) out.push({ id: m.id, kind: "cricket", headline: m.headline, events });
    }
    for (const m of loadBoards().list) {
      const events = m.status === "done" ? loadBoard(m.id)?.events.length : undefined;
      if (events !== undefined) out.push({ id: m.id, kind: "board", headline: m.headline, events });
    }
    return out;
  } catch {
    return [];
  }
}

export function SavedMatches({ className = "" }: { className?: string }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [data, setData] = useState<SavedResponse | null | undefined>(undefined);
  const [shown, setShown] = useState(FIRST);
  const [open, setOpen] = useState<string | null>(null);
  const [allStats, setAllStats] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [local, setLocal] = useState<Local[]>([]);
  // The clock the history was read at, for its dates' year (set with the read, never during a render).
  const [now, setNow] = useState(0);

  const load = useCallback(async () => {
    const d = await readHistory();
    setData(d);
    setLocal(finishedHere());
    setNow(Date.now());
  }, []);
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  // Finished here and not in the account's list, and not already settled from this phone as it stands
  // (kept beyond the list shown, or taken off the history on purpose: neither is offered again).
  const kept = useMemo(() => new Set((data?.list ?? []).map((m) => m.id)), [data]);
  const pending = useMemo(
    () => (userId ? local.filter((m) => !kept.has(m.id) && !keptAlready(m.id, savedSig(userId, m.headline, m.events))) : []),
    [local, kept, userId],
  );

  if (!userId || !data || data.list === null) return null;
  const list = data.list;
  if (!list.length && !pending.length) return null;

  const backfill = async () => {
    if (busy) return;
    setBusy(true);
    setNote({ text: W.backfilling });
    let done = 0;
    let full = false;
    let stopped = false;
    for (const m of pending) {
      const match = m.kind === "cricket" ? loadMatch(m.id) : loadBoard(m.id);
      if (!match) continue;
      const r = await saveToAccount(match, liveToken);
      if (settles(r)) noteKept(m.id, savedSig(userId, m.headline, match.events.length));
      if (r === "ok") done++;
      if (r === "full") full = true;
      // The history is not there, is full, or the server asked to slow down: stop here.
      if (r === "off" || r === "full" || r === "slow" || r === "login" || r === "unavailable") {
        stopped = true;
        break;
      }
    }
    await load();
    setBusy(false);
    // Nothing saved and nothing went wrong: each was one this account took off its history, so there is nothing to say.
    setNote(full ? { text: W.full, bad: true } : done ? { text: W.backfilled(done) } : stopped ? { text: W.failed, bad: true } : null);
  };

  const remove = async (m: SavedMatch) => {
    if (busy || !window.confirm(W.removeSure)) return;
    setBusy(true);
    let okay = false;
    try {
      const t = await signInToken();
      if ("token" in t) {
        const res = await fetch(`/api/matches?id=${encodeURIComponent(m.id)}`, { method: "DELETE", cache: "no-store", headers: { Authorization: `Bearer ${t.token}` } });
        okay = res.ok || res.status === 404;
      }
    } catch {
      okay = false;
    }
    if (okay) {
      setOpen(null);
      await load();
    }
    setBusy(false);
    setNote(okay ? { text: W.removed } : { text: W.failed, bad: true });
  };

  const cricket = list.filter((m) => m.card.kind === "cricket").length;
  const stats = allStats ? data.stats : data.stats.slice(0, STATS_FIRST);

  return (
    <div className={`space-y-8 ${className}`} data-saved-matches>
      <section aria-labelledby="history-title" id="history" className="scroll-mt-24">
        <h2 id="history-title" className="flex items-center gap-2 text-[17px] font-bold text-primary-900">
          <History className="h-[18px] w-[18px] text-primary-500" aria-hidden />
          {W.history}
        </h2>
        <p className="mb-2 mt-0.5 text-[13px] leading-snug text-primary-500">{W.historySub}</p>
        {list.length === 0 ? (
          <p className="rounded-2xl border border-primary-200 bg-white px-4 py-4 text-[14px] leading-snug text-primary-600">{W.none}</p>
        ) : (
          <ul className="divide-y divide-primary-100 overflow-hidden rounded-2xl border border-primary-200 bg-white">
            {list.slice(0, shown).map((m) => {
              const isOpen = open === m.id;
              return (
                <li key={m.id}>
                  <button type="button" onClick={() => setOpen(isOpen ? null : m.id)} aria-expanded={isOpen} className="flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left hover:bg-primary-50 focus-neon">
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[15px] font-semibold leading-snug text-primary-900">{savedTitle(m.card)}</span>
                      {(m.card.result ?? m.card.line) && <span className="block text-[13px] leading-snug text-primary-700 [overflow-wrap:anywhere]">{m.card.result ?? m.card.line}</span>}
                      <span className="mt-0.5 block text-[12px] leading-snug text-primary-500">
                        {m.card.kind === "cricket" ? "Cricket" : m.card.sport || "Scoreboard"} · {stampWords(Date.parse(m.playedAt), now)}
                      </span>
                    </span>
                    <ChevronDown className={`h-5 w-5 shrink-0 text-primary-400 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
                  </button>
                  {isOpen && (
                    <div className="border-t border-primary-100 bg-primary-50/60 px-4 py-3">
                      <Scorecard card={m.card} />
                      <button type="button" onClick={() => void remove(m)} disabled={busy} className="mt-3 inline-flex min-h-[44px] items-center text-[13px] font-semibold text-red-700 underline underline-offset-2 disabled:opacity-50">
                        {W.remove}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {list.length > shown && (
          <button type="button" onClick={() => setShown((n) => n + STEP)} className="mt-2 inline-flex min-h-[44px] items-center rounded-full border border-primary-200 bg-white px-4 text-[14px] font-semibold text-primary-800 hover:border-primary-300 focus-neon">
            {W.showMore}
          </button>
        )}
        {data.total > list.length && shown >= list.length && <p className="mt-2 text-[12px] text-primary-500">{W.latest(list.length, data.total)}</p>}
        {pending.length > 0 && (
          <button type="button" onClick={() => void backfill()} disabled={busy} className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border-2 border-accent-500/60 bg-accent-50 px-4 text-[14px] font-bold text-accent-900 disabled:opacity-60 focus-neon">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CloudUpload className="h-4 w-4" aria-hidden />}
            {W.backfill(pending.length)}
          </button>
        )}
        {note && (
          <p role="status" className={`mt-2 text-[13px] leading-snug ${note.bad ? "font-medium text-red-700" : "text-primary-600"}`}>
            {note.text}
          </p>
        )}
      </section>

      {cricket > 0 && (
        <section aria-labelledby="player-stats">
          <h2 id="player-stats" className="text-[17px] font-bold text-primary-900">
            {W.stats}
          </h2>
          <p className="mb-2 mt-0.5 text-[13px] leading-snug text-primary-500">{W.statsSub}</p>
          {data.stats.length === 0 ? (
            <p className="rounded-2xl border border-primary-200 bg-white px-4 py-4 text-[14px] leading-snug text-primary-600">{W.noStats}</p>
          ) : (
            <>
              <div className="overflow-x-auto rounded-2xl border border-primary-200 bg-white">
                <StatsTable stats={stats} />
              </div>
              {!allStats && data.stats.length > STATS_FIRST && (
                <button type="button" onClick={() => setAllStats(true)} className="mt-2 inline-flex min-h-[44px] items-center rounded-full border border-primary-200 bg-white px-4 text-[14px] font-semibold text-primary-800 hover:border-primary-300 focus-neon">
                  {W.showAll}
                </button>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}

const TH = "px-2.5 py-2 text-right text-[11px] font-semibold text-primary-500 whitespace-nowrap";
const TD = "px-2.5 py-2 text-right text-[13px] tabular-nums text-primary-800 whitespace-nowrap";

function StatsTable({ stats }: { stats: readonly PlayerStat[] }) {
  const C = W.cols;
  const S = W.colSays;
  return (
    <table className="w-full min-w-[30rem] border-collapse">
      <thead>
        <tr className="border-b border-primary-100">
          <th scope="col" className={`${TH} sticky left-0 bg-white pl-4 text-left`}>
            {C.player}
          </th>
          {(
            [
              [C.matches, S.matches],
              [C.runs, S.runs],
              [C.best, S.best],
              [C.sr, S.sr],
              [C.avg, S.avg],
              [C.wickets, S.wickets],
              [C.bb, S.bb],
              [C.econ, S.econ],
            ] as const
          ).map(([short, says], i) => (
            <th key={says} scope="col" className={`${TH} ${i === 7 ? "pr-4" : ""}`}>
              <abbr title={says} className="no-underline">
                {short}
              </abbr>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {stats.map((p) => (
          <tr key={p.name.toLowerCase()} className="border-b border-primary-100 last:border-b-0">
            <th scope="row" className="sticky left-0 max-w-[9rem] truncate bg-white py-2 pl-4 pr-2 text-left text-[14px] font-semibold text-primary-900">
              {p.name}
            </th>
            <td className={TD}>{p.matches}</td>
            <td className={`${TD} font-semibold text-primary-900`}>{p.runs}</td>
            <td className={TD}>{bestScore(p)}</td>
            <td className={TD}>{strikeRate(p)}</td>
            <td className={TD}>{battingAverage(p)}</td>
            <td className={`${TD} font-semibold text-primary-900`}>{p.wickets}</td>
            <td className={TD}>{bestBowling(p)}</td>
            <td className={`${TD} pr-4`}>{economy(p)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** One kept match's scorecard, from its compact card alone. */
function Scorecard({ card }: { card: SavedCard }) {
  if (card.kind === "board") {
    return (
      <div className="text-[14px] leading-snug text-primary-800">
        <p className="font-semibold text-primary-900 [overflow-wrap:anywhere]">{card.line || `${card.a} ${card.score[0]} - ${card.score[1]} ${card.b}`}</p>
        {card.sets.length > 0 && <p className="mt-1 text-[13px] text-primary-600">{card.sets.join(", ")}</p>}
        {card.players.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-[13px] text-primary-700">
            {card.players.map((p, i) => (
              <li key={`${p.n}-${i}`} className="[overflow-wrap:anywhere]">
                <span className="font-semibold text-primary-900">{p.n}</span> ({p.side === "a" ? card.a : card.b}){p.t ? `: ${p.t}` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {card.innings.map((inn, i) => (
        <div key={i}>
          <p className="text-[14px] font-bold text-primary-900 [overflow-wrap:anywhere]">
            {inn.side === "a" ? card.a : card.b} <span className="tabular-nums">{inn.score}</span>
            {inn.overs ? <span className="font-normal text-primary-500"> ({inn.overs} ov)</span> : null}
          </p>
          {inn.bat.length > 0 && (
            <div className="mt-1.5 overflow-x-auto">
              <table className="w-full min-w-[19rem] text-[13px]">
                <caption className="sr-only">{W.batting}</caption>
                <thead>
                  <tr className="text-[11px] text-primary-500">
                    <th scope="col" className="py-1 pr-2 text-left font-semibold">
                      {W.batting}
                    </th>
                    {["R", "B", "4s", "6s"].map((h) => (
                      <th key={h} scope="col" className="px-1.5 py-1 text-right font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {inn.bat.map((b, j) => (
                    <tr key={`${b.n}-${j}`} className="border-t border-primary-100">
                      <th scope="row" className="py-1 pr-2 text-left font-normal">
                        <span className="font-semibold text-primary-900">{b.n}</span>
                        <span className="block text-[11px] text-primary-500 [overflow-wrap:anywhere]">{b.o ?? "not out"}</span>
                      </th>
                      <td className="px-1.5 py-1 text-right font-semibold tabular-nums text-primary-900">{b.r}</td>
                      <td className="px-1.5 py-1 text-right tabular-nums text-primary-700">{b.b}</td>
                      <td className="px-1.5 py-1 text-right tabular-nums text-primary-700">{b.f}</td>
                      <td className="px-1.5 py-1 text-right tabular-nums text-primary-700">{b.s}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {inn.bowl.length > 0 && (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[19rem] text-[13px]">
                <caption className="sr-only">{W.bowling}</caption>
                <thead>
                  <tr className="text-[11px] text-primary-500">
                    <th scope="col" className="py-1 pr-2 text-left font-semibold">
                      {W.bowling}
                    </th>
                    {["O", "R", "W"].map((h) => (
                      <th key={h} scope="col" className="px-1.5 py-1 text-right font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {inn.bowl.map((b, j) => (
                    <tr key={`${b.n}-${j}`} className="border-t border-primary-100">
                      <th scope="row" className="py-1 pr-2 text-left font-semibold text-primary-900">
                        {b.n}
                      </th>
                      <td className="px-1.5 py-1 text-right tabular-nums text-primary-700">{oversOf(b.b)}</td>
                      <td className="px-1.5 py-1 text-right tabular-nums text-primary-700">{b.r}</td>
                      <td className="px-1.5 py-1 text-right font-semibold tabular-nums text-primary-900">{b.w}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}
      {card.result && <p className="text-[14px] font-semibold text-primary-900 [overflow-wrap:anywhere]">{card.result}</p>}
      {card.potm && <p className="text-[13px] text-primary-600 [overflow-wrap:anywhere]">Player of the match: {card.potm}</p>}
    </div>
  );
}
