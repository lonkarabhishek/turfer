"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { SCORER_SWITCH } from "@/lib/live/scorer";

/**
 * "Show my name on scorecards I score" (lib/live/scorer.ts): saved at once, like the email switches. Hidden until the
 * server answers, and before the database file is applied (the route answers ready false).
 */
export function ScorerNameSwitch() {
  const { getToken } = useAuth();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    void (async () => {
      const tok = await getToken();
      if (!tok) return;
      const r = await fetch("/api/account/scorer-name", { headers: { Authorization: `Bearer ${tok}` } }).catch(() => null);
      const d = r && r.ok ? ((await r.json().catch(() => null)) as { show?: unknown } | null) : null;
      if (live && d && typeof d.show === "boolean") setOn(d.show);
    })();
    return () => {
      live = false;
    };
  }, [getToken]);
  if (on === null) return null;
  const flip = async () => {
    const next = !on;
    setBusy(true);
    setError(false);
    const tok = await getToken();
    const r = tok
      ? await fetch("/api/account/scorer-name", { method: "POST", headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" }, body: JSON.stringify({ show: next }) }).catch(() => null)
      : null;
    if (r && r.ok) setOn(next);
    else setError(true);
    setBusy(false);
  };
  return (
    <div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={busy}
        onClick={() => void flip()}
        className="w-full min-h-14 py-2 flex items-center justify-between gap-4 text-left cursor-pointer disabled:opacity-50"
      >
        <span className="min-w-0">
          <span className="block text-[14px] font-semibold text-primary-800">{SCORER_SWITCH.label}</span>
          <span className="block text-[12px] text-primary-500 mt-0.5">{SCORER_SWITCH.note}</span>
        </span>
        <span className={`relative w-[51px] h-[31px] rounded-full shrink-0 transition-colors ${on ? "bg-accent-500" : "bg-primary-300"}`} aria-hidden>
          <span className={`absolute top-[2px] left-[2px] w-[27px] h-[27px] bg-white rounded-full shadow-sm motion-safe:transition-transform motion-safe:duration-200 ${on ? "translate-x-[20px]" : ""}`} />
        </span>
      </button>
      {error && (
        <p role="alert" className="text-[13px] text-hot-600 font-medium">
          Couldn&rsquo;t save that. Try again.
        </p>
      )}
    </div>
  );
}
