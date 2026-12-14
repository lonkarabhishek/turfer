"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowUpRight, Check, ChevronRight, ClipboardList, Copy, Eye, MonitorPlay, QrCode as QrIcon, Share2, Shield, TriangleAlert } from "lucide-react";
import { REGISTRATION_SHARE_WARNING } from "@/lib/auction/share";
import { QrCode } from "../Lists";
import { ListedChoice } from "./ListedChoice";
import type { DeskCtx } from "./types";

/**
 * The desk's Share tab: the three links an organiser hands out (the watch
 * page, the big screen, player registration), each with Copy, Share and a
 * QR code on a tap. Owners' own bidding links are on Teams. The small
 * link parts here (LinkActions, useOrigin, copyText) are what the Teams
 * tab uses for an owner's link too.
 */

const never = () => () => {};
/** This site's own address ("" on the server and for the first paint). */
export function useOrigin(): string {
  return useSyncExternalStore(
    never,
    () => window.location.origin,
    () => "",
  );
}
/** Whether this browser has its own share sheet. */
export function useCanShare(): boolean {
  return useSyncExternalStore(
    never,
    () => typeof navigator.share === "function",
    () => false,
  );
}

/** Text onto the clipboard; false when the browser would not. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* an older browser, or no permission: the old way */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export const QUIET_BUTTON = "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-primary-200 bg-white px-3 text-[14px] font-semibold text-primary-900 hover:border-primary-400 disabled:opacity-50";

/**
 * Copy, Share (where the browser can) and a QR code shown on a tap, for one link.
 * `what` names it for a screen reader ("watch page link"); `shareText` goes with the link into the share sheet.
 */
