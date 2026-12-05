"use client";

import type { CSSProperties, ReactNode } from "react";
import { money } from "@/lib/auction/rules";
import { readAmount } from "@/lib/auction/sheet";
import { ROLE_LABEL, ROLE_SHORT, type Auction, type Player, type Role } from "@/lib/auction/types";
import { teamOf } from "../../ui";

/**
 * Small parts the Players tab's list and sheets share: the light form's
 * classes, a role tag that reads on white, a player's status in words.
 */

export const fieldCls =
  "w-full h-12 px-3.5 rounded-xl bg-primary-50 border border-primary-200 text-[16px] text-primary-900 placeholder:text-primary-400 focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:bg-white disabled:opacity-60";
export const labelCls = "block text-[13px] font-semibold text-primary-800 mb-1.5";
export const hintCls = "mt-1.5 text-[12px] leading-snug text-primary-500";
export const primaryBtn =
  "press-tight inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full bg-primary-600 text-white text-[15px] font-semibold hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed";
export const quietBtn =
  "press-tight inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full border border-primary-200 bg-white text-primary-900 text-[15px] font-semibold hover:bg-primary-50 disabled:opacity-50 disabled:cursor-not-allowed";
export const dangerBtn =
  "press-tight inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full bg-red-600 text-white text-[15px] font-semibold hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed";

/**
 * A sheet's action bar that stays on screen while the form scrolls under it. The house Sheet pads its own
 * bottom (the phone's safe area, 1.25rem at least): the bar reaches down through that padding, so nothing shows beneath it.
 */
export const footCls = "sticky -mx-5 space-y-2 border-t border-primary-100 bg-white px-5 pt-3";
const FOOT = "max(1.25rem, var(--safe-b, env(safe-area-inset-bottom)))";
export const footStyle: CSSProperties = { bottom: `calc(-1 * ${FOOT})`, marginBottom: `calc(-1 * ${FOOT})`, paddingBottom: FOOT };

/** The role colours of the stage, darkened so they read on white. */
const ROLE_INK: Record<Role, [string, string, string]> = {
  bat: ["#e0f2fe", "#075985", "#bae6fd"],
  bowl: ["#fce7f3", "#9d174d", "#fbcfe8"],
  all: ["#ecfccb", "#3f6212", "#d9f99d"],
  wk: ["#fef3c7", "#92400e", "#fde68a"],
};

export function RolePill({ role, long = false, className = "" }: { role: Role | null; long?: boolean; className?: string }) {
  if (!role) return null;
  const [bg, ink, line] = ROLE_INK[role];
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide ${className}`} style={{ background: bg, color: ink, border: `1px solid ${line}` }} title={ROLE_LABEL[role]}>
      {long ? ROLE_LABEL[role] : ROLE_SHORT[role]}
      {!long && <span className="sr-only"> ({ROLE_LABEL[role]})</span>}
    </span>
  );
}

/** What was typed as an amount: a whole number ("2,000", "2k", "1.5 L"), nothing, or not a price. */
export function typedAmount(text: string): number | null | "bad" {
  const t = text.trim();
  if (t === "") return null;
  const n = readAmount(t);
  return n === null ? "bad" : n;
}

/** What became of a player, in the room's words. */
export function statusText(a: Pick<Auction, "teams" | "lot" | "settings">, p: Player): string {
  if (a.lot?.player === p.id) return "On the block";
  if (p.status === "unsold") return "Unsold";
  if (p.status === "sold") {
    const team = teamOf(a, p.team)?.name ?? "a team";
    const price = p.price ? ` for ${money(p.price, a.settings.unit)}` : "";
    return p.retained ? `Pre-selected by ${team}${price}` : `Sold to ${team}${price}`;
  }
  return "To come";
}

export function PlayerStatus({ auction, player, className = "" }: { auction: Auction; player: Player; className?: string }) {
  const text = statusText(auction, player);
  if (auction.lot?.player === player.id) {
    return (
      <span className={`inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[12px] font-bold text-amber-900 ${className}`}>
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden />
        {text}
      </span>
    );
  }
  if (player.status === "unsold") return <span className={`inline-flex items-center rounded-full bg-primary-100 px-2.5 py-0.5 text-[12px] font-bold text-primary-500 ${className}`}>{text}</span>;
  if (player.status === "sold") {
    const team = teamOf(auction, player.team);
    return (
      <span className={`text-[13px] font-semibold leading-snug text-primary-900 ${className}`}>
        <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: team?.color ?? "#9ca3af" }} aria-hidden />
        {text}
      </span>
    );
  }
  return <span className={`text-[13px] text-primary-500 ${className}`}>{text}</span>;
}

/** A sheet's heading with its close button. */
export function SheetHead({ id, title, sub, onClose, locked = false }: { id: string; title: string; sub?: ReactNode; onClose: () => void; locked?: boolean }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <h2 id={id} className="break-words text-[20px] font-bold leading-tight text-primary-900">
          {title}
        </h2>
        {sub && <p className="mt-1 text-[14px] leading-snug text-primary-600">{sub}</p>}
      </div>
      <button type="button" onClick={onClose} disabled={locked} aria-label="Close" className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-500 hover:bg-primary-100 disabled:opacity-40">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}

export function ErrorLine({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-[14px] font-medium leading-snug text-red-700">
      {children}
    </p>
  );
}

/** When something happened, in India's time: "4 Dec, 4:12 pm". */
export function whenText(ms: number): string {
  try {
    return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(ms));
  } catch {
    return "";
  }
}
