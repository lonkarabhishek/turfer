/**
 * The health check's rules (app/api/health/route.ts; the site owner, 29 Nov
 * 2026, after the database stalled for four and a half hours overnight
 * while cached pages kept answering 200: "Uptime monitor looks good please
 * make it"). An uptime monitor asks GET /api/health every few minutes; the
 * answer is 200 only when the database itself answered just now, so a
 * stalled database is seen in minutes even though the home page is served
 * from the CDN.
 *
 * One small read of the database (the caller's `ask`), given up after
 * ASK_TIMEOUT_MS. The answer is remembered per server instance: a good one
 * for OK_FOR_MS, a bad one for BAD_FOR_MS, and asks that arrive together
 * share one read, so however often the address is hit the database sees at
 * most one tiny read every few seconds per instance. Pure but for the
 * injected ask and clock (npm run test:traffic).
 */

/** A good answer is used again for this long. */
export const OK_FOR_MS = 20_000;
/** A bad answer is used again for this long: short, so recovery shows quickly. */
export const BAD_FOR_MS = 5_000;
/** How long the database gets to answer the one small read. */
export const ASK_TIMEOUT_MS = 6_000;

export type Health = { ok: boolean; ms: number; why?: "timeout" | "error" };

/** Resolves true when the database answered, false when it refused; may reject or hang. */
export type Ask = (signal: AbortSignal) => Promise<boolean>;

export function createHealthProbe(ask: Ask, now: () => number = Date.now, timeoutMs = ASK_TIMEOUT_MS) {
  let kept: { at: number; health: Health } | null = null;
  let running: Promise<Health> | null = null;

  async function run(): Promise<Health> {
    const started = now();
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<"late">((resolve) => {
      timer = setTimeout(() => {
        stop.abort();
        resolve("late");
      }, timeoutMs);
    });
    let health: Health;
    try {
      const answer = await Promise.race([ask(stop.signal), late]);
      health = answer === "late" ? { ok: false, ms: now() - started, why: "timeout" } : answer ? { ok: true, ms: now() - started } : { ok: false, ms: now() - started, why: "error" };
    } catch {
      health = { ok: false, ms: now() - started, why: stop.signal.aborted ? "timeout" : "error" };
    } finally {
      if (timer) clearTimeout(timer);
    }
    kept = { at: now(), health };
    return health;
  }

  return {
    /** The database's health: the kept answer while it is fresh, else one shared read. */
    check(): Promise<Health> {
      if (kept && now() - kept.at < (kept.health.ok ? OK_FOR_MS : BAD_FOR_MS)) return Promise.resolve(kept.health);
      if (!running) {
        running = run().finally(() => {
          running = null;
        });
      }
      return running;
    },
  };
}
