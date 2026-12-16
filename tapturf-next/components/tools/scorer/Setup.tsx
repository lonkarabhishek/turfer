"use client";

import { useState } from "react";
import { ChevronDown, Play } from "lucide-react";
import { DEFAULT_RULES, newMatch, type Match, type Rules, type Side } from "@/lib/cricket/scoring";
import { Field, NumberInput, PrimaryButton, Segmented, TextInput } from "../inputs";
import { KindPicker, useLastKind } from "./KindPicker";
import type { MatchKind } from "@/lib/cricket/kind";

const OVERS = [5, 6, 8, 10, 20];
const PLAYERS = [6, 8, 11];

/** Chips with a "Custom" box: one tap for the usual numbers, typing only for odd ones. */
export function NumberChips({ label, value, onChange, presets, max, id, unit, cols }: { label: string; value: number; onChange: (n: number) => void; presets: number[]; max: number; id: string; unit: string; cols: string }) {
  const [custom, setCustom] = useState(!presets.includes(value));
  const [text, setText] = useState(presets.includes(value) ? "" : String(value));
  return (
    <div>
      <p id={`${id}-l`} className="text-[13px] font-semibold text-primary-800 mb-1.5">
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={`${id}-l`} className={`grid gap-2 ${cols}`}>
        {presets.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={!custom && value === n}
            aria-label={`${n} ${unit}`}
            onClick={() => {
              setCustom(false);
              onChange(n);
            }}
            className={`press-tight h-12 px-2 rounded-xl border-2 text-[17px] font-bold tabular-nums transition-colors ${!custom && value === n ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800 hover:border-primary-400"}`}
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={custom}
          onClick={() => setCustom(true)}
          className={`press-tight h-12 px-3 rounded-xl border-2 text-[15px] font-bold transition-colors ${custom ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800 hover:border-primary-400"}`}
        >
          Custom
        </button>
      </div>
      {custom && (
        <div className="mt-2 max-w-[160px]">
          <NumberInput
            id={id}
            value={text}
            onChange={(v) => {
              setText(v);
              const n = Number(v);
              if (v !== "" && n >= 1) onChange(Math.min(max, n));
            }}
            placeholder={String(value)}
            max={max}
            ariaLabel={`${label}, custom`}
          />
        </div>
      )}
    </div>
  );
}

const names = (s: string) =>
  s
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 30);

/** What Setup asks of the live link. keep: give the previous match's link to this one. */
export type SetupLive = { on: boolean; keep: boolean };

/** On/off switch drawn as a track and knob; the row around it is the tap target. */
export function SwitchKnob({ on }: { on: boolean }) {
  return (
    <span className={`relative w-[51px] h-[31px] rounded-full shrink-0 transition-colors ${on ? "bg-accent-500" : "bg-primary-300"}`} aria-hidden>
      <span className={`absolute top-[2px] left-[2px] w-[27px] h-[27px] bg-white rounded-full shadow-sm motion-safe:transition-transform motion-safe:duration-200 ${on ? "translate-x-[20px]" : ""}`} />
    </span>
  );
}

/**
 * Teams, overs, players, who bats. Everything else has a sensible
 * default. initialVenue comes from a game reminder (?venue). live is
 * left out when the site has no live links; keepFrom names the previous
 * match when its link can move to this one.
 */
