"use client";

import { useEffect, useRef } from "react";
import type { Controls } from "./controls";

/**
 * The auctioneer's keys, on a laptop only: Space pause or resume, 1 to 9
 * record the picked amount for that team, S sold and U unsold (each press
 * is one tap of its two-step button), Z undo, N random draw with nobody on
 * the block, + ten more seconds. Never while typing in a field, never
 * with Ctrl, Alt or the command key held, never under an open sheet, and
 * never on a held-down key.
 */

/** What the hint line lists, in the order it lists them. */
export const SHORTCUTS: [string, string][] = [
  ["Space", "pause or resume"],
  ["1 to 9", "bid for that team"],
  ["S", "sold"],
  ["U", "unsold"],
  ["Z", "undo"],
  ["N", "random draw"],
  ["+", "10 more seconds"],
];

const WIDE = "(min-width: 1024px)";

export function useShortcuts(c: Controls): void {
  const ref = useRef(c);
  useEffect(() => {
    ref.current = c;
  });
  useEffect(() => {
    // Whether focus last moved by Tab: only then is Space left to the focused button.
    let tabbed = false;
    let swallowSpace = false;
    const onPointer = () => {
      tabbed = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") {
        tabbed = true;
        return;
      }
      const c = ref.current;
      if (c.auction.status !== "live") return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return;
      if (!window.matchMedia(WIDE).matches) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const t = e.target instanceof HTMLElement ? e.target : null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const onControl = !!t && /^(BUTTON|A|SUMMARY)$/.test(t.tagName);
      const k = e.key;
      if (k === " " || k === "Spacebar") {
        // Someone moving through the page by keyboard presses the button they are on.
        if (onControl && tabbed) return;
        e.preventDefault();
        swallowSpace = true;
        c.pauseResume();
        return;
      }
      if (k === "+" || (k === "=" && !e.shiftKey)) {
        if (!c.lot) return;
        e.preventDefault();
        c.extend(10);
        return;
      }
      if (e.shiftKey) return;
      if (/^[1-9]$/.test(k)) {
        const team = c.auction.teams[Number(k) - 1];
        if (!c.lot || !team) return;
        e.preventDefault();
        c.bid(team);
        return;
      }
      switch (k.toLowerCase()) {
        case "s":
          if (c.lot) c.sold();
          break;
        case "u":
          if (c.lot) c.unsold();
          break;
        case "z":
          c.undo();
          break;
        case "n":
          if (!c.lot) c.draw();
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      // A button fires on Space coming up: the one that was just a shortcut must not.
      if ((e.key === " " || e.key === "Spacebar") && swallowSpace) {
        swallowSpace = false;
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerdown", onPointer, true);
    };
  }, []);
}
