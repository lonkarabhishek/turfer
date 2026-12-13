"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, BellRing } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { followAuction } from "./api";

/**
 * Notify me on an auction (20270106_auction_alerts.sql): for 12 hours the signed-in follower is told of each sale (at
 * most one every 2 minutes, the rest folded into the next), a pause, its return and the finish, as in-app
 * notifications, which reach the phone app and this browser where notifications are on. A team's tagged owner is told
 * of their own bids and buys without it. Hidden when the database has no function yet, and for a finished auction.
 */
export const NOTIFY_COPY = {
  on: "Notify me",
  following: "Notifying you",
  signIn: "Sign in for alerts",
  saidOn: "You'll get sales (at most one every 2 minutes), pauses and the finish in your Alerts, on the TapTurf app and wherever notifications are on, for 12 hours.",
  saidOff: "Alerts for this auction are off.",
  limit: "You're following 20 auctions already. Turn one off first.",
  failed: "Couldn't change that. Try again in a moment.",
} as const;

export function NotifyButton({ code, done }: { code: string; done: boolean }) {
  const { user, settled } = useAuth();
  const [state, setState] = useState<"unknown" | "hidden" | "on" | "off">("unknown");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!settled || !user || done) return;
    let live = true;
    void followAuction(code, null).then((r) => {
      if (!live) return;
      if ("error" in r) setState(r.error === "off" || r.error === "gone" ? "hidden" : "off");
      else setState(r.following ? "on" : "off");
    });
    return () => {
      live = false;
    };
  }, [code, done, settled, user]);

  if (done || state === "hidden") return null;
  const cls = "inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold";
  if (settled && !user)
    return (
      <Link href={`/login?next=/auction/${code}`} prefetch={false} className={`${cls} border-white/15 bg-white/5 text-white/90 hover:bg-white/10`}>
        <Bell className="h-4 w-4" aria-hidden />
        {NOTIFY_COPY.signIn}
      </Link>
    );
  const on = state === "on";
  const toggle = async () => {
    setBusy(true);
    const r = await followAuction(code, !on);
    setBusy(false);
    if ("error" in r) return setNote(r.error === "limit" ? NOTIFY_COPY.limit : NOTIFY_COPY.failed);
    setState(r.following ? "on" : "off");
    setNote(r.following ? NOTIFY_COPY.saidOn : NOTIFY_COPY.saidOff);
  };
  return (
    <>
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy || state === "unknown"}
        aria-pressed={on}
        data-notify-me=""
        className={`${cls} ${on ? "border-emerald-300/60 bg-emerald-400/15 text-emerald-100" : "border-white/15 bg-white/5 text-white/90 hover:bg-white/10"} disabled:opacity-60`}>
        {on ? <BellRing className="h-4 w-4" aria-hidden /> : <Bell className="h-4 w-4" aria-hidden />}
        {on ? NOTIFY_COPY.following : NOTIFY_COPY.on}
      </button>
      {note && (
        <p role="status" className="basis-full text-[13px] leading-snug text-white/80">
          {note}
        </p>
      )}
    </>
  );
}
