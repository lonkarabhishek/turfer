"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, ChevronRight, CircleAlert, Eye, Gavel, Loader2, MonitorPlay, Settings as SettingsIcon, Share2, Shield, Users, type LucideIcon } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { deskSecret, newSecret, saveDesk } from "@/lib/auction/store";
import type { Auction, Manage, Op } from "@/lib/auction/types";
import { atLine, atState } from "@/lib/auction/when";
import { act, claim, errorText, readManage, type Acted } from "../api";
import { AuctionDay, LiveDot, useToday } from "../ui";
import { useAuction } from "../useAuction";
import { LiveDesk } from "./LiveDesk";
import { StartConfirm } from "./StartConfirm";
import { PlayersTab } from "./PlayersTab";
import { SettingsTab } from "./SettingsTab";
import { ShareTab } from "./ShareTab";
import { TeamsTab } from "./TeamsTab";
import type { DeskCtx } from "./types";
import { EventLogo } from "@/components/logo/EventLogo";

/**
 * The organiser's desk (/auction/<code>/manage): the shell around its five
 * tabs. This browser's secret for the auction is what lets it run the
 * desk; without one it says so and, for the account the auction is kept
 * with, makes this device one that can. Every change goes through `run`:
 * the op to the server, the answer into the live view. A link inside any
 * tab whose address is "?tab=<name>" opens that tab without a page load.
 */

type Tab = "live" | "players" | "teams" | "settings" | "share";
const TABS: [Tab, string, LucideIcon][] = [
  ["live", "Live", Gavel],
  ["players", "Players", Users],
  ["teams", "Teams", Shield],
  ["settings", "Settings", SettingsIcon],
  ["share", "Share", Share2],
];
const isTab = (v: string | null): v is Tab => TABS.some(([k]) => k === v);
const MANAGE_EVERY_MS = 20_000;

type Note = { id: number; text: string; kind: "ok" | "error" };
/** So the same words said twice in a row are still a new message. */
let noteSeq = 0;

