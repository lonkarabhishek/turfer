"use client";

import { money } from "@/lib/auction/rules";
import type { Team } from "@/lib/auction/types";
import { TeamMark, inkOn } from "../../ui";
import { useClock, type LiveAuction } from "../../useAuction";
import type { Controls } from "./controls";
import { Btn, NoticeLine } from "./parts";

/**
 * Recording a bid called in the room: pick the amount (the next valid bid
 * is always picked first), then tap the team. Every row here has a fixed
 * height and every team keeps its place, so nothing moves under the
 * pointer when a bid lands.
 */
export function BidPad({ c, live }: { c: Controls; live: LiveAuction }) {
  const { auction, lot, unit, choices, pick, amount } = c;
  // An auction whose clock closes lots: the buttons go off the moment time is up, so this ticks with the clock.
  useClock(live);
  if (!lot) return null;
  const many = auction.teams.length > 9;
  const hint = amount !== null ? `Tap a team to record ${money(amount, unit)} for it.` : "Pick an amount, then tap the team.";
  return (
    <section aria-label="Record a bid" className="@container/pad">
      <NoticeLine c={c} hint={hint} />

      <div className="mt-3">
        <p className="auction-label" id="au-amount-label">
          Amount to record
        </p>
        <div className="mt-1.5 grid grid-cols-3 gap-2 @min-[34rem]/pad:grid-cols-[1fr_1fr_1fr_minmax(9.5rem,1.1fr)]" role="group" aria-labelledby="au-amount-label">
          {choices.map((n, i) => {
            const on = pick === i;
            return (
              <button key={i} type="button" aria-pressed={on} onClick={() => c.choose(i)} className={`flex h-[56px] min-w-0 flex-col items-center justify-center rounded-2xl border px-1 ${on ? "auction-gold-fill border-transparent shadow-[0_0_0_3px_rgba(245,196,81,0.25)]" : "border-white/15 bg-white/5 text-white hover:bg-white/10"}`}>
                <span className={`text-[10px] font-bold uppercase tracking-[0.14em] ${on ? "text-black/60" : "text-white/50"}`}>{i === 0 ? "Next bid" : i === 1 ? "One raise" : "Two raises"}</span>
                <span className="auction-num max-w-full truncate text-[17px] font-extrabold leading-tight">{money(n, unit)}</span>
              </button>
            );
          })}
          <label className={`col-span-3 flex h-[56px] min-w-0 flex-col justify-center rounded-2xl border px-3 @min-[34rem]/pad:col-span-1 ${pick === "other" ? "border-[var(--au-gold)] bg-[rgba(245,196,81,0.1)] shadow-[0_0_0_3px_rgba(245,196,81,0.2)]" : "border-white/15 bg-white/5"}`}>
            <span className={`text-[10px] font-bold uppercase tracking-[0.14em] ${pick === "other" ? "text-[var(--au-gold)]" : "text-white/50"}`}>Other amount</span>
            <input
              value={c.other}
              onChange={(e) => c.typeOther(e.target.value)}
              onFocus={() => c.choose("other")}
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="done"
              placeholder={`${choices[0]?.toLocaleString("en-IN") ?? ""} or more`}
              aria-describedby="au-amount-label"
              className="auction-num w-full min-w-0 bg-transparent text-[17px] font-extrabold leading-tight text-white placeholder:font-semibold placeholder:text-white/30 focus:outline-none"
            />
          </label>
        </div>
      </div>

      <ul aria-label="Teams" className={`mt-3 grid grid-cols-2 gap-2 @min-[30rem]/pad:grid-cols-3 ${many ? "@min-[34rem]/pad:grid-cols-4" : "@min-[52rem]/pad:grid-cols-4"}`}>
        {auction.teams.map((t, i) => (
          <li key={t.id} className="min-w-0">
            <TeamButton c={c} team={t} n={i + 1} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function TeamButton({ c, team, n }: { c: Controls; team: Team; n: number }) {
  const { auction, unit, amount } = c;
  const s = c.teamState(team);
  const max = auction.settings.maxSquad;
  const label = s.ok ? `${team.name}: record ${money(amount, unit)}` : `${team.name}: ${s.tag ?? "not now"}. ${s.why}`;
  const frame = s.lead ? { borderColor: team.color, background: `${team.color}38`, ["--au-team" as string]: team.color } : s.ok ? { borderColor: `${team.color}99`, background: "rgba(255,255,255,0.07)" } : { borderColor: "var(--au-line)", background: "rgba(255,255,255,0.025)" };
  const strip = s.lead ? { background: team.color, color: inkOn(team.color) } : s.ok ? { background: "rgba(245,196,81,0.14)", color: "#f8d98a" } : { background: "rgba(255,255,255,0.06)", color: s.tag === "Paused" || s.tag === "Set an amount" ? "#cbd5e1" : "#fda4af" };
  return (
    <Btn off={!s.ok || c.wait} onClick={() => c.bid(team)} onOffClick={() => c.bid(team)} aria-label={label} title={s.ok ? team.name : s.why} className={`relative flex h-[92px] w-full flex-col overflow-hidden rounded-2xl border text-left transition-colors ${s.ok ? "hover:brightness-125 active:scale-[0.985]" : ""} ${s.lead ? "auction-leading" : ""}`} style={frame}>
      <span className={`flex min-h-0 flex-1 items-center gap-2 px-2 ${s.ok || s.lead ? "" : "opacity-55"}`}>
        <TeamMark code={auction.code} team={team} size={32} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-extrabold leading-tight">{team.name}</span>
          <span className="auction-num block truncate text-[12.5px] font-semibold leading-snug text-white/90">{money(s.m.left, unit)} left</span>
          <span className="auction-num block truncate text-[11.5px] leading-snug" style={{ color: "var(--au-dim)" }}>
            Max {money(s.m.maxBid, unit)} · {s.m.squad}/{max}
          </span>
        </span>
      </span>
      <span className="auction-num relative flex h-[22px] shrink-0 items-center justify-center px-7 text-[11px] font-extrabold uppercase tracking-[0.1em]" style={strip}>
        {n <= 9 && (
          <kbd aria-hidden className="absolute left-1.5 top-1/2 hidden min-w-[1.1rem] -translate-y-1/2 rounded border border-current/40 px-1 text-center font-sans text-[10px] font-bold leading-[0.95rem] opacity-80 lg:block">
            {n}
          </kbd>
        )}
        <span className="truncate">{s.lead ? "Leading" : s.ok ? `Bid ${money(amount, unit)}` : (s.tag ?? "")}</span>
      </span>
    </Btn>
  );
}
