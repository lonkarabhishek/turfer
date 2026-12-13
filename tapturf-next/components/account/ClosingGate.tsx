"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { CLOSE_COPY, CLOSE_PATH, errorLine, gateLine, type DeletionError } from "@/lib/account/close";
import { keepAccount } from "@/lib/account/client";
import { noteClosing, readClosing, subscribeClosing } from "@/lib/account/closing";

/**
 * The one screen an account sees while it waits to be deleted
 * (lib/account/close.ts): the date, Keep my account, and Log out. It
 * stands over every page for whoever is signed in to that account (the
 * profile read says so, lib/account/closing.ts), so nobody carries on in
 * an account that is about to go without knowing. Not on the policy pages,
 * so they can be read, nor on the delete page itself, which says the same
 * in its own words.
 *
 * The first render knows nobody (the house rule): what this browser noted
 * is read after it, through useSyncExternalStore with nothing on the server.
 */
const OPEN_PATHS = [CLOSE_PATH, "/privacy", "/terms", "/login"];
const nothing = () => null;

export function ClosingGate() {
  const { user, settled, logout, getToken, refreshUser } = useAuth();
  const pathname = usePathname() ?? "";
  const due = useSyncExternalStore(subscribeClosing, readClosing, nothing);
  const [busy, setBusy] = useState<"keep" | "out" | null>(null);
  const [error, setError] = useState<DeletionError | null>(null);
  const [kept, setKept] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  // Nobody signed in here: nothing to keep in mind.
  useEffect(() => {
    if (settled && !user && readClosing()) noteClosing(null);
  }, [settled, user]);

  const show = !!user && !!due && !OPEN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  useEffect(() => {
    if (show) heading.current?.focus();
  }, [show]);

  // "Your account is staying" for a few seconds after Keep.
  useEffect(() => {
    if (!kept) return;
    const t = window.setTimeout(() => setKept(false), 6000);
    return () => window.clearTimeout(t);
  }, [kept]);

  if (kept && !show) {
    return (
      <div role="status" className="fixed inset-x-0 top-3 z-[90] mx-auto w-fit max-w-[92vw] rounded-full bg-gray-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg">
        {CLOSE_COPY.kept}
      </div>
    );
  }
  if (!show || !due) return null;

  const keep = async () => {
    if (busy) return;
    setBusy("keep");
    setError(null);
    const t = await getToken();
    if (!("token" in t)) {
      setBusy(null);
      setError("unavailable");
      return;
    }
    const a = await keepAccount(t.token);
    setBusy(null);
    if (a.status === 200 && "state" in a.body && a.body.state === "none") {
      noteClosing(null);
      setKept(true);
      void refreshUser();
      return;
    }
    setError("error" in a.body ? a.body.error : "unavailable");
  };

  const out = async () => {
    if (busy) return;
    setBusy("out");
    await logout();
    noteClosing(null);
    window.location.href = "/";
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto bg-gray-900/70 p-4 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-labelledby="closing-gate-h" aria-describedby="closing-gate-p" data-closing-gate>
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-elevated">
        <h2 id="closing-gate-h" ref={heading} tabIndex={-1} className="font-display text-xl font-bold text-gray-900 outline-none">
          {CLOSE_COPY.gateTitle}
        </h2>
        <p id="closing-gate-p" className="mt-2 text-[15px] leading-relaxed text-gray-600">
          {gateLine(due)}
        </p>
        {error && (
          <p className="mt-3 text-sm font-medium text-hot-600" role="alert">
            {errorLine(error)}
          </p>
        )}
        <button type="button" onClick={keep} disabled={!!busy} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent-500 px-4 text-[15px] font-semibold text-white transition-colors hover:bg-accent-600 disabled:opacity-60">
          {busy === "keep" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {busy === "keep" ? CLOSE_COPY.keeping : CLOSE_COPY.back}
        </button>
        <button type="button" onClick={out} disabled={!!busy} className="mt-2 flex min-h-12 w-full items-center justify-center rounded-xl border border-gray-200 px-4 text-[15px] font-semibold text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-60">
          {CLOSE_COPY.gateOut}
        </button>
      </div>
    </div>
  );
}
