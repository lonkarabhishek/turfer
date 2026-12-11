"use client";

import { useEffect, useRef } from "react";
import { COUNT_MS, COUNT_STAGGER_MS, STATS_AGAIN_MS, countAt, countWords, stateFromJson, statsShown, type Stat } from "@/lib/appWaitlist/waitlist";
import { Reveal } from "./Reveal";

/**
 * The numbers on the app's page ("Already on TapTurf"), counting up to the
 * figure the database has now.
 *
 * The server's HTML has each figure as the page was built with it (so a
 * crawler, and a browser without JavaScript, read real numbers). When the
 * block is about to come on screen the browser asks GET
 * /api/app-waitlist/stats for the figures as they are now (shared, thirty
 * seconds), and when it is on screen each figure counts up from zero to
 * its number, one after another. While it stays on screen the numbers are
 * asked for again every minute, and a figure that changed counts on from
 * where it stands. Never a number that was not counted: a figure only
 * ever ends on the database's own (lib/appWaitlist/waitlist.ts statsShown),
 * and a read that fails leaves the page's own figures.
 *
 * The count is written straight to the figure's own text, so nothing
 * re-renders. Each figure keeps the room its final number needs (an unseen
 * copy holds it), so nothing beside it moves while it counts. A screen
 * reader is told the final number only. Under prefers-reduced-motion the
 * figures are simply shown, and updated without counting.
 */
export function LiveStats({ stats }: { stats: Stat[] }) {
  const root = useRef<HTMLDListElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const cells = [...el.querySelectorAll<HTMLElement>("[data-stat]")];
    const target = new Map(stats.map((s) => [s.key, s.n]));
    const shown = new Map<string, number>();
    const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let started = false;
    let onScreen = false;
    let asked = false;
    let gone = false;

    // The text React made is changed in place, so the node it knows stays the one on the page.
    const put = (x: HTMLElement, text: string) => {
      if (x.firstChild) x.firstChild.nodeValue = text;
      else x.textContent = text;
    };
    const say = (key: string, n: number) => {
      for (const x of el.querySelectorAll<HTMLElement>(`[data-stat-final="${key}"]`)) put(x, countWords(n));
    };
    const settle = () => {
      for (const c of cells) {
        const key = c.dataset.stat ?? "";
        const to = target.get(key);
        if (to === undefined) continue;
        shown.set(key, to);
        put(c, countWords(to));
      }
    };
    const run = () => {
      cancelAnimationFrame(raf);
      const from = new Map(cells.map((c) => [c.dataset.stat ?? "", shown.get(c.dataset.stat ?? "") ?? 0]));
      const t0 = performance.now();
      const tick = (now: number) => {
        let more = false;
        cells.forEach((c, i) => {
          const key = c.dataset.stat ?? "";
          const to = target.get(key);
          if (to === undefined) return;
          const t = (now - t0 - i * COUNT_STAGGER_MS) / COUNT_MS;
          const n = countAt(from.get(key) ?? 0, to, t);
          if (shown.get(key) !== n) put(c, countWords(n));
          shown.set(key, n);
          if (t < 1) more = true;
        });
        if (more && !gone) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const begin = () => {
      if (started) return;
      started = true;
      if (still) settle();
      else run();
    };
    const fresh = async () => {
      try {
        const res = await fetch("/api/app-waitlist/stats");
        if (!res.ok || gone) return;
        const now = statsShown(stateFromJson(await res.json()));
        let changed = false;
        for (const s of now) {
          // Only the figures this page was built with: a new one waits for the page's next build.
          if (!target.has(s.key) || target.get(s.key) === s.n) continue;
          target.set(s.key, s.n);
          say(s.key, s.n);
          changed = true;
        }
        if (!changed || gone) return;
        // Not counting yet: the figure waiting there is the new one. Counting, or counted: on from where it stands.
        if (!started) for (const c of cells) put(c, countWords(target.get(c.dataset.stat ?? "") ?? 0));
        else if (still) settle();
        else run();
      } catch {
        /* the page's own figures stay */
      }
    };

    if (typeof IntersectionObserver !== "function") {
      void fresh();
      started = true;
      settle();
      return () => {
        gone = true;
      };
    }
    // Asked for a little before the block is reached, counted when it is on screen.
    const near = new IntersectionObserver(
      (entries) => {
        if (asked || !entries.some((e) => e.isIntersecting)) return;
        asked = true;
        near.disconnect();
        void fresh();
      },
      { rootMargin: "800px 0px 800px 0px" },
    );
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) onScreen = e.isIntersecting;
        if (onScreen) begin();
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.12 },
    );
    near.observe(el);
    seen.observe(el);
    const again = window.setInterval(() => {
      if (onScreen && document.visibilityState === "visible") void fresh();
    }, STATS_AGAIN_MS);
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      near.disconnect();
      seen.disconnect();
      window.clearInterval(again);
    };
  }, [stats]);

  return (
    <dl ref={root} className="mt-10 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:flex lg:justify-between" data-app-stats>
      {stats.map((s, i) => (
        <Reveal key={s.key} delay={i * 70}>
          <dd className="relative font-display tabular text-[clamp(40px,11vw,72px)] leading-none tracking-[-0.04em] text-white">
            {/* Holds the room the final number needs; the counting figure is laid over it. */}
            <span aria-hidden className="invisible" data-stat-final={s.key}>
              {countWords(s.n)}
            </span>
            <span aria-hidden className="absolute left-0 top-0 whitespace-nowrap" data-stat={s.key}>
              {countWords(s.n)}
            </span>
            <span className="sr-only" data-stat-final={s.key}>
              {countWords(s.n)}
            </span>
          </dd>
          <dt className="mt-2 text-[14px] text-white/55">{s.label}</dt>
        </Reveal>
      ))}
    </dl>
  );
}
