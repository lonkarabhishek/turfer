"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, ClipboardList, Eye, Gavel, MonitorPlay, ShieldCheck, Smartphone, Trophy, type LucideIcon } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { AUCTION_FAQ, AUCTION_LEAGUE } from "@/lib/auction/home";
import { money, totals } from "@/lib/auction/rules";
import { loadStore } from "@/lib/auction/store";
import type { AuctionStatus, Team } from "@/lib/auction/types";
import { myAuctions, readAuction } from "./api";
import { AuctionNight } from "./AuctionNight";
import { Arena, BigAmount, ClockRing, LiveDot, RoleBadge, TeamMark } from "./ui";

/**
 * The player auction's front door (/auction): what it is, what auction
 * night looks like, and where to start one. Everything is in the first
 * render, so it reads with JavaScript off; only "Your auctions" (what this
 * browser runs, and the signed-in account's) is read after the page is up.
 * The preview in the hero is a drawing with made-up names, not an auction.
 */

const WRAP = "mx-auto w-full max-w-6xl px-4 sm:px-6";
const GOLD_BUTTON = "auction-gold-fill press-tight inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full px-7 text-[16px] font-bold shadow-[0_10px_30px_-10px_rgba(245,196,81,0.7)]";

const FEATURES: { Icon: LucideIcon; title: string; line: string }[] = [
  { Icon: Gavel, title: "The auctioneer's desk", line: "Bring players up, record bids, call sold or unsold, and undo a slip." },
  { Icon: Smartphone, title: "Owners bid from their phones", line: "Each owner bids on their own secret link. No account, no app." },
  { Icon: MonitorPlay, title: "A big screen for the hall", line: "The player, the highest bid, the clock and every SOLD moment, made for a projector." },
  { Icon: ShieldCheck, title: "Purses and squads, checked", line: "Every bid is checked against the team's purse and squad limits." },
  { Icon: ClipboardList, title: "Players, your way", line: "Add them from a sheet, by hand, or let players put their own names in on a registration link." },
  { Icon: Trophy, title: "Squads, reports and posters", line: "Final squads for every team, reports to download and posters to share." },
];

const STEPS: { title: string; line: string }[] = [
  { title: "Set it up", line: "Name your teams, give each a purse, pick squad sizes and a base price. Then add your players. It takes a few minutes." },
  { title: "Share the links", line: "One link for the hall's big screen, one for each team owner, one for anyone who wants to watch, and one for players to register." },
  { title: "Run it live", line: "Bring a player up, take the bids, and bring the hammer down. Purses, squads and the results keep themselves up to date." },
];

// The questions, and the words about local leagues, are lib/auction/home.ts: the page's structured data is built from the same list.
const FAQ = AUCTION_FAQ;

/* ------------------------------------------------------------------ */
/* The preview: a drawing of the big screen, with made-up names        */
/* ------------------------------------------------------------------ */

type DemoTeam = Pick<Team, "id" | "name" | "short" | "color" | "logo"> & { nick: string; left: number; squad: number };
const DEMO_TEAMS: DemoTeam[] = [
  { id: 1, name: "Royal Strikers", nick: "Strikers", short: "RS", color: "#e11d48", logo: 0, left: 58_000, squad: 6 },
  { id: 2, name: "Deccan Kings", nick: "Kings", short: "DK", color: "#f59e0b", logo: 0, left: 71_500, squad: 5 },
  { id: 3, name: "Coastal Titans", nick: "Titans", short: "CT", color: "#0ea5e9", logo: 0, left: 64_000, squad: 6 },
  { id: 4, name: "Green Park XI", nick: "Green Park", short: "GP", color: "#16a34a", logo: 0, left: 80_500, squad: 4 },
];

