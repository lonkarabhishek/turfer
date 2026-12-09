"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUp, Coins, CornerRightUp, Link2, Loader2, MoreHorizontal, Pencil, PenLine, Radio, RotateCcw, Unlink } from "lucide-react";
import { Sheet } from "@/components/tools/scorer/ui";
import { hasSignIn, signInKnown, signInToken } from "@/lib/account/client";
import { readMineLinks } from "@/lib/matches/links";
import { SCORING_COPY as W, exchangeOps, linkChoices, movePartner, startKind, type Desk, type LinkChoice, type MoveHow, type OwnCard } from "@/lib/tournament/scoring";
import type { Resolved } from "@/lib/tournament/standings";
import type { Op } from "@/lib/tournament/types";

/**
 * Scoring a tournament without fighting it (lib/tournament/scoring.ts has
 * the rules and every word; the site owner, 10 Dec 2026). Two pieces, both
 * only for a phone that may score (the organiser, a manager or a scorer):
 * the desk at the top of the page, with the match to score next, and the
 * sheet a match's "More" opens: start it, start it again with a new
 * scorecard, put a scorecard already being scored on it, take a scorecard
 * off it, enter its result, and (the organiser and a manager) exchange
 * its place with another match. Every change is one the tournament
 * already takes. Never in the server's HTML: who holds a secret is known
 * only in the browser.
 */

type Send = (op: Op) => Promise<string | null>;
const SCORER = "/tools/cricket-live-scorer";

const teamsOf = (r: Resolved) => `${r.homeName ?? r.homeLabel} v ${r.awayName ?? r.awayLabel}`;

