"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { AskView } from "@/lib/ask/tournamentData";

/**
 * The pictures under a tournament answer (the site owner, 10 Dec 2026:
 * "use gen ui to answer any tournament related analysis questions"): stat
 * tiles, bars and tables, each one view the server worked out from the
 * scorecards (lib/ask/tournamentData.ts runView). Every cell arrives as
 * text: nothing is counted, summed or sorted here, so what is drawn is
 * exactly what the server read. A long list shows its first rows and
 * "Show all"; a wide table scrolls sideways inside its own card, never
 * the chat. Under the views: where their numbers are from, once.
 */

/** Rows drawn before "Show all". */
const FIRST_ROWS = 6;

function Tiles({ view }: { view: AskView }) {
  const row = view.rows[0] ?? [];
  return (
    <dl className={`grid gap-x-2 gap-y-3 px-3.5 py-3 ${view.columns.length === 2 || view.columns.length === 4 ? "grid-cols-2 min-[360px]:grid-cols-4" : "grid-cols-3"}`}>
      {view.columns.map((c, i) => (
        <div key={c.label} className="flex min-w-0 flex-col-reverse">
          <dt className="mt-0.5 truncate text-[12px] font-medium text-primary-500">{c.label}</dt>
          <dd className="truncate font-display text-[22px] font-semibold leading-none text-primary-900 tabular-nums">{row[i] ?? "-"}</dd>
        </div>
      ))}
    </dl>
  );
}

function Bars({ view, rows }: { view: AskView; rows: string[][] }) {
  return (
    <ol className="space-y-2.5 px-3.5 py-3">
      {rows.map((r, i) => {
        const value = r[r.length - 1];
        const [name, ...rest] = r.slice(0, -1);
        const share = Math.max(0, Math.min(1, view.bars?.[i] ?? 0));
        return (
          <li key={`${i}:${r.join("|")}`}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-[14px] font-medium text-primary-900 first-letter:uppercase">
                {name}
                {rest.length > 0 && <span className="font-normal text-primary-500"> · {rest.join(" · ")}</span>}
              </span>
              <span className="shrink-0 text-[14px] font-semibold text-primary-900 tabular-nums">{value}</span>
            </div>
            {/* The bar repeats the number beside it: decoration for the eye, hidden from a screen reader. */}
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-primary-100" aria-hidden>
              <div className="h-full rounded-full bg-accent-500" style={{ width: `${Math.max(share * 100, share > 0 ? 3 : 0)}%` }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Table({ view, rows }: { view: AskView; rows: string[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-primary-100 text-primary-500">
            {view.columns.map((c, i) => (
              <th key={c.label} scope="col" className={`whitespace-nowrap px-2.5 py-2 text-[12px] font-semibold first:pl-3.5 last:pr-3.5 ${c.num && i > 0 ? "text-right" : "text-left"}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-primary-100">
          {rows.map((r, n) => (
            <tr key={`${n}:${r.join("|")}`}>
              {r.map((cell, i) => (
                <td key={i} className={`max-w-[220px] truncate px-2.5 py-2 first:pl-3.5 last:pr-3.5 ${i === 0 ? "font-medium text-primary-900" : "text-primary-700"} ${view.columns[i]?.num && i > 0 ? "text-right tabular-nums" : "text-left"}`} title={cell.length > 28 ? cell : undefined}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ViewCard({ view, note }: { view: AskView; note: string | null }) {
  const [all, setAll] = useState(false);
  const long = view.kind !== "tiles" && view.rows.length > FIRST_ROWS + 1;
  const rows = long && !all ? view.rows.slice(0, FIRST_ROWS) : view.rows;
  return (
    <section data-ask-view={view.kind} aria-label={view.title} className="overflow-hidden rounded-2xl border border-primary-200 bg-white">
      <h3 className="border-b border-primary-100 px-3.5 py-2.5 text-[13px] font-semibold leading-snug text-primary-900">{view.title}</h3>
      {view.rows.length === 0 ? (
        <p className="px-3.5 py-3 text-[13px] text-primary-600">Nothing in the scorecards matches this.</p>
      ) : view.kind === "tiles" ? (
        <Tiles view={view} />
      ) : view.kind === "bars" ? (
        <Bars view={view} rows={rows} />
      ) : (
        <Table view={view} rows={rows} />
      )}
      {long && !all && (
        <button type="button" data-ask-view-all onClick={() => setAll(true)} className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-1 border-t border-primary-100 text-[13px] font-semibold text-accent-700 hover:bg-primary-50 focus-neon">
          Show all {view.rows.length}
          <ChevronDown className="h-4 w-4" aria-hidden />
        </button>
      )}
      {(note || view.more > 0) && (
        <p className="border-t border-primary-100 px-3.5 py-2 text-[11px] leading-snug text-primary-500">
          {view.more > 0 && `${view.more} more not shown. `}
          {note}
        </p>
      )}
    </section>
  );
}

export function AskViews({ views }: { views: AskView[] | undefined }) {
  if (!views?.length) return null;
  return (
    <div data-ask-views className="mb-3 space-y-2.5">
      {views.map((v, i) => (
        // Where the numbers are from is said once: under the last of the views that share it.
        <ViewCard key={`${i}:${v.title}`} view={v} note={views.slice(i + 1).some((x) => x.note === v.note) ? null : v.note} />
      ))}
    </div>
  );
}
