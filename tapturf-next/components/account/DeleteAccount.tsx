"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { CLOSE_COPY, CLOSE_EMAIL, CLOSE_PATH, doneLine, effectLines, errorLine, type CloseEffects, type DeletionError } from "@/lib/account/close";
import { askDeletion, getDeletion, keepAccount } from "@/lib/account/client";
import { noteClosing } from "@/lib/account/closing";

/**
 * The delete page's working part (app/delete-account/page.tsx;
 * lib/account/close.ts has the rule and every word). Signed out it says
 * how it works and asks for a log-in. Signed in it first asks the server
 * what deleting THIS account would do and says it, then one tick and one
 * button. Afterwards this device is logged out and the page says the date.
 * An account that already waits sees the date and Keep my account.
 */
type View =
  | { k: "loading" }
  | { k: "ask"; effects: CloseEffects }
  | { k: "waiting"; due: string }
  | { k: "cannot"; why: DeletionError }
  | { k: "done"; due: string }
  | { k: "kept" };

const CARD = "rounded-2xl border border-gray-200 bg-white p-5 sm:p-6";
const STEP = "flex gap-3";
const DOT = "mt-1.5 h-2 w-2 flex-none rounded-full bg-gray-300";

function Steps({ lines }: { lines: string[] }) {
  return (
    <ul className="mt-4 space-y-4 text-[15px] leading-relaxed text-gray-700">
      <li className={STEP}>
        <span className={DOT} aria-hidden />
        <span>
          <strong className="font-semibold text-gray-900">{CLOSE_COPY.nowHead}.</strong> {CLOSE_COPY.now}
          {lines.map((l) => (
            <span key={l} className="mt-1 block" data-close-effect>
              {l}
            </span>
          ))}
        </span>
      </li>
      <li className={STEP}>
        <span className={DOT} aria-hidden />
        <span>
          <strong className="font-semibold text-gray-900">{CLOSE_COPY.waitHead}.</strong> {CLOSE_COPY.wait}
        </span>
      </li>
      <li className={STEP}>
        <span className={DOT} aria-hidden />
        <span>
          <strong className="font-semibold text-gray-900">{CLOSE_COPY.thenHead}.</strong> {CLOSE_COPY.then}
          <span className="mt-1 block">{CLOSE_COPY.stays}</span>
        </span>
      </li>
    </ul>
  );
}