/** The desk: what is being scored or stopped, and the match that is up next with its two buttons. */
export function ScorerDesk({ desk, titleOf, onScore, onToss, onMore, className = "" }: { desk: Desk; titleOf: (r: Resolved) => string; onScore: (r: Resolved) => void; onToss: (r: Resolved) => void; onMore: (r: Resolved) => void; className?: string }) {
  const rows: { r: Resolved; kind: "live" | "paused" | "next" }[] = [...desk.live.map((r) => ({ r, kind: "live" as const })), ...desk.paused.map((r) => ({ r, kind: "paused" as const })), ...(desk.next ? [{ r: desk.next, kind: "next" as const }] : [])];
  // Nothing being scored and nothing left to start: no desk (a finished tournament looks as it did).
  if (!rows.length) return null;
  return (
    <section aria-label={W.desk} data-nosnippet data-scorer-desk="" className={`rounded-2xl border border-accent-500/40 bg-accent-50 p-3.5 ${className}`}>
      <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-accent-800">
        <Radio className="h-3.5 w-3.5" aria-hidden /> {W.desk}
      </p>
      {
        <ul className="mt-2 space-y-2">
          {rows.map(({ r, kind }) => (
            <li key={r.fixture.id} className="rounded-2xl bg-white p-3" data-desk-row={kind}>
              <p className="text-[12px] font-semibold text-primary-500">
                <span className={kind === "live" ? "text-red-700" : kind === "paused" ? "text-amber-800" : "text-accent-800"}>{kind === "live" ? W.nowScoring : kind === "paused" ? W.pausedNow : W.upNext}</span> · {titleOf(r)}
              </p>
              <p className="mt-0.5 text-[16px] font-bold leading-snug text-primary-900 [overflow-wrap:anywhere]">{teamsOf(r)}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {kind === "next" ? (
                  <>
                    <button type="button" onClick={() => onScore(r)} className="press-tight inline-flex h-11 items-center gap-1.5 rounded-full bg-accent-500 px-4 text-[14px] font-bold text-white hover:bg-accent-600">
                      <Radio className="h-4 w-4" aria-hidden /> {W.score}
                    </button>
                    <button type="button" onClick={() => onToss(r)} className="press-tight inline-flex h-11 items-center gap-1.5 rounded-full border border-primary-200 bg-white px-4 text-[14px] font-bold text-primary-800 hover:border-accent-400">
                      <Coins className="h-4 w-4" aria-hidden /> {W.toss}
                    </button>
                  </>
                ) : (
                  <>
                    <Link href={SCORER} className="press-tight inline-flex h-11 items-center gap-1.5 rounded-full bg-accent-500 px-4 text-[14px] font-bold text-white hover:bg-accent-600">
                      <Radio className="h-4 w-4" aria-hidden /> {W.open}
                    </Link>
                    {r.fixture.live && (
                      <Link href={`/live/${r.fixture.live}`} className="inline-flex h-11 items-center gap-1 rounded-full border border-primary-200 bg-white px-4 text-[14px] font-bold text-primary-800">
                        {W.watch} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    )}
                  </>
                )}
                <button type="button" onClick={() => onMore(r)} aria-label={W.moreFor(titleOf(r))} className="ml-auto inline-flex h-11 w-11 items-center justify-center rounded-full text-primary-600 hover:bg-primary-100">
                  <MoreHorizontal className="h-5 w-5" aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ul>
      }
    </section>
  );
}

function Row({ icon, title, sub, onClick, disabled, tone = "plain" }: { icon: ReactNode; title: string; sub?: string; onClick: () => void; disabled?: boolean; tone?: "plain" | "main" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`press-tight flex min-h-[52px] w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left disabled:opacity-40 ${tone === "main" ? "border-accent-500 bg-accent-500 text-white hover:bg-accent-600" : "border-primary-200 bg-white text-primary-900 hover:border-accent-400"}`}
    >
      <span className={`shrink-0 ${tone === "main" ? "text-white" : "text-accent-600"}`}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-[15px] font-bold leading-snug">{title}</span>
        {sub && <span className={`mt-0.5 block text-[12px] leading-snug ${tone === "main" ? "text-white/85" : "text-primary-500"}`}>{sub}</span>}
      </span>
    </button>
  );
}

/** The account's own live scorecards (GET /api/live/mine): "none" signed out, null when they could not be read. */
async function readOwnCards(): Promise<OwnCard[] | "none" | null> {
  try {
    if (hasSignIn() === null) await signInKnown(5_000);
    const t = await signInToken();
    if (!("token" in t)) return "none";
    const res = await fetch("/api/live/mine", { cache: "no-store", headers: { Authorization: `Bearer ${t.token}` } });
    if (!res.ok) return null;
    return readMineLinks(await res.json());
  } catch {
    return null;
  }
}

/** Pick one of your own scorecards for this match. */
function Picker({ r, title, loginHref, busy, onPick }: { r: Resolved; title: string; loginHref: string; busy: boolean; onPick: (c: LinkChoice) => void }) {
  const [cards, setCards] = useState<OwnCard[] | "none" | null | undefined>(undefined);
  useEffect(() => {
    let off = false;
    void readOwnCards().then((c) => {
      if (!off) setCards(c);
    });
    return () => {
      off = true;
    };
  }, []);
  if (cards === undefined)
    return (
      <p role="status" className="flex items-center gap-2 px-1 py-2 text-[13px] text-primary-500">
        <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden /> {W.pickLoading}
      </p>
    );
  if (cards === "none")
    return (
      <p className="px-1 py-2 text-[13px] text-primary-600">
        {W.pickSignIn}{" "}
        <Link href={loginHref} className="font-semibold text-primary-900 underline underline-offset-2">
          Sign in
        </Link>
      </p>
    );
  if (cards === null) return <p className="px-1 py-2 text-[13px] text-red-700">{W.pickFailed}</p>;
  const choices = linkChoices(cards, r);
  if (!choices.length) return <p className="px-1 py-2 text-[13px] leading-relaxed text-primary-600">{W.pickNone}</p>;
  return (
    <ul className="space-y-2" aria-label={W.pickTitle}>
      {choices.map((c) => (
        <li key={c.card.code} className={`rounded-2xl border p-3 ${c.match ? "border-accent-500/60 bg-accent-50" : "border-primary-200 bg-white"}`} data-link-choice={c.match ? "match" : "other"}>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-semibold">
            <span className={c.card.status === "live" ? "text-red-700" : "text-primary-500"}>{c.card.status === "live" ? "Live" : "Finished"}</span>
            {c.match && <span className="rounded-full bg-accent-500 px-2 py-0.5 text-white">{W.pickMatch}</span>}
          </p>
          <p className="mt-1 text-[15px] font-bold leading-snug text-primary-900 [overflow-wrap:anywhere]">
            {c.card.teamA} v {c.card.teamB}
          </p>
          {(c.card.line || c.card.title) && <p className="mt-0.5 text-[13px] leading-snug text-primary-600 [overflow-wrap:anywhere]">{c.card.line ?? c.card.title}</p>}
          {c.elsewhere && <p className="mt-0.5 text-[12px] text-amber-800">{W.pickElsewhere(c.elsewhere)}</p>}
          <button
            type="button"
            disabled={busy}
            onClick={() => (c.match && !c.elsewhere ? true : window.confirm(W.pickAsk(`${c.card.teamA} v ${c.card.teamB}`, title))) && onPick(c)}
            className="press-tight mt-2.5 inline-flex h-11 items-center gap-1.5 rounded-full border border-primary-300 bg-white px-4 text-[14px] font-bold text-primary-900 hover:border-accent-500 disabled:opacity-40"
          >
            <Link2 className="h-4 w-4" aria-hidden /> {W.pickUse}
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Everything a scorer does with one match, in one sheet that stays open
 * while it is moved. shown: the matches as the list shows them; order:
 * every match's id in the organiser's order. canOrder: this phone may
 * move matches and edit them (the organiser, a manager).
 */
export function MatchActionsSheet({
  r,
  title,
  code,
  shown,
  order,
  canOrder,
  titleOf,
  send,
  onScore,
  onToss,
  onResult,
  onEdit,
  onClose,
}: {
  r: Resolved;
  title: string;
  code: string;
  shown: readonly Resolved[];
  order: readonly number[];
  canOrder: boolean;
  titleOf: (r: Resolved) => string;
  send: Send;
  onScore: (r: Resolved) => void;
  onToss: (r: Resolved) => void;
  onResult: (r: Resolved) => void;
  onEdit: (r: Resolved) => void;
  onClose: () => void;
}) {
  const f = r.fixture;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const kind = startKind(r);
  const league = f.stage === "league";
  const next = canOrder && league ? movePartner(shown, f.id, "next") : null;
  const up = canOrder && league ? movePartner(shown, f.id, "up") : null;
  const down = canOrder && league ? movePartner(shown, f.id, "down") : null;
  const pin = r.filled ? { home: r.home, away: r.away } : {};

  /** Changes one after another; the first refusal stops them and is said. true when all went through. */
  const run = async (ops: Op[]): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setNote(null);
    for (const op of ops) {
      const e = await send(op);
      if (e) {
        setBusy(false);
        setError(e);
        return false;
      }
    }
    setBusy(false);
    return true;
  };
  const move = (how: MoveHow, other: Resolved | null) => {
    if (!other || busy) return;
    void run(exchangeOps(r, other, order)).then((ok) => ok && setNote(W.moved(titleOf(other))));
  };
  const again = async () => {
    if (busy || !window.confirm(W.againAsk(title))) return;
    // The old scorecard comes off first, so the match is not shown with it while the new one is set up.
    if (await run([{ op: "live_unlink", id: f.id }])) onScore(r);
  };
  const pick = (c: LinkChoice) => {
    void run([{ op: "live_link", id: f.id, liveCode: c.card.code, ...pin }]).then((ok) => {
      if (!ok) return;
      setPicking(false);
      setNote(W.linked);
    });
  };

  return (
    <Sheet title={title} subtitle={teamsOf(r)} onClose={onClose}>
      <div className="space-y-2 px-4 pt-3" data-match-actions={f.id}>
        {kind === "start" && (
          <div className="grid grid-cols-2 gap-2">
            <Row tone="main" icon={<Radio className="h-5 w-5" aria-hidden />} title={W.score} onClick={() => onScore(r)} disabled={busy} />
            <Row icon={<Coins className="h-5 w-5" aria-hidden />} title={W.toss} onClick={() => onToss(r)} disabled={busy} />
          </div>
        )}
        {kind === "again" && (
          <>
            <Link href={SCORER} className="press-tight flex min-h-[52px] w-full items-center gap-3 rounded-2xl border border-accent-500 bg-accent-500 px-3.5 py-2.5 text-white hover:bg-accent-600">
              <Radio className="h-5 w-5 shrink-0" aria-hidden />
              <span className="text-[15px] font-bold">{W.open}</span>
            </Link>
            <Row icon={<RotateCcw className="h-5 w-5" aria-hidden />} title={W.again} sub={W.againLine} onClick={() => void again()} disabled={busy} />
          </>
        )}
        {kind !== null && <Row icon={<Link2 className="h-5 w-5" aria-hidden />} title={W.link} sub={picking ? undefined : W.linkLine} onClick={() => setPicking((v) => !v)} disabled={busy} />}
        {picking && kind !== null && <Picker r={r} title={title} loginHref={`/login?next=${encodeURIComponent(`/tournament/${code}`)}`} busy={busy} onPick={pick} />}
        {f.live && <Row icon={<Unlink className="h-5 w-5" aria-hidden />} title={W.unlink} onClick={() => window.confirm(W.unlinkAsk) && void run([{ op: "live_unlink", id: f.id }])} disabled={busy} />}
        {r.home !== null && r.away !== null && <Row icon={<PenLine className="h-5 w-5" aria-hidden />} title={f.result ? W.result.edit : r.state === "done" ? W.result.correct : W.result.enter} onClick={() => onResult(r)} disabled={busy} />}

        {canOrder && league && (
          <div className="border-t border-primary-100 pt-3">
            <p className="mb-2 text-[12px] font-bold uppercase tracking-wide text-primary-500">{W.order}</p>
            <div className="space-y-2">
              {next && <Row icon={<CornerRightUp className="h-5 w-5" aria-hidden />} title={W.playNext} sub={W.playNextLine(`${titleOf(next)} (${teamsOf(next)})`)} onClick={() => move("next", next)} disabled={busy} />}
              <div className="grid grid-cols-2 gap-2">
                <Row icon={<ArrowUp className="h-5 w-5" aria-hidden />} title={W.up} onClick={() => move("up", up)} disabled={busy || !up} />
                <Row icon={<ArrowDown className="h-5 w-5" aria-hidden />} title={W.down} onClick={() => move("down", down)} disabled={busy || !down} />
              </div>
            </div>
          </div>
        )}
        {canOrder && <Row icon={<Pencil className="h-5 w-5" aria-hidden />} title={W.edit} onClick={() => onEdit(r)} disabled={busy} />}

        <p role="status" aria-live="polite" className="min-h-[20px] text-[13px] font-semibold text-accent-700">
          {busy ? <Loader2 className="inline h-4 w-4 motion-safe:animate-spin" aria-hidden /> : (note ?? "")}
        </p>
        {error && (
          <p role="alert" className="text-[13px] font-medium text-red-700">
            {error}
          </p>
        )}
        {!canOrder && <p className="text-[12px] leading-relaxed text-primary-500">{W.scorerOnly}</p>}
      </div>
    </Sheet>
  );
}
