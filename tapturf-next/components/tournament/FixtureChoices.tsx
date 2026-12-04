"use client";

import { Minus, Plus } from "lucide-react";
import { Segmented } from "@/components/tools/inputs";
import { eachChoices } from "@/lib/tournament/fixtures";
import { EACH_LABEL, eachNote, eachSays, PLAYOFF_COPY, playoffChoices, SERIES_MATCHES, TRI_FINAL_LABEL, TRI_FINAL_SAYS, TRI_MATCHES } from "@/lib/tournament/plan";
import type { Legs, Playoffs, Settings } from "@/lib/tournament/types";

const numberButton = (on: boolean) => `press-tight h-12 rounded-xl border-2 text-[17px] font-bold tabular-nums ${on ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800"}`;

/**
 * What decides a tournament's fixtures, for a setup screen: a series'
 * length, the league matches each team plays (a tri-series 2, 4, 6 or 8;
 * a league any number its teams can all be given) with a tri-series'
 * final and a league's playoffs. The live tournament's setup and the Tournament
 * Manager on the phone both draw this, so they offer the same choices in
 * the same words (lib/tournament/plan.ts); the fixtures are then made by
 * lib/tournament/fixtures.ts. playoffs null: this screen picks none (a
 * plain league).
 */
export function FixtureChoices({
  id,
  format,
  teams,
  legs,
  onLegs,
  each,
  onEach,
  series,
  onSeries,
  playoffs,
  onPlayoffs,
  none = false,
  triFinal,
  onTriFinal,
}: {
  /** A prefix for the element ids, one per screen. */
  id: string;
  format: Settings["format"];
  teams: number;
  /** A tri-series' times round. */
  legs: Legs;
  onLegs: (n: Legs) => void;
  /** A league's matches per team as it stands (lib/tournament/plan.ts leagueEach). */
  each: number;
  onEach: (n: number) => void;
  series: number;
  onSeries: (n: number) => void;
  playoffs: Playoffs | null;
  onPlayoffs: (p: Playoffs) => void;
  /** Whether "No playoffs" is one of the choices. */
  none?: boolean;
  triFinal: boolean;
  onTriFinal: (on: boolean) => void;
}) {
  if (format === "bilateral") {
    // A length that is not one of the four (the setup helper can set any from 1 to 9) is shown among them.
    const lengths = SERIES_MATCHES.includes(series) ? SERIES_MATCHES : [...SERIES_MATCHES, series].sort((a, b) => a - b);
    return (
      <div>
        <p id={`${id}-series`} className="text-[13px] font-semibold text-primary-800 mb-1.5">
          Matches in the series
        </p>
        <div role="radiogroup" aria-labelledby={`${id}-series`} className={`grid gap-2 ${lengths.length === 5 ? "grid-cols-5" : "grid-cols-4"}`}>
          {lengths.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={series === n} onClick={() => onSeries(n)} className={numberButton(series === n)}>
              {n}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (format === "tri") {
    const picked = TRI_MATCHES.find((x) => x.legs === legs) ?? TRI_MATCHES[0];
    return (
      <div className="space-y-3">
        <div>
          <p id={`${id}-tri`} className="text-[13px] font-semibold text-primary-800 mb-1.5">
            {EACH_LABEL}
          </p>
          <div role="radiogroup" aria-labelledby={`${id}-tri`} className="grid grid-cols-4 gap-2">
            {TRI_MATCHES.map((x) => (
              <button key={x.legs} type="button" role="radio" aria-checked={picked.legs === x.legs} aria-label={`${x.each} matches per team`} onClick={() => onLegs(x.legs)} className={numberButton(picked.legs === x.legs)}>
                {x.each}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[12px] text-primary-500">
            {picked.says} {picked.matches} league matches.
          </p>
        </div>
        <div>
          <p className="text-[13px] font-semibold text-primary-800 mb-1.5">{TRI_FINAL_LABEL}</p>
          <Segmented
            value={triFinal ? "yes" : "no"}
            onChange={(v) => onTriFinal(v === "yes")}
            ariaLabel={TRI_FINAL_LABEL}
            options={[
              { value: "yes", label: "Yes" },
              { value: "no", label: "No" },
            ]}
          />
          <p className="mt-1.5 text-[12px] text-primary-500">{triFinal ? TRI_FINAL_SAYS.yes : TRI_FINAL_SAYS.no}</p>
        </div>
      </div>
    );
  }

  const offered = playoffs === null ? [] : playoffChoices(teams, none);
  const shown = playoffs !== null && offered.includes(playoffs) ? playoffs : (offered[0] ?? null);
  const numbers = eachChoices(teams);
  const at = numbers.indexOf(each);
  const full = teams - 1;
  const note = eachNote(teams);
  const step = "press-tight w-12 h-12 shrink-0 inline-flex items-center justify-center rounded-xl border-2 border-primary-200 bg-white text-primary-900 hover:border-accent-400 disabled:opacity-35 disabled:hover:border-primary-200";
  const quick = (on: boolean) => `press-tight min-h-11 px-3 rounded-full border text-[13px] font-semibold ${on ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800 hover:border-accent-400"}`;
  return (
    <div className="space-y-3">
      <div>
        <p id={`${id}-each`} className="text-[13px] font-semibold text-primary-800 mb-1.5">
          {EACH_LABEL}
        </p>
        <div role="group" aria-labelledby={`${id}-each`} className="flex items-center gap-2">
          <button type="button" aria-label="One fewer match per team" disabled={at <= 0} onClick={() => onEach(numbers[at - 1])} className={step}>
            <Minus className="w-5 h-5" aria-hidden />
          </button>
          <output aria-live="polite" className="flex-1 h-12 inline-flex items-center justify-center rounded-xl bg-primary-50 border border-primary-200 text-[20px] font-bold tabular-nums text-primary-900">
            {each}
          </output>
          <button type="button" aria-label="One more match per team" disabled={at < 0 || at >= numbers.length - 1} onClick={() => onEach(numbers[at + 1])} className={step}>
            <Plus className="w-5 h-5" aria-hidden />
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" aria-pressed={each === full} onClick={() => onEach(full)} className={quick(each === full)}>
            Everyone once ({full})
          </button>
          {numbers.includes(2 * full) && (
            <button type="button" aria-pressed={each === 2 * full} onClick={() => onEach(2 * full)} className={quick(each === 2 * full)}>
              Home and away ({2 * full})
            </button>
          )}
        </div>
        <p className="mt-1.5 text-[12px] text-primary-500">
          {eachSays(teams, each)}
          {note && each !== full && each !== 2 * full ? ` ${note}` : ""}
        </p>
      </div>
      {shown && (
        <div>
          <p id={`${id}-po`} className="text-[13px] font-semibold text-primary-800 mb-1.5">
            After the league
          </p>
          <div role="radiogroup" aria-labelledby={`${id}-po`} className={`grid gap-2 ${offered.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
            {offered.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={shown === p}
                onClick={() => onPlayoffs(p)}
                className={`press-tight min-h-11 px-2 rounded-xl border-2 text-[14px] font-semibold leading-tight ${shown === p ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800"}`}
              >
                {PLAYOFF_COPY[p].label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[12px] text-primary-500">{PLAYOFF_COPY[shown].says}</p>
        </div>
      )}
    </div>
  );
}