function ScreenPreview() {
  const lead = DEMO_TEAMS[0];
  const other = DEMO_TEAMS[1];
  const dim = { color: "var(--au-dim)" };
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-[36rem] select-none pb-10 sm:pb-12 lg:max-w-none">
      <div className="pointer-events-none absolute -inset-x-6 -top-6 bottom-0 rounded-[3rem] blur-3xl" style={{ background: "radial-gradient(55% 55% at 50% 45%, rgba(245,196,81,0.22), transparent 72%)" }} />

      {/* The hall's screen */}
      <div className="relative overflow-hidden rounded-[1.5rem] border border-white/15 bg-[#070a14] p-3 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.9)] sm:p-4">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="auction-label !text-[9px]">
              <span className="auction-gold">TapTurf</span> player auction
            </p>
            <p className="truncate text-[15px] font-extrabold leading-tight tracking-tight sm:text-lg">Riverside Premier League</p>
          </div>
          <LiveDot joined stale={false} />
        </div>

        <div className="auction-panel mt-3 p-3 sm:p-5">
          <div className="flex items-center gap-3 sm:gap-5">
            <div className="relative h-[4.75rem] w-[4.75rem] shrink-0 sm:h-28 sm:w-28">
              <div className="absolute -inset-1 rounded-[1.5rem] opacity-70 blur-md" style={{ background: lead.color }} />
              <span className="relative flex h-full w-full items-center justify-center rounded-3xl text-[26px] font-extrabold ring-1 ring-white/20 sm:text-4xl" style={{ background: "linear-gradient(145deg, #334155, #0f172a)", color: "#e2e8f0" }}>
                AD
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="auction-label !text-[10px]">On the block · Lot 14</p>
              <p className="mt-0.5 text-[22px] font-extrabold leading-[1.05] tracking-tight sm:text-[32px]">Arjun Deshpande</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] sm:text-[13px]" style={dim}>
                <RoleBadge role="all" long />
                <span>18 matches · 412 runs · 21 wickets</span>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-end justify-between gap-3 sm:mt-5">
            <div className="min-w-0">
              <p className="auction-label !text-[10px]">Highest bid</p>
              <p className="text-[46px] sm:text-[68px]">
                <BigAmount value={42_000} unit="points" />
              </p>
            </div>
            <ClockRing left={9_000} total={15_000} paused={false} size={68} />
          </div>

          <div className="mt-2 flex items-center gap-3 rounded-2xl px-3 py-2" style={{ background: `${lead.color}26`, border: `1px solid ${lead.color}88` }}>
            <TeamMark code="" team={lead} size={34} />
            <div className="min-w-0">
              <p className="auction-label !text-[10px]">Leading</p>
              <p className="truncate text-[16px] font-extrabold leading-tight sm:text-lg">{lead.name}</p>
            </div>
            <span className="ml-auto shrink-0 text-[12px]" style={dim}>
              7 bids
            </span>
          </div>
        </div>

        {/* The owner's phone below sits over its own team's card; a narrow screen has room for two more. */}
        <ul className="mt-2 grid grid-cols-[9.25rem_minmax(0,1fr)_minmax(0,1fr)] gap-1.5 sm:grid-cols-4 sm:gap-2">
          {[other, lead, ...DEMO_TEAMS.slice(2)].map((t) => (
            <li key={t.id} className={`auction-panel relative min-w-0 overflow-hidden !rounded-xl px-2 pb-1.5 pt-2 ${t.id === other.id ? "max-sm:invisible" : t.id === 4 ? "max-sm:hidden" : ""}`} style={t.id === lead.id ? { borderColor: t.color, background: `${t.color}2e` } : undefined}>
              <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: t.color }} />
              <p className="flex items-center gap-1.5 text-[11px] font-bold sm:text-[12px]">
                <TeamMark code="" team={t} size={18} className="!text-[8px]" />
                <span className="truncate sm:hidden">{t.short}</span>
                <span className="hidden truncate sm:inline">{t.nick}</span>
              </p>
              <p className="auction-num mt-0.5 truncate text-[12px] font-extrabold leading-tight sm:text-[15px]">{money(t.left, "points")}</p>
              <p className="text-[10px]" style={dim}>
                {t.squad}/12 players
              </p>
            </li>
          ))}
        </ul>
      </div>

      {/* A hammer that just fell */}
      <div className="absolute -right-1 -top-9 flex rotate-[4deg] items-center gap-2.5 rounded-2xl border border-[#f5c451]/60 bg-[#0b0f1a]/95 py-2 pl-2.5 pr-3.5 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.9)] sm:-right-5 sm:-top-10">
        <span className="rounded-lg border-2 border-[#f5c451] px-1.5 py-0.5 text-[13px] font-black uppercase leading-none tracking-tight text-[#ffe08a] sm:text-[15px]">Sold</span>
        <span className="min-w-0 text-[11px] leading-tight sm:text-[12px]">
          <span className="block font-bold text-white">Imran Shaikh</span>
          <span className="block" style={{ color: other.color }}>
            {other.name} · {money(28_500, "points")}
          </span>
        </span>
      </div>

      {/* An owner's phone */}
      <div className="absolute bottom-0 left-2 w-[9.25rem] -rotate-[5deg] rounded-[1.5rem] border-[3px] border-white/25 bg-[#05070f] p-2.5 shadow-[0_24px_50px_-14px_rgba(0,0,0,0.95)] sm:-left-6 sm:w-[10.5rem] sm:p-3">
        <p className="flex items-center gap-1.5 text-[11px] font-bold text-white">
          <TeamMark code="" team={other} size={18} className="!text-[8px]" />
          <span className="truncate">{other.name}</span>
        </p>
        <p className="mt-2 text-[9px] font-bold uppercase tracking-widest" style={dim}>
          Purse left
        </p>
        <p className="auction-num text-[15px] font-extrabold leading-tight text-white">{money(other.left, "points")}</p>
        <p className="auction-gold-fill mt-2 rounded-full py-2 text-center text-[12px] font-extrabold leading-none">Bid {money(43_000, "points")}</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Your auctions: this browser's and the signed-in account's           */
