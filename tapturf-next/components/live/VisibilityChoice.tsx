"use client";

import { useId } from "react";
import { Globe, Lock } from "lucide-react";
import { VISIBILITY_COPY as W, isListed, visibilityLine, type VisibilityKind } from "@/lib/live/visibility";

/**
 * Public or Private (lib/live/visibility.ts has every word and the rule).
 * Two buttons side by side and one line under them saying what the picked
 * one means. value undefined: started before the Live page and never
 * chosen, which is public, so Public shows picked. Changes nothing
 * itself: the caller keeps and sends the choice.
 */
export function VisibilityChoice({
  kind,
  value,
  onChange,
  disabled = false,
  note,
  className = "",
  label,
  line,
}: {
  kind: VisibilityKind;
  value: boolean | undefined;
  onChange: (listed: boolean) => void;
  disabled?: boolean;
  /** One more line under the explanation (saved, failed, follows the tournament). */
  note?: { text: string; tone?: "plain" | "good" | "bad" } | null;
  className?: string;
  /** Another thing's own words in place of the Live page's (an auction: lib/auction/browse.ts). */
  label?: string;
  line?: string;
}) {
  const labelId = useId();
  const lineId = useId();
  const option = (listed: boolean) => {
    const on = isListed(value) === listed;
    const Icon = listed ? Globe : Lock;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        disabled={disabled}
        onClick={() => !on && onChange(listed)}
        className={`inline-flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border-2 px-3 text-[14px] font-semibold transition-colors disabled:opacity-60 focus-neon cursor-pointer ${
          on ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800 hover:border-primary-300"
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        {listed ? W.public : W.private}
      </button>
    );
  };
  return (
    <div className={className} data-visibility={isListed(value) ? "public" : "private"}>
      <p id={labelId} className="mb-1.5 text-[13px] font-semibold text-primary-800">
        {label ?? W.label}
      </p>
      <div role="radiogroup" aria-labelledby={labelId} aria-describedby={lineId} className="flex gap-2">
        {option(true)}
        {option(false)}
      </div>
      <p id={lineId} className="mt-1.5 text-[12px] leading-snug text-primary-500">
        {line ?? visibilityLine(kind, value)}
      </p>
      {note && (
        <p role="status" className={`mt-1 text-[12px] leading-snug ${note.tone === "bad" ? "font-medium text-red-700" : note.tone === "good" ? "font-medium text-accent-700" : "text-primary-500"}`}>
          {note.text}
        </p>
      )}
    </div>
  );
}