export function Desk({ initial, serverNow }: { initial: Auction; serverNow: number }) {
  const live = useAuction(initial, serverNow);
  const { auction, apply, refresh } = live;
  const code = auction.code;

  // What only this browser knows, read after the first paint: its secret for this auction and the tab in the address.
  const [secret, setSecret] = useState<string | null | undefined>(undefined);
  const [picked, setPicked] = useState<Tab | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      setSecret(deskSecret(code));
      const asked = new URLSearchParams(window.location.search).get("tab");
      if (isTab(asked)) setPicked(asked);
    }, 0);
    return () => clearTimeout(t);
  }, [code]);

  const [manage, setManage] = useState<Manage | null>(null);
  const [refused, setRefused] = useState(false);
  const [unread, setUnread] = useState(false);
  const [pending, setPending] = useState(0);
  const [note, setNote] = useState<Note | null>(null);
  // The message line clears itself: an error stays a little longer.
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.kind === "error" ? 7_000 : 4_000);
    return () => clearTimeout(t);
  }, [note]);
  const say = useCallback((text: string, kind: "ok" | "error" = "ok") => setNote({ id: ++noteSeq, text, kind }), []);

  /** What only the organiser reads, taken unless it is older than what is held. */
  const take = useCallback((m: Manage) => setManage((was) => (was && m.view.rev < was.view.rev ? was : m)), []);

  const reload = useCallback(() => {
    if (!secret) return;
    void readManage(code, secret).then((m) => {
      if (typeof m !== "string") {
        setUnread(false);
        take(m);
        apply(m.view);
      } else if (m === "forbidden") setRefused(true);
      else if (m === "gone") refresh();
      else setUnread(true);
    });
  }, [code, secret, take, apply, refresh]);

  // With a secret: read once, again whenever the tab comes back, and every 20 s while registrations can still arrive.
  // (An auction taken down reads with no settings at all.)
  const gone = auction.status === "removed";
  const registering = !gone && auction.status !== "done" && auction.settings.registration;
  useEffect(() => {
    if (!secret || refused || gone) return;
    reload();
    const onVisible = () => {
      if (document.visibilityState === "visible") reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    const timer = registering
      ? setInterval(() => {
          if (document.visibilityState !== "hidden") reload();
        }, MANAGE_EVERY_MS)
      : null;
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (timer) clearInterval(timer);
    };
  }, [secret, refused, gone, registering, reload]);

  const run = useCallback(
    async (op: Op, opts?: { quiet?: boolean }): Promise<Acted> => {
      if (!secret) return { ok: false, error: "forbidden", view: null };
      setPending((n) => n + 1);
      const r = await act(code, secret, op);
      apply(r.view);
      if (r.ok) {
        if (r.manage) take(r.manage);
        else if (r.view?.status !== "removed") reload();
        // Taken down: there is no view to hand back, so the page reads that it is gone.
        if (!r.view) refresh();
      } else if (r.error === "forbidden") setRefused(true);
      else {
        if (r.error === "gone") refresh();
        if (!opts?.quiet) say(errorText(r.error, r.field), "error");
      }
      setPending((n) => n - 1);
      return r;
    },
    [code, secret, apply, take, reload, refresh, say],
  );

  const busy = pending > 0;
  const desk = useMemo<DeskCtx | null>(() => (secret ? { live, manage, secret, busy, run, say, reload } : null), [live, manage, secret, busy, run, say, reload]);

  const shown: Tab = picked ?? (auction.status === "setup" ? "players" : "live");
  const top = useRef<HTMLDivElement>(null);
  const go = useCallback((tab: Tab) => {
    setPicked(tab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(window.history.state, "", url);
    // The tab row is where the new tab starts: bring it up if the page was scrolled past it.
    const el = top.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
    document.getElementById(`desk-tab-${tab}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, []);
  /** A link to "?tab=<name>" anywhere in a tab opens that tab here. */
  const onTabLink = (e: MouseEvent<HTMLElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as HTMLElement).closest?.("a[href^='?tab=']");
    const asked = a ? new URLSearchParams(a.getAttribute("href") ?? "").get("tab") : null;
    if (!a || !isTab(asked)) return;
    e.preventDefault();
    // The site's route-progress pill is for page changes: this is the same page.
    a.setAttribute("data-same-page", "");
    go(asked);
  };

  /** Left and right move along the tab row, as a tab row should. */
  const onTabKey = (e: KeyboardEvent<HTMLElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.findIndex(([k]) => k === shown) + step + TABS.length) % TABS.length][0];
    go(next);
    document.getElementById(`desk-tab-${next}`)?.focus();
  };

  const waiting = manage?.pending.filter((w) => w.status === "pending").length ?? 0;
  // The auction day, before the start: the desk still shows one that has gone by, and the setup card says so, so it gets put right.
  const today = useToday(serverNow, live.serverNow);
  const at = auction.settings.at;
  const dayPassed = auction.status === "setup" && at !== null && today !== null && atState(at, today) === "past";
  const [pill, pillTone] = auction.status === "setup" ? ["Setup", "bg-amber-100 text-amber-900"] : auction.status === "done" ? ["Finished", "bg-primary-900 text-white"] : auction.paused ? ["Paused", "bg-orange-100 text-orange-900"] : ["Live", "bg-accent-600 text-white"];

  if (gone) {
    return (
      <Page>
        <Card>
          <h1 className="text-[22px] font-bold leading-tight text-primary-900">This auction has been taken down</h1>
          <p className="mt-2 text-[15px] text-primary-600">Its links no longer show it to anyone.</p>
          <Link href="/auction" className="mt-5 inline-flex min-h-[48px] items-center justify-center rounded-full bg-primary-600 px-6 text-[15px] font-semibold text-white hover:bg-primary-700">
            Your auctions
          </Link>
        </Card>
      </Page>
    );
  }

  const quickLink = "inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-primary-200 bg-white px-3.5 text-[14px] font-semibold text-primary-900 hover:border-primary-400";
  return (
    <Page>
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-end gap-x-6 gap-y-3 px-3 pt-4 sm:px-6 sm:pt-6">
        <div className="min-w-0 flex-1 basis-72">
          <p className="text-[12px] font-bold uppercase tracking-wide text-accent-700">Organiser&apos;s desk</p>
          <div className="mt-0.5 flex items-center gap-3">
            <EventLogo kind="auction" code={auction.code} v={auction.logo} name={auction.name} size={48} className="ring-1 ring-primary-200" />
            <h1 className="min-w-0 break-words text-[24px] font-extrabold leading-tight tracking-tight text-primary-900 sm:text-[30px]">{auction.name}</h1>
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`inline-flex min-h-[26px] items-center rounded-full px-2.5 text-[12px] font-bold ${pillTone}`}>{pill}</span>
            {/* The dot is about this page's connection, not the auction: say so, or "Setup" beside "Live" reads wrong. */}
            <span className="inline-flex min-h-[26px] items-center gap-1.5 rounded-full bg-primary-900 px-2.5">
              <span className="text-[11px] font-semibold text-white/70">Updates</span>
              <LiveDot joined={live.joined} stale={live.stale} live={live.auction.status === "live"} />
            </span>
          </p>
          <AuctionDay auction={auction} start={serverNow} clock={live.serverNow} keepPast className="mt-2 text-[14px] font-semibold text-primary-900" />
        </div>
        <nav aria-label="Other screens" className="flex flex-wrap gap-2">
          <a href={`/auction/${code}`} target="_blank" rel="noopener" className={quickLink}>
            <Eye className="h-4 w-4" aria-hidden /> Watch page <ArrowUpRight className="h-3.5 w-3.5 text-primary-400" aria-hidden />
          </a>
          <a href={`/auction/${code}/screen`} target="_blank" rel="noopener" className={quickLink}>
            <MonitorPlay className="h-4 w-4" aria-hidden /> Big screen <ArrowUpRight className="h-3.5 w-3.5 text-primary-400" aria-hidden />
          </a>
        </nav>
      </header>

      {secret === undefined ? (
        <div className="mx-auto mt-5 w-full max-w-6xl px-3 sm:px-6" aria-busy="true">
          <div className="h-12 rounded-2xl bg-primary-100" />
          <div className="mt-4 h-72 rounded-3xl border border-primary-200 bg-white" />
        </div>
      ) : !desk || refused ? (
        <NoAccess
          code={code}
          name={auction.name}
          stale={refused}
          onClaimed={(s) => {
            setManage(null);
            setRefused(false);
            setSecret(s);
          }}
        />
      ) : (
        <>
          {auction.status === "setup" && <SetupCard desk={desk} waiting={waiting} go={go} day={today === null ? null : atLine(at, auction.status, today, true)} dayPassed={dayPassed} />}
          {unread && !manage && (
            <p role="status" className="mx-auto mt-4 flex w-full max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-3 text-[14px] text-primary-600 sm:px-6">
              <CircleAlert className="h-4 w-4 shrink-0 text-amber-600" aria-hidden />
              Couldn&apos;t load the owners&apos; links and registrations.
              <button type="button" onClick={reload} className="min-h-[44px] font-semibold text-primary-900 underline underline-offset-4">
                Try again
              </button>
            </p>
          )}

          <div ref={top} className="mt-4 scroll-mt-14 md:scroll-mt-16" />
          <div className="sticky top-14 z-20 border-y border-primary-200 bg-white/90 backdrop-blur md:top-16">
            <div role="tablist" aria-label="Desk" onKeyDown={onTabKey} className="mx-auto flex w-full max-w-6xl gap-1 overflow-x-auto px-1.5 [scrollbar-width:none] sm:px-4 [&::-webkit-scrollbar]:hidden">
              {TABS.map(([k, label, Icon]) => {
                const on = shown === k;
                return (
                  <button key={k} type="button" role="tab" id={`desk-tab-${k}`} aria-selected={on} aria-controls="desk-panel" tabIndex={on ? 0 : -1} onClick={() => go(k)} className={`relative inline-flex min-h-[48px] shrink-0 items-center gap-1.5 px-2.5 text-[14px] font-semibold min-[400px]:px-3 sm:px-4 sm:text-[15px] ${on ? "text-primary-900" : "text-primary-500 hover:text-primary-900"}`}>
                    <Icon className="hidden h-4 w-4 sm:block" aria-hidden />
                    {label}
                    {k === "players" && waiting > 0 && (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-600 px-1.5 text-[11px] font-bold tabular-nums text-white">
                        {waiting}
                        <span className="sr-only"> waiting</span>
                      </span>
                    )}
                    {on && <span aria-hidden className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-primary-900" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div id="desk-panel" role="tabpanel" aria-labelledby={`desk-tab-${shown}`} onClick={onTabLink}>
            {shown === "live" ? (
              // The dark stage draws itself: edge to edge on a phone, the content's own width on a wide screen.
              <div className="mx-auto w-full max-w-6xl sm:px-6 sm:pt-5">
                <div className="sm:overflow-clip sm:rounded-3xl">
                  <LiveDesk desk={desk} />
                </div>
              </div>
            ) : (
              <div className="mx-auto w-full max-w-6xl px-3 pt-5 sm:px-6">
                {shown === "players" && <PlayersTab desk={desk} />}
                {shown === "teams" && <TeamsTab desk={desk} />}
                {shown === "settings" && <SettingsTab desk={desk} />}
                {shown === "share" && <ShareTab desk={desk} />}
              </div>
            )}
          </div>
        </>
      )}

      {/* The desk's one message line: over everything (a sheet too), gone by itself. */}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[4.25rem] z-[80] flex justify-center px-3 md:top-[7.75rem]">
        {note && (
          <p key={note.id} className={`auction-rise flex max-w-md items-start gap-2 rounded-2xl px-4 py-3 text-[14px] font-semibold leading-snug shadow-elevated ${note.kind === "error" ? "bg-red-600 text-white" : "bg-primary-900 text-white"}`}>
            {note.kind === "error" ? <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
            {note.text}
          </p>
        )}
      </div>
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  return <div className="min-h-[100dvh] bg-primary-50 pb-28 md:pb-12">{children}</div>;
}

function Card({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-xl px-3 pt-6 sm:px-6">
      <div className="rounded-3xl border border-primary-200 bg-white p-5 shadow-soft sm:p-7">{children}</div>
    </div>
  );
}

/** No secret on this device (or one that stopped working): say why, and let the auction's own account run it here. */
function NoAccess({ code, name, stale, onClaimed }: { code: string; name: string; stale: boolean; onClaimed: (secret: string) => void }) {
  const { user, settled } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signIn = () => router.push(`/login?next=${encodeURIComponent(`/auction/${code}/manage`)}`);

  const take = async () => {
    setBusy(true);
    setError(null);
    const secret = newSecret();
    const r = await claim(code, secret);
    if (r === "ok") {
      saveDesk(code, secret, name);
      return onClaimed(secret);
    }
    setBusy(false);
    if (r === "login") return signIn();
    setError(r === "other" ? "This auction is kept with another account. Sign in with the account that set it up to run it here." : errorText(r));
  };

  return (
    <Card>
      <h2 className="text-[22px] font-bold leading-tight text-primary-900">{stale ? "This device can no longer run this auction" : "This auction is run from another device"}</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-primary-600">{stale ? "What let this device run the auction has stopped working. An auction is run from the phone or computer that set it up, or from the account it is kept with." : "An auction is run from the phone or computer that set it up, or from the account it is kept with."}</p>
      {user ? (
        <>
          <p className="mt-2 text-[15px] leading-relaxed text-primary-600">You&apos;re signed in. If this auction is kept with your account, you can run it from here too.</p>
          <button type="button" onClick={() => void take()} disabled={busy} className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary-600 px-6 text-[15px] font-semibold text-white hover:bg-primary-700 disabled:opacity-60">
            {busy && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}
            Run this auction on this device
          </button>
        </>
      ) : settled ? (
        <>
          <p className="mt-2 text-[15px] leading-relaxed text-primary-600">If you set it up, sign in with that account to run it from here.</p>
          <button type="button" onClick={signIn} className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-primary-600 px-6 text-[15px] font-semibold text-white hover:bg-primary-700">
            Sign in
          </button>
        </>
      ) : (
        <div className="mt-5 h-12 rounded-full bg-primary-100" aria-busy="true" />
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-[14px] font-medium text-red-700">
          {error}
        </p>
      )}
      <Link href={`/auction/${code}`} className="mt-2 inline-flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-full border border-primary-200 px-6 text-[15px] font-semibold text-primary-900 hover:border-primary-400">
        <Eye className="h-4 w-4" aria-hidden /> Watch the auction
      </Link>
    </Card>
  );
}

/** Before the start: what is ready, what is not, and the button that opens the room. */
function SetupCard({ desk, waiting, go, day, dayPassed }: { desk: DeskCtx; waiting: number; go: (tab: Tab) => void; /** "Auction day: Sun 13 Dec, 6:30 pm", or null when none is given. */ day: string | null; dayPassed: boolean }) {
  const { auction } = desk.live;
  const teams = auction.teams.length;
  const players = auction.players.filter((p) => p.status === "upcoming").length;
  const reason = teams < 2 ? "Add at least 2 teams to start." : players < 1 ? "Add at least 1 player to start." : null;

  // Start asks first (lib/auction/startConfirm.ts): only the sheet's own button starts the auction.
  const [asking, setAsking] = useState(false);
  const start = async () => {
    const r = await desk.run({ op: "start" });
    setAsking(false);
    if (r.ok) {
      desk.say("The auction is live. Put the first player on the block.");
      go("live");
    }
  };

  const rows: { key: string; state: "ok" | "todo" | "tip"; title: string; hint: string; tab: Tab }[] = [
    { key: "teams", state: teams >= 2 ? "ok" : "todo", title: `${teams} ${teams === 1 ? "team" : "teams"}`, hint: teams >= 2 ? "Names, purses, colours and logos are on Teams." : "An auction needs 2 or more.", tab: "teams" },
    { key: "players", state: players >= 1 ? "ok" : "todo", title: players === 0 ? "No players on the list yet" : `${players} ${players === 1 ? "player" : "players"} on the list`, hint: players >= 1 ? "Add more by hand or from a sheet, or let players register." : "It needs 1 or more to start.", tab: "players" },
    ...(waiting > 0 ? [{ key: "waiting", state: "todo" as const, title: `${waiting} ${waiting === 1 ? "registration" : "registrations"} waiting`, hint: "They join the list only after your yes.", tab: "players" as const }] : []),
    // The auction day is optional: a tip until one is given, and a thing to put right once it has gone by. One still to come is in the header, and needs no row.
    ...(day === null
      ? [{ key: "day", state: "tip" as const, title: "Say when the auction is", hint: "Optional. Players and team owners see the day on the auction's pages.", tab: "settings" as const }]
      : dayPassed
        ? [{ key: "day", state: "todo" as const, title: day, hint: "That day has passed. Change it or clear it on Settings.", tab: "settings" as const }]
        : []),
    { key: "links", state: "tip", title: "Send each owner their link", hint: "Every team has its own, on Teams.", tab: "teams" },
    { key: "screen", state: "tip", title: "Put up the big screen", hint: "Open it on the laptop at the projector or TV.", tab: "share" },
  ];

  return (
    <section aria-labelledby="desk-setup-h" className="mx-auto mt-5 w-full max-w-6xl px-3 sm:px-6">
      <div className="grid overflow-hidden rounded-3xl border border-primary-200 bg-white shadow-soft lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="p-4 sm:p-6">
          <h2 id="desk-setup-h" className="text-[18px] font-bold leading-tight text-primary-900">
            Before you start
          </h2>
          <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {rows.map((r) => (
              <li key={r.key}>
                <button type="button" onClick={() => go(r.tab)} className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl border border-primary-100 bg-primary-50/60 px-3 py-2 text-left hover:border-primary-300 sm:min-h-[56px]">
                  <span aria-hidden className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${r.state === "ok" ? "bg-accent-600 text-white" : r.state === "todo" ? "bg-amber-400 text-amber-950" : "border-2 border-primary-300 text-transparent"}`}>
                    {r.state === "ok" ? <Check className="h-4 w-4" /> : r.state === "todo" ? <span className="text-[14px] font-extrabold leading-none">!</span> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-tight text-primary-900">{r.title}</span>
                    <span className={`mt-0.5 text-[13px] leading-snug text-primary-500 ${r.state === "todo" ? "block" : "hidden sm:block"}`}>{r.hint}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-primary-400" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col justify-center bg-[#0b0f1a] p-5 text-white sm:p-6">
          <p className="text-[13px] leading-snug text-white/70">Starting opens the room on every screen. It doesn&apos;t put anyone on the block yet: you bring up the first player from the Live tab.</p>
          <button type="button" onClick={() => setAsking(true)} disabled={reason !== null || desk.busy} aria-haspopup="dialog" aria-describedby={reason ? "desk-start-why" : undefined} className="auction-gold-fill mt-4 inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-full px-6 text-[17px] font-extrabold disabled:opacity-40">
            {desk.busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden /> : <Gavel className="h-5 w-5" aria-hidden />}
            Start the auction
          </button>
          {reason && (
            <p id="desk-start-why" className="mt-2 text-center text-[13px] font-semibold text-amber-300">
              {reason}
            </p>
          )}
          {asking && <StartConfirm teams={teams} players={players} busy={desk.busy} onStart={() => void start()} onClose={() => setAsking(false)} />}
        </div>
      </div>
    </section>
  );
}
