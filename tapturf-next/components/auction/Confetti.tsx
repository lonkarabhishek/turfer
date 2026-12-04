"use client";

import { useEffect, useRef } from "react";

/**
 * A burst of paper over the stage when a player is sold: gold and the
 * buying team's colour. Drawn on one canvas for about three seconds, then
 * gone; nothing at all under prefers-reduced-motion.
 */
export function Confetti({ color, runKey }: { color: string; runKey: number | string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const g = canvas.getContext("2d");
    if (!g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    g.scale(dpr, dpr);
    const colors = ["#f5c451", "#fff1c2", "#ffffff", color, color];
    const n = Math.min(220, Math.round((w * h) / 4500) + 60);
    const bits = Array.from({ length: n }, (_, i) => {
      const fromLeft = i % 2 === 0;
      const angle = (fromLeft ? -Math.PI / 3 : (-2 * Math.PI) / 3) + (Math.random() - 0.5) * 0.9;
      const speed = (0.9 + Math.random() * 0.9) * Math.max(w, h) * 0.018;
      return { x: fromLeft ? w * 0.08 : w * 0.92, y: h * 0.75, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, size: 5 + Math.random() * 7, rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.4, color: colors[i % colors.length], life: 1 };
    });
    let raf = 0;
    let last = performance.now();
    const start = last;
    const draw = (now: number) => {
      const dt = Math.min(40, now - last) / 16.7;
      last = now;
      g.clearRect(0, 0, w, h);
      const age = now - start;
      for (const b of bits) {
        b.vy += 0.32 * dt;
        b.vx *= 0.992;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.spin * dt;
        if (age > 2200) b.life = Math.max(0, b.life - 0.02 * dt);
        g.save();
        g.globalAlpha = b.life;
        g.translate(b.x, b.y);
        g.rotate(b.rot);
        g.fillStyle = b.color;
        g.fillRect(-b.size / 2, -b.size / 3, b.size, b.size * 0.62);
        g.restore();
      }
      if (age < 3400) raf = requestAnimationFrame(draw);
      else g.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [color, runKey]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
