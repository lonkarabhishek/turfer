"use client";

import { Segmented } from "@/components/tools/inputs";
import { LEAGUE_LEGS, PLAYOFF_COPY, playoffChoices, SERIES_MATCHES, TRI_FINAL_LABEL, TRI_FINAL_SAYS, TRI_MATCHES } from "@/lib/tournament/plan";
import type { Legs, Playoffs, Settings } from "@/lib/tournament/types";

const numberButton = (on: boolean) => `press-tight h-12 rounded-xl border-2 text-[17px] font-bold tabular-nums ${on ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800"}`;

/**
 * What decides a tournament's fixtures, for a setup screen: a series'
 * length, a tri-series' league matches and its final, a league's times
 * round and its playoffs. The live tournament's setup and the Tournament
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
  legs: Legs;
  onLegs: (n: Legs) => void;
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
    return (
      <div>
        <p id={`${id}-series`} className="text-[13px] font-semibold text-primary-800 mb-1.5">
          Matches in the series
        </p>
        <div role="radiogroup" aria-labelledby={`${id}-series`} className="grid grid-cols-4 gap-2">
          {SERIES_MATCHES.map((n) => (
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
            League matches
          </p>
          <div role="radiogroup" aria-labelledby={`${id}-tri`} className="grid grid-cols-4 gap-2">
            {TRI_MATCHES.map((x) => (
              <button key={x.legs} type="button" role="radio" aria-checked={picked.legs === x.legs} aria-label={`${x.matches} league matches`} onClick={() => onLegs(x.legs)} className={numberButton(picked.legs === x.legs)}>
                {x.matches}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[12px] text-primary-500">{picked.says}</p>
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
  return (
    <div className="space-y-3">
      <Segmented value={String(legs === 2 ? 2 : 1) as "1" | "2"} onChange={(v) => onLegs(v === "2" ? 2 : 1)} ariaLabel="How many times teams meet" options={LEAGUE_LEGS.map((x) => ({ value: String(x.legs) as "1" | "2", label: x.label }))} />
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