export function DeleteAccount() {
  const { user, settled, getToken, logout, refreshUser } = useAuth();
  const [view, setView] = useState<View>({ k: "loading" });
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<DeletionError | null>(null);
  const userId = user?.id ?? null;
  const finished = view.k === "done" || view.k === "kept";
  // The sign-in's token reader, held so the read below runs once per account, not once per render of the sign-in.
  const tokenOf = useRef(getToken);
  useEffect(() => {
    tokenOf.current = getToken;
  });

  // Signed in: ask what deleting this account would do, once. Changes nothing.
  useEffect(() => {
    if (!settled || !userId || finished) return;
    let off = false;
    (async () => {
      const t = await tokenOf.current();
      if (off) return;
      if (!("token" in t)) return setView({ k: "cannot", why: "unavailable" });
      const a = await getDeletion(t.token);
      if (off) return;
      const b = a.body;
      if ("error" in b) return setView({ k: "cannot", why: b.error });
      if (b.state === "waiting") {
        noteClosing(b.due);
        return setView({ k: "waiting", due: b.due });
      }
      if ("can" in b && b.can) return setView({ k: "ask", effects: b.effects });
      setView({ k: "cannot", why: "team" });
    })();
    return () => {
      off = true;
    };
  }, [settled, userId, finished]);

  const ask = async () => {
    if (busy || !agreed) return;
    setBusy(true);
    setError(null);
    const t = await getToken();
    if (!("token" in t)) {
      setBusy(false);
      return setError("unavailable");
    }
    const a = await askDeletion(t.token);
    if (a.status === 200 && "state" in a.body && a.body.state === "waiting") {
      const due = a.body.due;
      setView({ k: "done", due });
      await logout();
      noteClosing(null);
      setBusy(false);
      return;
    }
    setBusy(false);
    setError("error" in a.body ? a.body.error : "unavailable");
  };

  const keep = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const t = await getToken();
    if (!("token" in t)) {
      setBusy(false);
      return setError("unavailable");
    }
    const a = await keepAccount(t.token);
    setBusy(false);
    if (a.status === 200 && "state" in a.body && a.body.state === "none") {
      noteClosing(null);
      setView({ k: "kept" });
      void refreshUser();
      return;
    }
    setError("error" in a.body ? a.body.error : "unavailable");
  };

  if (view.k === "done") {
    return (
      <section className={CARD} role="status" data-close-view="done">
        <h2 className="font-display text-xl font-bold text-gray-900">{CLOSE_COPY.doneTitle}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-gray-700">{doneLine(view.due)}</p>
        <p className="mt-1 text-[15px] leading-relaxed text-gray-700">{CLOSE_COPY.doneOut}</p>
        <p className="mt-1 text-[15px] leading-relaxed text-gray-700">{CLOSE_COPY.doneKeep}</p>
        <Link href="/" className="mt-5 inline-flex min-h-11 items-center rounded-xl border border-gray-200 px-4 text-sm font-semibold text-gray-800 hover:bg-gray-50">
          Go to TapTurf
        </Link>
      </section>
    );
  }
  if (view.k === "kept") {
    return (
      <section className={CARD} role="status" data-close-view="kept">
        <h2 className="font-display text-xl font-bold text-gray-900">{CLOSE_COPY.kept}</h2>
        <Link href="/dashboard" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-gray-800">
          Go to Me
        </Link>
      </section>
    );
  }

  // Nobody signed in (or not known yet): how it works, and the way in.
  if (!settled || !user) {
    return (
      <section className={CARD} data-close-view="out">
        <p className="text-[15px] leading-relaxed text-gray-700">{CLOSE_COPY.outLead}</p>
        <Steps lines={[]} />
        {settled ? (
          <Link href={`/login?next=${encodeURIComponent(CLOSE_PATH)}`} className="mt-6 flex min-h-12 w-full items-center justify-center rounded-xl bg-gray-900 px-4 text-[15px] font-semibold text-white hover:bg-gray-800">
            {CLOSE_COPY.outLogin}
          </Link>
        ) : (
          <div className="mt-6 h-12 w-full animate-pulse rounded-xl bg-gray-100" aria-hidden />
        )}
        <p className="mt-4 text-[13px] leading-relaxed text-gray-500">
          Can&rsquo;t log in? Email <a className="font-medium text-gray-700 underline underline-offset-2" href={`mailto:${CLOSE_EMAIL}`}>{CLOSE_EMAIL}</a> from the address or number on the account and we&rsquo;ll delete it within 7 days.
        </p>
      </section>
    );
  }

  if (view.k === "loading") {
    return (
      <section className={CARD} aria-busy="true" data-close-view="loading">
        <div className="h-6 w-2/3 animate-pulse rounded bg-gray-100" />
        <div className="mt-4 h-24 animate-pulse rounded bg-gray-100" />
        <div className="mt-4 h-12 animate-pulse rounded-xl bg-gray-100" />
      </section>
    );
  }

  if (view.k === "cannot") {
    return (
      <section className={CARD} data-close-view="cannot">
        <p className="text-[15px] leading-relaxed text-gray-700" role="status">
          {view.why === "team" || view.why === "off" ? errorLine(view.why) : CLOSE_COPY.failed}
        </p>
        <Link href="/dashboard?tab=profile" className="mt-5 inline-flex min-h-11 items-center rounded-xl border border-gray-200 px-4 text-sm font-semibold text-gray-800 hover:bg-gray-50">
          Back to my profile
        </Link>
      </section>
    );
  }

  if (view.k === "waiting") {
    return (
      <section className={CARD} data-close-view="waiting">
        <h2 className="font-display text-xl font-bold text-gray-900">{CLOSE_COPY.doneTitle}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-gray-700">{doneLine(view.due)}</p>
        {error && (
          <p className="mt-3 text-sm font-medium text-hot-600" role="alert">
            {errorLine(error)}
          </p>
        )}
        <button type="button" onClick={keep} disabled={busy} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent-500 px-4 text-[15px] font-semibold text-white hover:bg-accent-600 disabled:opacity-60">
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {busy ? CLOSE_COPY.keeping : CLOSE_COPY.back}
        </button>
      </section>
    );
  }

  return (
    <section className={CARD} data-close-view="ask">
      <p className="text-[15px] leading-relaxed text-gray-700">{CLOSE_COPY.lead}</p>
      <Steps lines={effectLines(view.effects)} />
      <label className="mt-6 flex min-h-11 cursor-pointer items-start gap-3 rounded-xl bg-gray-50 p-3 text-[15px] leading-snug text-gray-800">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-5 w-5 flex-none rounded border-gray-300 accent-[#DC2626]" />
        <span>{CLOSE_COPY.agree}</span>
      </label>
      {error && (
        <p className="mt-3 text-sm font-medium text-hot-600" role="alert">
          {errorLine(error)}
        </p>
      )}
      <button type="button" onClick={ask} disabled={busy || !agreed} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-hot-600 px-4 text-[15px] font-semibold text-white transition-colors hover:bg-hot-700 disabled:opacity-50">
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {busy ? CLOSE_COPY.asking : CLOSE_COPY.ask}
      </button>
      <Link href="/dashboard?tab=profile" className="mt-2 flex min-h-12 w-full items-center justify-center rounded-xl border border-gray-200 px-4 text-[15px] font-semibold text-gray-700 hover:bg-gray-50">
        {CLOSE_COPY.back}
      </Link>
    </section>
  );
}
