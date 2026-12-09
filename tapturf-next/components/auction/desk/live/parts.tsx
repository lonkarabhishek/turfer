"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { AlertTriangle, Info, Play } from "lucide-react";
import type { Controls } from "./controls";
import { IDLE_PAUSED_LINE, idlePaused } from "@/lib/auction/quiet";

/**
 * A desk button. "off" switches it off for screen readers and taps
 * without making it a disabled control: a disabled button that has focus
 * swallows the keys after it, and the desk's shortcuts must keep working
 * right after a tap (a tap while it is off can still say why). A tap with
 * a mouse or finger also lets go of focus, so Space is always pause and
 * never "press that button again".
 */
export function Btn({ off = false, onClick, onOffClick, className = "", children, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "disabled" | "type"> & { off?: boolean; /** A tap while it is off: to say why. */ onOffClick?: () => void }) {
  return (
    <button
      type="button"
      {...rest}
      aria-disabled={off || undefined}
      onClick={(e) => {
        if (e.detail > 0) e.currentTarget.blur();
        if (off) onOffClick?.();
        else onClick?.(e);
      }}
      className={`${className} ${off ? "cursor-default" : "cursor-pointer"}`}
    >
      {children}
    </button>
  );
}

/** A key's name beside the control it presses. Wide screens only: a phone has no keys. */
export function Key({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <kbd aria-hidden className={`hidden min-w-[1.35rem] items-center justify-center rounded-md border border-white/20 bg-black/30 px-1 font-sans text-[11px] font-bold leading-[1.15rem] text-white/75 lg:inline-flex ${className}`}>
      {children}
    </kbd>
  );
}

/**
 * The one line over the bid buttons, always the same height so nothing
 * under it moves: why the last tap was refused, paused (with Resume),
 * what the typed amount needs, or what a tap will do.
 */
export function NoticeLine({ c, hint }: { c: Controls; hint: string }) {
  const { auction, amountWhy, note } = c;
  const paused = auction.paused;
  const tone: "quiet" | "info" | "paused" | "error" = note ? "error" : paused ? "paused" : amountWhy ? "info" : "quiet";
  const text = note ?? (paused ? (c.restored ? "Back on the block, paused. Resume when ready." : idlePaused(auction) ? IDLE_PAUSED_LINE : "Paused. Bids wait until you resume.") : (amountWhy ?? hint));
  const look =
    tone === "error"
      ? { background: "rgba(244,63,94,0.18)", borderColor: "rgba(251,113,133,0.6)", color: "#fecdd3" }
      : tone === "paused"
        ? { background: "rgba(245,196,81,0.14)", borderColor: "rgba(245,196,81,0.6)", color: "#fde9b0" }
        : tone === "info"
          ? { background: "rgba(56,189,248,0.12)", borderColor: "rgba(56,189,248,0.45)", color: "#bae6fd" }
          : { background: "rgba(255,255,255,0.04)", borderColor: "var(--au-line)", color: "var(--au-dim)" };
  return (
    <div className="flex h-[52px] items-center gap-2.5 rounded-2xl border pl-3 pr-1" style={look}>
      {tone === "error" ? <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden /> : tone !== "quiet" ? <Info className="h-4 w-4 shrink-0" aria-hidden /> : null}
      <p role="status" aria-live="polite" className={`line-clamp-2 min-w-0 flex-1 pr-2 text-[13px] leading-snug ${tone === "quiet" ? "" : "font-semibold"}`}>
        {text}
      </p>
      {paused && (
        <Btn off={c.wait} onClick={c.pauseResume} className="auction-gold-fill inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-4 text-[14px] font-extrabold">
          <Play className="h-4 w-4" aria-hidden />
          Resume
          <Key className="!border-black/25 !bg-black/10 !text-black/70">Space</Key>
        </Btn>
      )}
    </div>
  );
}