/* ------------------------------------------------------------------ */

type Row = { code: string; name: string; at: number; status: Exclude<AuctionStatus, "removed"> | null; teams: number | null; players: number | null; sold: number | null; waiting: number };
const ROWS_MAX = 12;
/** Auctions this browser runs that the account's list does not cover: read one by one for their status, the newest few. */
const LOOKUPS_MAX = 6;

const STATUS: Record<Exclude<AuctionStatus, "removed">, { label: string; cls: string }> = {
  setup: { label: "Setting up", cls: "bg-amber-100 text-amber-900" },
  live: { label: "Live", cls: "bg-accent-100 text-accent-800" },
  done: { label: "Finished", cls: "bg-primary-100 text-primary-700" },
};

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function YourAuctions() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    let on = true;
    const t = setTimeout(async () => {
      const byCode = new Map<string, Row>();
      for (const [code, e] of Object.entries(loadStore().desk)) byCode.set(code, { code, name: e.name || "Your auction", at: e.at, status: null, teams: null, players: null, sold: null, waiting: 0 });
      const mine = userId ? ((await myAuctions()) ?? []) : [];
      for (const m of mine) byCode.set(m.code, { code: m.code, name: m.name, at: Math.max(m.updated, byCode.get(m.code)?.at ?? 0), status: m.status === "removed" ? null : m.status, teams: m.teams, players: m.players, sold: m.sold, waiting: m.waiting });
      const list = [...byCode.values()].sort((a, b) => b.at - a.at).slice(0, ROWS_MAX);
      if (!on) return;
      setRows(list);
      const unknown = list.filter((r) => r.status === null).slice(0, LOOKUPS_MAX);
      if (unknown.length === 0) return;
      const read = await Promise.all(unknown.map((r) => readAuction(r.code)));
      if (!on) return;
      const found = new Map(unknown.map((r, i) => [r.code, read[i]]));
      setRows(
        list.flatMap((r) => {
          const a = found.get(r.code);
          if (a === undefined || a === null) return [r];
          // Taken down since: nothing to open.
          if (a === "gone" || a.status === "removed") return [];
          return [{ ...r, name: a.name, status: a.status, teams: a.teams.length, players: a.players.length, sold: totals(a).sold + totals(a).pre }];
        }),
      );
    }, 0);
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [userId]);

  if (!rows || rows.length === 0) return null;
  return (
    <section aria-labelledby="au-yours" className="border-b border-primary-200 bg-white">
      <div className={`${WRAP} py-8 sm:py-10`}>
        <h2 id="au-yours" className="font-display text-[22px] leading-tight tracking-tight text-primary-900 sm:text-2xl">
          Your auctions
        </h2>
        <ul className="mt-4 grid gap-2.5 lg:grid-cols-2">
          {rows.map((r) => {
            const st = r.status ? STATUS[r.status] : null;
            const counts = [r.teams !== null ? count(r.teams, "team", "teams") : null, r.players !== null ? count(r.players, "player", "players") : null, r.sold !== null && r.status !== "setup" ? `${r.sold} sold` : null].filter(Boolean).join(" · ");
            return (
              <li key={r.code} className="flex items-stretch gap-2 rounded-2xl border border-primary-200 bg-white p-2 pl-4 shadow-soft">
                <Link href={`/auction/${r.code}/manage`} prefetch={false} className="group flex min-h-[56px] min-w-0 flex-1 items-center gap-3 py-1">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="min-w-0 break-words text-[16px] font-semibold leading-tight text-primary-900 group-hover:underline">{r.name}</span>
                      {st && (
                        <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${st.cls}`}>
                          {r.status === "live" && <span className="h-1.5 w-1.5 rounded-full bg-accent-600" aria-hidden />}
                          {st.label}
                        </span>
                      )}
                    </span>
                    {(counts || r.waiting > 0) && (
                      <span className="mt-1 block text-[13px] leading-snug text-primary-600">
                        {counts}
                        {r.waiting > 0 && (
                          <span className="font-semibold text-accent-700">
                            {counts ? " · " : ""}
                            {r.waiting} waiting for your yes
                          </span>
                        )}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-primary-400" aria-hidden />
                </Link>
                <Link href={`/auction/${r.code}`} prefetch={false} aria-label={`Watch ${r.name}`} className="press-tight inline-flex min-h-[44px] shrink-0 items-center gap-1.5 self-center rounded-full border border-primary-200 px-3.5 text-[13px] font-semibold text-primary-800 hover:border-accent-400">
                  <Eye className="h-4 w-4" aria-hidden /> Watch
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* The page                                                            */
/* ------------------------------------------------------------------ */

export function AuctionHome() {
  return (
    <div>
      <Arena beams className="overflow-hidden">
        <div className={`${WRAP} relative grid items-center gap-12 pb-12 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-14 lg:pb-20 lg:pt-20`}>
          <div className="min-w-0">
            <p className="auction-label !text-[12px]">
              <span className="auction-gold">TapTurf player auction</span>
            </p>
            <h1 className="mt-3 text-[38px] font-extrabold leading-[1.04] tracking-tight sm:text-5xl lg:text-[56px]">
              Run your cricket tournament&apos;s player auction <span className="auction-gold">like the pros</span>
            </h1>
            <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-white/80 sm:text-lg">Put every player on the block, take bids from the room or from each owner&apos;s phone, and bring the hammer down. The hall watches the highest bid, the clock and every SOLD on the big screen.</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/auction/new" className={`${GOLD_BUTTON} w-full sm:w-auto`}>
                <Gavel className="h-5 w-5" aria-hidden /> Start an auction
              </Link>
              <a href="#how-it-works" className="inline-flex min-h-[52px] w-full items-center justify-center rounded-full border border-white/20 bg-white/5 px-6 text-[15px] font-semibold text-white/90 hover:bg-white/10 sm:w-auto">
                How it works
              </a>
            </div>
            <p className="mt-4 max-w-xl text-[14px] leading-relaxed" style={{ color: "var(--au-dim)" }}>
              Free. No app to install. Works for a hall with a projector, or with every owner on their phone.
            </p>
            <p className="mt-2 max-w-xl text-[14px] leading-relaxed">
              <Link href="/auctions" prefetch={false} className="inline-flex min-h-[44px] items-center font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">
                See auctions on TapTurf
              </Link>
            </p>
          </div>
          <ScreenPreview />
        </div>
      </Arena>

      <YourAuctions />

      <AuctionNight />

      <section aria-labelledby="au-features" className="bg-white">
        <div className={`${WRAP} py-12 sm:py-16`}>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent-600">One link, the whole night</p>
          <h2 id="au-features" className="mt-1 font-display text-[28px] leading-[1.1] tracking-tight text-primary-900 sm:text-4xl">
            Everything auction night needs
          </h2>
          <ul className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
            {FEATURES.map(({ Icon, title, line }) => (
              <li key={title} className="flex items-start gap-4 rounded-2xl border border-primary-200 bg-white p-4 shadow-soft sm:p-5 lg:flex-col">
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0b0f1a] text-[#f5c451]" aria-hidden>
                  <Icon className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[17px] font-semibold leading-tight text-primary-900">{title}</h3>
                  <p className="mt-1 text-[15px] leading-snug text-primary-600">{line}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="how-it-works" aria-labelledby="au-how" className="scroll-mt-20 border-y border-primary-200 bg-primary-50">
        <div className={`${WRAP} py-12 sm:py-16`}>
          <h2 id="au-how" className="font-display text-[28px] leading-[1.1] tracking-tight text-primary-900 sm:text-4xl">
            How it works
          </h2>
          <ol className="mt-7 grid gap-3 lg:grid-cols-3 lg:gap-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex items-start gap-4 rounded-2xl border border-primary-200 bg-white p-4 sm:p-5">
                <span className="auction-gold-fill inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[18px] font-extrabold tabular-nums" aria-hidden>
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="text-[18px] font-semibold leading-tight text-primary-900">{s.title}</h3>
                  <p className="mt-1 text-[15px] leading-snug text-primary-600">{s.line}</p>
                </div>
              </li>
            ))}
          </ol>
          <Link href="/auction/new" className="press-tight mt-7 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-primary-600 px-7 text-[16px] font-semibold text-white hover:bg-primary-900 sm:w-auto">
            <Gavel className="h-5 w-5" aria-hidden /> Start an auction
          </Link>
        </div>
      </section>

      <section aria-labelledby="au-league" className="bg-white">
        <div className="mx-auto w-full max-w-3xl px-4 pt-12 sm:px-6 sm:pt-16">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent-600">{AUCTION_LEAGUE.eyebrow}</p>
          <h2 id="au-league" className="mt-1 font-display text-[28px] leading-[1.1] tracking-tight text-primary-900 sm:text-4xl">
            {AUCTION_LEAGUE.title}
          </h2>
          <div className="mt-5 space-y-4 text-[16px] leading-relaxed text-primary-700">
            {AUCTION_LEAGUE.paras.map((p) => (
              <p key={p}>{p}</p>
            ))}
            <p>
              {AUCTION_LEAGUE.after}{" "}
              <Link href="/tournament/new" className="font-semibold text-accent-700 underline underline-offset-2">
                start the tournament on TapTurf
              </Link>{" "}
              with the same teams, a points table and{" "}
              <Link href="/tools/cricket-live-scorer" className="font-semibold text-accent-700 underline underline-offset-2">
                live ball by ball scoring
              </Link>
              . Running it on paper instead? The{" "}
              <Link href="/tools/cricket-tournament-scorer" className="font-semibold text-accent-700 underline underline-offset-2">
                Cricket Tournament Manager
              </Link>{" "}
              keeps the table for you.
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="au-faq" className="bg-white">
        <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
          <h2 id="au-faq" className="font-display text-[28px] leading-[1.1] tracking-tight text-primary-900 sm:text-4xl">
            Questions organisers ask
          </h2>
          <div className="mt-6 divide-y divide-primary-200 border-y border-primary-200">
            {FAQ.map(({ q, a }) => (
              <details key={q} className="group">
                <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 py-3 text-[16px] font-semibold text-primary-900 [&::-webkit-details-marker]:hidden">
                  {q}
                  <ChevronDown className="h-5 w-5 shrink-0 text-primary-500 transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <p className="pb-4 pr-9 text-[15px] leading-relaxed text-primary-600">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <Arena className="-mb-px">
        <div className={`${WRAP} pb-28 pt-14 text-center sm:pt-16 md:pb-16`}>
          <p className="auction-label">
            <span className="auction-gold">Auction night</span>
          </p>
          <h2 className="mx-auto mt-2 max-w-2xl text-[30px] font-extrabold leading-[1.08] tracking-tight sm:text-[40px]">Give your teams an auction they&apos;ll talk about all season</h2>
          <Link href="/auction/new" className={`${GOLD_BUTTON} mt-7 w-full sm:w-auto`}>
            <Gavel className="h-5 w-5" aria-hidden /> Start an auction
          </Link>
          <p className="mt-5 text-[14px]" style={{ color: "var(--au-dim)" }}>
            <Link href="/tournament/new" className="inline-flex min-h-[44px] items-center font-semibold text-white/90 underline decoration-white/30 underline-offset-4 hover:decoration-white">
              Then run the tournament itself on TapTurf
            </Link>
          </p>
        </div>
      </Arena>
    </div>
  );
}
