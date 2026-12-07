"use client";

import { Check } from "lucide-react";
import { AWARD_KEYS, AWARDS_COPY, awardName, type AwardKey, type Awards } from "@/lib/tournament/awards";
import type { Format } from "@/lib/tournament/types";

/**
 * Which awards a tournament gives, for a setup screen and the organiser's
 * Awards sheet: one switch each, all on to start with (lib/tournament/
 * awards.ts AWARDS_DEFAULT). The best player is "of the series" for a
 * series or a tri-series and "of the tournament" for a league. names: the
 * tournament's own names for them, once its organiser renamed any.
 */
export function AwardChoices({ format, value, onChange, note, disabled, names, heading = AWARDS_COPY.heading }: { format: Format; value: AwardKey[]; onChange: (v: AwardKey[]) => void; note?: string; disabled?: boolean; names?: Awards["names"]; heading?: string }) {
  const toggle = (k: AwardKey) => onChange(AWARD_KEYS.filter((x) => (x === k ? !value.includes(k) : value.includes(x))));
  return (
    <div>
      <p id="aw-choices" className="text-[13px] font-semibold text-primary-800 mb-1.5">
        {heading}
      </p>
      <div role="group" aria-labelledby="aw-choices" className="flex flex-wrap gap-2">
        {AWARD_KEYS.map((k) => {
          const on = value.includes(k);
          return (
            <button
              key={k}
              type="button"
              role="switch"
              aria-checked={on}
              disabled={disabled}
              onClick={() => toggle(k)}
              className={`press-tight inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-full border-2 text-[14px] font-semibold transition-colors disabled:opacity-50 ${on ? "border-accent-500 bg-accent-50 text-primary-900" : "border-primary-200 bg-white text-primary-500"}`}
            >
              {on && <Check className="w-4 h-4 text-accent-600" aria-hidden />}
              {awardName({ names }, k, format)}
            </button>
          );
        })}
      </div>
      {note && <p className="mt-1.5 text-[12px] text-primary-500">{note}</p>}
    </div>
  );
}
