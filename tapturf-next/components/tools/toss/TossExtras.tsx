"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, ImageIcon, MessageCircle, Shuffle, Smartphone, Trash2 } from "lucide-react";
import { trackTool } from "@/lib/analytics/tools";
import { funnelStep } from "@/lib/tools/tossFunnel";
import { canvasPng, saveFile, sharesFile } from "@/components/ui/canvasFile";
import {
  COINS,
  NAME_MAX,
  ORDER_MAX,
  TOSS_COPY as C,
  historyLines,
  orderNames,
  orderText,
  shuffled,
  teamName,
  tossCardOf,
  tossShareText,
  type CoinStyle,
  type TeamKey,
  type TossRecord,
  type TossTeams,
} from "@/lib/tools/tossMatch";
import { drawTossCard } from "./drawTossCard";

/**
 * The optional parts of the Cricket Toss (lib/tools/tossMatch.ts has every
 * rule and word): Match Mode's fields, sharing the result, the last
 * tosses, a random batting order, the coin's look and the home screen
 * hint. None of them is in the way of the quick toss: each is a quiet row
 * that opens only when tapped, or shows only after the coin has landed.
 */

const TOOL = "toss";
const input = "w-full h-12 px-3.5 rounded-xl bg-primary-50 border border-primary-200 text-[16px] text-primary-900 placeholder:text-primary-300 focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:bg-white transition-colors";
const chip = (on: boolean) => `press-tight min-h-11 px-3.5 rounded-full border text-[14px] font-semibold truncate transition-colors ${on ? "border-accent-500 bg-accent-50 text-accent-800" : "border-primary-200 bg-white text-primary-700 hover:border-accent-400"}`;