export function Setup({
  onStart,
  initialVenue = "",
  initial,
  live,
}: {
  onStart: (m: Match, live: SetupLive) => void;
  initialVenue?: string;
  /** A live tournament's fixture ("Score live"): its teams, overs and title filled in. */
  initial?: { teamA: string; teamB: string; overs: number; title: string; /** Who bats first, when the toss already decided it. */ first?: Side; /** Each side's players, from the tournament's auction squads: the name lists start with them. */ namesA?: string[]; namesB?: string[]; /** The tournament's kind of cricket, when it said one. */ kind?: MatchKind | null };
  live?: { on: boolean; keepFrom: string | null; loginFirst?: boolean };
}) {
  const [teamA, setTeamA] = useState(initial?.teamA ?? "Team A");
  const [teamB, setTeamB] = useState(initial?.teamB ?? "Team B");
  const [overs, setOvers] = useState(initial?.overs ?? 6);
  // A side is 8, as ever. With squads handed over it is the smaller squad's size, a cricket eleven at most: this number
  // decides when a side is all out, so a squad of 15 must not mean 14 wickets, nor the bigger squad's size the smaller's.
  // The name lists below still carry everyone, the bench too.
  const [players, setPlayers] = useState(() => {
    const squads = [initial?.namesA?.length ?? 0, initial?.namesB?.length ?? 0].filter((n) => n > 0);
    return squads.length ? Math.min(11, Math.max(2, Math.min(...squads))) : 8;
  });
  const [first, setFirst] = useState<Side>(initial?.first ?? "a");
  const [rules, setRules] = useState<Rules>(DEFAULT_RULES);
  const [showRules, setShowRules] = useState(false);
  // Open when squads were handed over, so the names that were filled in are seen.
  const [showMore, setShowMore] = useState(() => !!(initial?.namesA?.length || initial?.namesB?.length));
  const [namesA, setNamesA] = useState(() => (initial?.namesA ?? []).join("\n"));
  const [namesB, setNamesB] = useState(() => (initial?.namesB ?? []).join("\n"));
  const [title, setTitle] = useState(initial?.title ?? "");
  const [venue, setVenue] = useState(initialVenue);
  const [kind, setKind] = useLastKind(initial?.kind ?? null);
  // Until they choose, follow the page: on from a game reminder, or when the last match's link is going.
  const [liveChoice, setLiveChoice] = useState<boolean | null>(null);
  const liveOn = !!live && (liveChoice ?? (live.on || !!live.keepFrom));
  const [keep, setKeep] = useState(true);

  const set = <K extends keyof Rules>(k: K, v: Rules[K]) => setRules((r) => ({ ...r, [k]: v }));
  const a = teamA.trim() || "Team A";
  const b = teamB.trim() || "Team B";

  const start = () => {
    onStart(
      newMatch({
        teamA: a,
        teamB: b === a ? `${b} 2` : b,
        overs,
        playersPerSide: players,
        battingFirst: first,
        rules,
        players: { a: names(namesA), b: names(namesB) },
        title,
        venue,
        kind,
      }),
      { on: !!live && liveOn, keep: !!live?.keepFrom && liveOn && keep },
    );
  };

  const ruleSummary = [
    rules.wideRuns === 1 ? "Wide 1 run" : `Wide ${rules.wideRuns} runs`,
    rules.noBallRuns === 1 ? "No-ball 1 run" : `No-ball ${rules.noBallRuns} runs`,
    rules.freeHit ? "free hit" : "no free hit",
    rules.lastManStands ? "last man stands" : "",
    rules.maxOversPerBowler ? `${rules.maxOversPerBowler} overs a bowler` : "",
    rules.retireAt ? `retire at ${rules.retireAt}` : "",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Team 1" htmlFor="ls-a">
          <input id="ls-a" value={teamA} onChange={(e) => setTeamA(e.target.value.slice(0, 32))} onFocus={(e) => e.currentTarget.select()} maxLength={32} autoComplete="off" className="w-full h-12 px-3.5 rounded-xl bg-primary-50 border border-primary-200 text-[16px] font-semibold text-primary-900 focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:bg-white" />
        </Field>
        <Field label="Team 2" htmlFor="ls-b">
          <input id="ls-b" value={teamB} onChange={(e) => setTeamB(e.target.value.slice(0, 32))} onFocus={(e) => e.currentTarget.select()} maxLength={32} autoComplete="off" className="w-full h-12 px-3.5 rounded-xl bg-primary-50 border border-primary-200 text-[16px] font-semibold text-primary-900 focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:bg-white" />
        </Field>
      </div>

      <KindPicker value={kind} onChange={setKind} note={initial?.kind ? "Set by the tournament." : undefined} />

      <NumberChips label="Overs a side" value={overs} onChange={setOvers} presets={OVERS} max={50} id="ls-overs" unit="overs" cols="grid-cols-3 sm:grid-cols-6" />
      <NumberChips label="Players a side" value={players} onChange={setPlayers} presets={PLAYERS} max={30} id="ls-players" unit="players" cols="grid-cols-[1fr_1fr_1fr_auto]" />

      <div>
        <p className="text-[13px] font-semibold text-primary-800 mb-1.5">Batting first</p>
        <Segmented
          value={first}
          onChange={setFirst}
          ariaLabel="Batting first"
          options={[
            { value: "a", label: a },
            { value: "b", label: b },
          ]}
        />
      </div>

      <div className="rounded-2xl border border-primary-200">
        <button type="button" onClick={() => setShowRules((v) => !v)} aria-expanded={showRules} className="w-full min-h-14 px-4 py-2 flex items-center justify-between gap-3 text-left">
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold text-primary-900">House rules</span>
            <span className="block text-[12px] text-primary-500 truncate">{ruleSummary}</span>
          </span>
          <ChevronDown className={`w-5 h-5 shrink-0 text-primary-500 motion-safe:transition-transform ${showRules ? "rotate-180" : ""}`} aria-hidden />
        </button>
        {showRules && (
          <div className="px-4 pb-4 space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <p className="text-[13px] font-semibold text-primary-800 mb-1.5">A wide gives</p>
                <Segmented
                  value={String(rules.wideRuns) as "0" | "1" | "2"}
                  onChange={(v) => set("wideRuns", Number(v))}
                  ariaLabel="Runs for a wide"
                  options={[
                    { value: "1", label: "1 run" },
                    { value: "0", label: "0 runs" },
                    { value: "2", label: "2 runs" },
                  ]}
                />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-primary-800 mb-1.5">A no-ball gives</p>
                <Segmented
                  value={String(rules.noBallRuns) as "0" | "1" | "2"}
                  onChange={(v) => set("noBallRuns", Number(v))}
                  ariaLabel="Runs for a no-ball"
                  options={[
                    { value: "1", label: "1 run" },
                    { value: "2", label: "2 runs" },
                    { value: "0", label: "0 runs" },
                  ]}
                />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-primary-800 mb-1.5">Free hit after a no-ball</p>
                <Segmented
                  value={rules.freeHit ? "on" : "off"}
                  onChange={(v) => set("freeHit", v === "on")}
                  ariaLabel="Free hit after a no-ball"
                  options={[
                    { value: "on", label: "On" },
                    { value: "off", label: "Off" },
                  ]}
                />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-primary-800 mb-1.5">Last man stands</p>
                <Segmented
                  value={rules.lastManStands ? "on" : "off"}
                  onChange={(v) => set("lastManStands", v === "on")}
                  ariaLabel="Last man stands"
                  options={[
                    { value: "off", label: "Off" },
                    { value: "on", label: "On" },
                  ]}
                />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-primary-800 mb-1.5">Max overs a bowler</p>
                <Segmented
                  value={rules.maxOversPerBowler ? String(rules.maxOversPerBowler) : "none"}
                  onChange={(v) => set("maxOversPerBowler", v === "none" ? null : Number(v))}
                  ariaLabel="Max overs a bowler"
                  options={[
                    { value: "none", label: "No limit" },
                    { value: "1", label: "1" },
                    { value: "2", label: "2" },
                    { value: "3", label: "3" },
                    { value: "4", label: "4" },
                  ]}
                />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-primary-800 mb-1.5">Batter retires at</p>
                <Segmented
                  value={rules.retireAt ? String(rules.retireAt) : "none"}
                  onChange={(v) => set("retireAt", v === "none" ? null : Number(v))}
                  ariaLabel="Batter retires at"
                  options={[
                    { value: "none", label: "Off" },
                    { value: "25", label: "25" },
                    { value: "30", label: "30" },
                    { value: "50", label: "50" },
                  ]}
                />
              </div>
            </div>
            <p className="text-[12px] text-primary-400">Last man stands lets the last batter carry on alone. Retire at only reminds you; you decide.</p>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-primary-200">
        <button type="button" onClick={() => setShowMore((v) => !v)} aria-expanded={showMore} className="w-full min-h-14 px-4 py-2 flex items-center justify-between gap-3 text-left">
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold text-primary-900">Player names and venue</span>
            <span className="block text-[12px] text-primary-500 truncate">{venue.trim() ? `Venue: ${venue.trim()}` : "Optional. Skip it and name players as they come in."}</span>
          </span>
          <ChevronDown className={`w-5 h-5 shrink-0 text-primary-500 motion-safe:transition-transform ${showMore ? "rotate-180" : ""}`} aria-hidden />
        </button>
        {showMore && (
          <div className="px-4 pb-4 space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              {(
                [
                  ["a", a, namesA, setNamesA],
                  ["b", b, namesB, setNamesB],
                ] as const
              ).map(([side, label, val, setVal]) => (
                <Field key={side} label={`${label} players`} htmlFor={`ls-names-${side}`} hint="One per line, or commas. Batting order if you like.">
                  <textarea
                    id={`ls-names-${side}`}
                    value={val}
                    onChange={(e) => setVal(e.target.value.slice(0, 900))}
                    rows={4}
                    placeholder={side === "a" ? "Rohan, Amit, Sahil" : "Vikas, Sameer, Arjun"}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-primary-50 border border-primary-200 text-[16px] text-primary-900 placeholder:text-primary-300 focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:bg-white"
                  />
                </Field>
              ))}
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Venue" htmlFor="ls-venue">
                <TextInput id="ls-venue" value={venue} onChange={setVenue} placeholder="Turf name, area" maxLength={48} />
              </Field>
              <Field label="Tournament or series" htmlFor="ls-title">
                <TextInput id="ls-title" value={title} onChange={setTitle} placeholder="Sunday Box League" maxLength={48} />
              </Field>
            </div>
          </div>
        )}
      </div>

      {live && (
        <div className="rounded-2xl border border-primary-200">
          <button type="button" role="switch" aria-checked={liveOn} onClick={() => setLiveChoice(!liveOn)} className="w-full min-h-14 px-4 py-2 flex items-center justify-between gap-3 text-left">
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold text-primary-900">Live link: let others follow the score</span>
              <span className="block text-[12px] text-primary-500">One link for the group. No app needed.</span>
            </span>
            <SwitchKnob on={liveOn} />
          </button>
          {liveOn && (
            <div className="px-4 pb-2">
              {live.keepFrom && (
                <label className="min-h-12 py-2 flex items-center gap-3 cursor-pointer">
                  <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="w-5 h-5 shrink-0 accent-accent-600" />
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold text-primary-900">Keep the same live link</span>
                    <span className="block text-[12px] text-primary-500">{keep ? `Friends following ${live.keepFrom} move to this match.` : "This match gets a new link."}</span>
                  </span>
                </label>
              )}
              {live.loginFirst && !(live.keepFrom && keep) && (
                <p className="py-1 text-[13px] leading-snug text-primary-700">You log in when the match starts, with Google or your phone. Friends see the score and log in to follow it live.</p>
              )}
              <p className="flex items-center gap-1 text-[12px] leading-snug text-primary-500">
                <span className="min-w-0">Team and player names, any TapTurf usernames you tag, and the score are uploaded for this link.</span>
                <a href="/privacy#live-links" target="_blank" rel="noopener" className="shrink-0 min-h-12 px-2 inline-flex items-center font-semibold text-accent-700 underline underline-offset-2">
                  Privacy
                </a>
              </p>
            </div>
          )}
        </div>
      )}

      <PrimaryButton onClick={start} className="w-full h-14 text-[17px]">
        <Play className="w-5 h-5" aria-hidden /> Start match
      </PrimaryButton>
      <p className="-mt-3 text-[12px] text-primary-400 text-center">Saved in this browser after every ball. No account needed.</p>
    </div>
  );
}