export function LinkActions({ url, what, shareText, qrNote, say, children }: { url: string; what: string; shareText: string; qrNote?: string; say: DeskCtx["say"]; children?: ReactNode }) {
  const canShare = useCanShare();
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const copy = async () => {
    if (!url) return;
    if (await copyText(url)) {
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2200);
    } else say("Couldn't copy the link. Show the QR code instead.", "error");
  };
  const share = async () => {
    if (!url) return;
    try {
      await navigator.share({ text: shareText, url });
    } catch {
      /* closed the share sheet */
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={copy} disabled={!url} aria-label={`Copy the ${what}`} className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-primary-600 px-3.5 text-[14px] font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
          {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
        </button>
        {canShare && (
          <button type="button" onClick={share} disabled={!url} aria-label={`Share the ${what}`} className={QUIET_BUTTON}>
            <Share2 className="h-4 w-4" aria-hidden /> Share
          </button>
        )}
        <button type="button" onClick={() => setQr((v) => !v)} disabled={!url} aria-expanded={qr} aria-label={`${qr ? "Hide" : "Show"} the QR code for the ${what}`} className={`${QUIET_BUTTON} ${qr ? "border-primary-900 bg-primary-50" : ""}`}>
          <QrIcon className="h-4 w-4" aria-hidden /> {qr ? "Hide QR" : "QR code"}
        </button>
        {children}
      </div>
      {qr && url && (
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-primary-200 bg-primary-50 p-3">
          <QrCode url={url} size={132} className="shrink-0 border border-primary-200" />
          <p className="min-w-0 text-[13px] leading-snug text-primary-600">{qrNote ?? "Point a phone's camera at this to open the link."}</p>
        </div>
      )}
    </div>
  );
}

function LinkCard({ icon, title, blurb, url, what, shareText, qrNote, say, extra }: { icon: ReactNode; title: string; blurb: ReactNode; url: string; what: string; shareText: string; qrNote?: string; say: DeskCtx["say"]; extra?: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-primary-200 bg-white p-4 shadow-soft sm:p-5">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary-100 text-primary-900">{icon}</span>
        <div className="min-w-0">
          <h3 className="text-[17px] font-bold leading-tight text-primary-900">{title}</h3>
          <p className="mt-1 text-[14px] leading-snug text-primary-600">{blurb}</p>
        </div>
      </div>
      {extra}
      <div className="mt-auto min-w-0 pt-3">
        <div className="flex items-center rounded-xl bg-primary-50 pl-3">
          <p className="min-w-0 flex-1 truncate text-[13px] text-primary-600" title={url}>
            {url ? url.replace(/^https?:\/\//, "") : " "}
          </p>
          <a href={url || undefined} target="_blank" rel="noopener" aria-label={`Open the ${what} in a new tab`} className="inline-flex min-h-[44px] shrink-0 items-center gap-1 px-3 text-[13px] font-semibold text-primary-900 underline-offset-4 hover:underline">
            Open <ArrowUpRight className="h-4 w-4" aria-hidden />
          </a>
        </div>
        <div className="mt-3">
          <LinkActions url={url} what={what} shareText={shareText} qrNote={qrNote} say={say} />
        </div>
      </div>
    </section>
  );
}

export function ShareTab({ desk }: { desk: DeskCtx }) {
  const { auction } = desk.live;
  const origin = useOrigin();
  const base = origin ? `${origin}/auction/${auction.code}` : "";
  const open = auction.settings.registration && auction.status !== "done";
  const waiting = desk.manage?.pending.filter((w) => w.status === "pending").length ?? 0;

  return (
    <div>
      <h2 className="text-[20px] font-bold leading-tight text-primary-900">Links to share</h2>
      <p className="mt-1 text-[14px] text-primary-600">Copy a link, send it from your phone, or show its QR code for people to scan.</p>

      <ListedChoice desk={desk} />

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3 lg:items-start">
        <LinkCard
          icon={<Eye className="h-5 w-5" aria-hidden />}
          title="Watch page"
          blurb="For everyone following along: the player on the block, every bid, every squad. No account needed."
          url={base}
          what="watch page link"
          shareText={`Follow the ${auction.name} auction live`}
          say={desk.say}
        />
        <LinkCard
          icon={<MonitorPlay className="h-5 w-5" aria-hidden />}
          title="Big screen"
          blurb="Open it on the laptop plugged into the projector or TV, then press Full screen."
          url={base && `${base}/screen`}
          what="big screen link"
          shareText={`The big screen for the ${auction.name} auction`}
          qrNote="Scan this with the laptop's camera app, or just copy the link over to it."
          say={desk.say}
        />
        <LinkCard
          icon={<ClipboardList className="h-5 w-5" aria-hidden />}
          title="Player registration"
          blurb="Players sign in and put their own names in. They show only after you approve them on Players."
          url={base && `${base}/register`}
          what="player registration link"
          shareText={`Put your name in for the ${auction.name} auction`}
          say={desk.say}
          extra={
            <>
            <p data-share-warning className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] font-semibold leading-snug text-amber-900">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>{REGISTRATION_SHARE_WARNING}</span>
            </p>
            <div className={`mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 text-[13px] ${open ? "bg-accent-50 text-accent-700" : "bg-amber-50 text-amber-900"}`}>
              <span className="font-semibold">{open ? "Open now: players can put their names in." : auction.status === "done" ? "Closed: the auction is finished." : "Closed now: the link takes no new names."}</span>
              {auction.status !== "done" && (
                <a data-same-page href="?tab=settings" className="inline-flex min-h-[32px] items-center font-semibold underline underline-offset-4">
                  {open ? "Close it in Settings" : "Open it in Settings"}
                </a>
              )}
              {waiting > 0 && (
                <a data-same-page href="?tab=players" className="inline-flex min-h-[32px] items-center font-semibold underline underline-offset-4">
                  {waiting} waiting for your yes
                </a>
              )}
            </div>
            </>
          }
        />
      </div>

      <a data-same-page href="?tab=teams" className="mt-3 flex min-h-[64px] items-center gap-3 rounded-2xl border border-primary-200 bg-white p-4 shadow-soft hover:border-primary-400">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary-100 text-primary-900">
          <Shield className="h-5 w-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold text-primary-900">Team owners&apos; links</span>
          <span className="block text-[13px] leading-snug text-primary-600">Each owner has their own link to follow and bid for their team. They are on Teams.</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-primary-400" aria-hidden />
      </a>
    </div>
  );
}