/** Match Mode: the two teams and who calls. */
export function MatchFields({ teams, onChange, disabled }: { teams: TossTeams; onChange: (t: TossTeams) => void; disabled?: boolean }) {
  return (
    <div className="rounded-2xl border border-primary-200 p-3 space-y-2.5">
      <div className="grid grid-cols-2 gap-2">
        {(["a", "b"] as TeamKey[]).map((k) => (
          <input
            key={k}
            type="text"
            value={teams[k]}
            onChange={(e) => onChange({ ...teams, [k]: e.target.value.slice(0, NAME_MAX) })}
            placeholder={k === "a" ? C.teamA : C.teamB}
            aria-label={k === "a" ? C.teamA : C.teamB}
            maxLength={NAME_MAX}
            autoComplete="off"
            disabled={disabled}
            className={input}
          />
        ))}
      </div>
      <div>
        <p id="toss-caller" className="text-[13px] font-semibold text-primary-800 mb-1.5">
          {C.caller}
        </p>
        <div role="radiogroup" aria-labelledby="toss-caller" className="grid grid-cols-2 gap-2">
          {(["a", "b"] as TeamKey[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={teams.caller === k} disabled={disabled} onClick={() => onChange({ ...teams, caller: k })} className={chip(teams.caller === k)}>
              {teamName(teams, k)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** After the coin lands: the result to WhatsApp as text, or as a picture. */
export function TossShare({ record }: { record: TossRecord }) {
  const [note, setNote] = useState("");
  const text = tossShareText(record, `${typeof window === "undefined" ? "https://www.tapturf.in" : window.location.origin}/tools/cricket-toss`);
  const shared = (how: string) => {
    trackTool("tool_cta_clicked", TOOL, { href: "share", how, match: !!record.teams });
    funnelStep("share");
  };
  // Nothing is waited on before the share sheet or the save: iOS Safari only allows them from the tap itself.
  const picture = () => {
    setNote("");
    const canvas = document.createElement("canvas");
    const card = tossCardOf(record);
    const file = drawTossCard(canvas, card) ? canvasPng(canvas, card.fileName) : null;
    if (!file) return setNote(C.failed);
    shared("picture");
    if (sharesFile(file)) {
      navigator.share({ files: [file] }).catch(() => {
        /* closed the share sheet */
      });
      return;
    }
    saveFile(file);
    setNote(C.saved);
  };
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" onClick={() => shared("whatsapp")} className="press-tight inline-flex items-center justify-center gap-2 h-12 rounded-full bg-[#25D366] text-white text-[15px] font-bold">
          <MessageCircle className="w-4 h-4" aria-hidden /> {C.whatsapp}
        </a>
        <button type="button" onClick={picture} className="press-tight inline-flex items-center justify-center gap-2 h-12 rounded-full border-2 border-primary-200 bg-white text-[15px] font-bold text-primary-800">
          <ImageIcon className="w-4 h-4" aria-hidden /> {C.card}
        </button>
      </div>
      <p role="status" className="mt-1 min-h-4 text-center text-[13px] text-primary-500">
        {note}
      </p>
    </div>
  );
}

/** The last tosses on this phone. */
export function TossHistory({ list, now, onClear }: { list: TossRecord[]; now: number; onClear: () => void }) {
  if (!list.length) return null;
  return (
    <details className="group rounded-2xl border border-primary-200 bg-white">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3.5 text-[15px] font-semibold text-primary-900 [&::-webkit-details-marker]:hidden">
        <span>
          {C.history} <span className="font-normal text-primary-500 tabular-nums">({list.length})</span>
        </span>
        <span className="text-[13px] font-normal text-primary-500 group-open:hidden">Show</span>
      </summary>
      <div className="px-3.5 pb-3">
        <ul className="divide-y divide-primary-100">
          {list.map((r) => {
            const l = historyLines(r, now);
            return (
              <li key={r.at} className="py-2">
                <p className="text-[14px] font-semibold text-primary-900 break-words">{l.main}</p>
                <p className="text-[12px] text-primary-500 break-words capitalize">{l.sub}</p>
              </li>
            );
          })}
        </ul>
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="text-[12px] text-primary-400">{C.historyNote}</p>
          <button type="button" onClick={onClear} className="min-h-11 px-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary-600 hover:text-primary-900">
            <Trash2 className="w-3.5 h-3.5" aria-hidden /> {C.clear}
          </button>
        </div>
      </div>
    </details>
  );
}

/** A random batting order: names in, a shuffled list out. */
export function BattingOrder({ team }: { team?: string | null }) {
  const [text, setText] = useState("");
  const [order, setOrder] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const names = orderNames(text);
  const shuffle = () => {
    if (names.length < 2) return;
    const rand = () => {
      try {
        return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
      } catch {
        return Math.random();
      }
    };
    setOrder(shuffled(names, rand));
    setCopied(false);
    trackTool("tool_action", TOOL, { action: "batting_order", players: names.length });
    funnelStep("tool");
  };
  const copy = async () => {
    if (!order) return;
    const body = orderText(order, team);
    try {
      await navigator.clipboard.writeText(body);
      setCopied(true);
    } catch {
      window.prompt(C.copyOrder, body);
    }
  };
  return (
    <details className="group rounded-2xl border border-primary-200 bg-white">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3.5 text-[15px] font-semibold text-primary-900 [&::-webkit-details-marker]:hidden">
        <span className="inline-flex items-center gap-2">
          <Shuffle className="w-4 h-4 text-accent-600" aria-hidden /> {C.order}
        </span>
        <span className="text-[13px] font-normal text-primary-500 group-open:hidden">Open</span>
      </summary>
      <div className="px-3.5 pb-3.5">
        <label htmlFor="toss-order" className="block text-[13px] font-semibold text-primary-800 mb-1.5">
          {C.orderHint}
        </label>
        <textarea
          id="toss-order"
          value={text}
          onChange={(e) => {
            setText(e.target.value.slice(0, 600));
            setOrder(null);
          }}
          rows={4}
          placeholder={"Asha\nRavi\nKiran\nMeera"}
          className="w-full rounded-xl bg-primary-50 border border-primary-200 px-3.5 py-3 text-[16px] text-primary-900 placeholder:text-primary-300 focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:bg-white transition-colors"
        />
        <p className="mt-1 text-[12px] text-primary-400 tabular-nums">
          {names.length} of {ORDER_MAX} players{names.length === 1 ? ", add one more" : ""}
        </p>
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={shuffle} disabled={names.length < 2} className="press-tight inline-flex items-center justify-center gap-2 h-12 px-5 rounded-full bg-primary-900 text-white text-[15px] font-bold hover:bg-accent-600 disabled:opacity-40">
            <Shuffle className="w-4 h-4" aria-hidden /> {order ? C.reshuffle : C.shuffle}
          </button>
          {order && (
            <button type="button" onClick={() => void copy()} className="press-tight inline-flex items-center justify-center gap-2 h-12 px-4 rounded-full border border-primary-200 bg-white text-[14px] font-semibold text-primary-800">
              {copied ? <Check className="w-4 h-4 text-accent-600" aria-hidden /> : <Copy className="w-4 h-4" aria-hidden />} {copied ? C.copied : C.copyOrder}
            </button>
          )}
        </div>
        {order && (
          <ol aria-live="polite" className="mt-3 rounded-xl bg-primary-900 text-white px-4 py-3 space-y-1 text-[15px]">
            {order.map((n, i) => (
              <li key={n} className="flex gap-3">
                <span className="w-5 shrink-0 text-right tabular-nums text-primary-300">{i + 1}</span>
                <span className="min-w-0 break-words">{n}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </details>
  );
}

/** The coin's look and the buzz when it lands. */
export function CoinSettings({ coin, onCoin, buzz, onBuzz, canBuzz }: { coin: CoinStyle; onCoin: (c: CoinStyle) => void; buzz: boolean; onBuzz: (on: boolean) => void; canBuzz: boolean }) {
  return (
    <div className="rounded-2xl border border-primary-200 bg-white p-3 space-y-2.5">
      <div>
        <p id="toss-coin-look" className="text-[13px] font-semibold text-primary-800 mb-1.5">
          {C.coin}
        </p>
        <div role="radiogroup" aria-labelledby="toss-coin-look" className="flex flex-wrap gap-1.5">
          {COINS.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={coin === c.id} onClick={() => onCoin(c.id)} className={chip(coin === c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      </div>
      {canBuzz && (
        <label className="flex items-center gap-2.5 min-h-11 text-[14px] text-primary-800 cursor-pointer">
          <input type="checkbox" checked={buzz} onChange={(e) => onBuzz(e.target.checked)} className="size-5 accent-accent-600" />
          {C.buzz}
        </label>
      )}
    </div>
  );
}

/** For someone who has tossed a few times here: one quiet line, never a pop-up. */
export function ShortcutHint({ onOpen }: { onOpen: () => void }) {
  return (
    <p className="flex items-center gap-2 rounded-2xl bg-primary-50 px-3.5 py-2 text-[13px] text-primary-600 leading-snug">
      <Smartphone className="w-4 h-4 shrink-0 text-primary-500" aria-hidden />
      <span className="min-w-0 flex-1">{C.shortcut}</span>
      <button type="button" onClick={onOpen} className="shrink-0 min-h-11 px-2 font-semibold text-accent-700 underline underline-offset-2">
        {C.shortcutCta}
      </button>
    </p>
  );
}

/** The other tools, once the toss is done. */
export function NextTools({ items }: { items: { href: string; label: string }[] }) {
  return (
    <div className="flex flex-wrap justify-center gap-1.5">
      {items.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          onClick={() => {
            trackTool("tool_cta_clicked", TOOL, { href: t.href });
            funnelStep("tool");
          }}
          className="press-tight inline-flex items-center min-h-11 px-3.5 rounded-full bg-primary-100 text-[13px] font-semibold text-primary-800 hover:bg-primary-200"
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}
