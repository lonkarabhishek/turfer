"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Crown, Share2 } from "lucide-react";
import { Segmented } from "@/components/tools/inputs";
import { NO_SUMMARY, SUMMARY_COPY, SUMMARY_TABS, hasSummary, readSummary, summaryText, summaryUrl, summaryWords, totalsLine, type SummaryTab, type TournamentSummary as Summary } from "@/lib/tournament/summary";

type Got = { key: string; summary: Summary | null };

/**
 * A tournament's leaderboard and summary, from GET
 * /api/tournament/<code>/summary (one shared copy a minute for each count
 * of matches played). Asked once a match is played (wanted), again only
 * when the number of matches played changes (a match ended, a result
 * corrected), never on a timer. null while it is being read; a failed
 * read is `failed`.
 */
export function useTournamentSummary(code: string, wanted: boolean, played: number): { summary: Summary | null; failed: boolean } {
  const [got, setGot] = useState<Got | null>(null);
  const asked = useRef<string | null>(null);
  const key = `${code}|${played}`;
  useEffect(() => {
    if (!wanted || asked.current === key) return;
    asked.current = key;
    // Kept whenever it comes: an effect run again must not throw the answer away.
    fetch(summaryUrl(code, played))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setGot({ key, summary: j ? readSummary(j) : null }))
      .catch(() => setGot({ key, summary: null }));
  }, [code, wanted, key, played]);
  if (!wanted || !got || got.key !== key) return { summary: null, failed: false };
  return { summary: got.summary, failed: got.summary === null };
}

type Col<T> = { key: string; value: (r: T) => string | number; main?: boolean };
const C = SUMMARY_COPY.cols;

/** One table: the place and the player first (kept in view while the numbers scroll sideways on a narrow phone), the number the table is sorted by next. */
function Table<T extends { name: string; team: string }>({ caption, rows, cols }: { caption: string; rows: T[]; cols: Col<T>[] }) {
  return (
    <div className="overflow-x-auto overscroll-x-contain">
      <table className="min-w-full text-[13px] text-primary-800">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-[11px] font-bold uppercase tracking-wide text-primary-500">
            <th scope="col" className="sticky left-0 z-10 bg-white py-2 pl-3.5 pr-2 text-left">
              Player
            </th>
            {cols.map((c) => (
              <th key={c.key} scope="col" className="px-2 py-2 text-right whitespace-nowrap last:pr-3.5">
                <abbr title={C[c.key][1]} className="no-underline">
                  {C[c.key][0]}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-primary-100">
          {rows.map((r, i) => (
            <tr key={`${r.team}|${r.name}`}>
              <th scope="row" className="sticky left-0 z-10 bg-white py-2 pl-3.5 pr-2 text-left font-normal">
                <span className="flex items-baseline gap-2">
                  <span className="w-4 shrink-0 text-right text-[12px] tabular-nums text-primary-400">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="block max-w-[9.5rem] truncate text-[14px] font-semibold text-primary-900">{r.name}</span>
                    {r.team && <span className="block max-w-[9.5rem] truncate text-[12px] text-primary-500">{r.team}</span>}
                  </span>
                </span>
              </th>
              {cols.map((c) => (
                <td key={c.key} className={`px-2 py-2 text-right tabular-nums whitespace-nowrap last:pr-3.5 ${c.main ? "text-[15px] font-bold text-primary-900" : ""}`}>
                  {c.value(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * A tournament's leaderboard from its first match, and its summary once
 * it is done (lib/tournament/summary.ts): who won, the totals, the
 * batting, bowling, fielding and MVP points tables one at a time, the
 * records, where the numbers come from, and a way to share it as text.
 * started false: no match is played yet, and one line says what will
 * show here. over false: matches are still to play, so it is headed
 * "Leaderboard" and its words say so far. Its heading and a line saying
 * it is being worked out stand from the first render, so what follows it
 * on the page moves once, when the tables arrive, and not again.
 */
export function TournamentSummary({ name, url, summary, failed, over = true, started = true }: { name: string; url: string; summary: Summary | null; failed: boolean; over?: boolean; started?: boolean }) {
  const W = summaryWords(over);
  const s = summary ?? NO_SUMMARY;
  const tabs = SUMMARY_TABS.filter((t) => s[t].length > 0);
  const [picked, setPicked] = useState<SummaryTab>("batting");
  const [copied, setCopied] = useState(false);
  const tab = tabs.includes(picked) ? picked : tabs[0];
  if (started && summary && !hasSummary(summary)) return null;

  const share = async () => {
    const text = summaryText(name, s, url, over);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      /* closed, or nowhere to copy to */
    }
  };

  return (
    <div className="mt-5" data-nosnippet data-tournament-board={!started ? "waiting" : over ? "summary" : "so-far"}>
      <h2 id="t-summary" className="text-[16px] lg:text-[20px] font-bold text-primary-900 mb-2 lg:mb-3">
        {W.heading}
      </h2>
      {!started ? (
        <p className="rounded-2xl border border-primary-200 bg-white px-3.5 py-3 text-[13px] leading-relaxed text-primary-600">{SUMMARY_COPY.waiting}</p>
      ) : !summary ? (
        <p className="rounded-2xl border border-primary-200 bg-white px-3.5 py-3 text-[13px] text-primary-500" role="status">
          {failed ? W.failed : W.loading}
        </p>
      ) : (
        <div className="rounded-2xl border border-primary-200 bg-white overflow-hidden">
          <div className="px-3.5 py-3">
            {s.champion && (
              <p className="flex items-center gap-2 text-[15px] font-bold text-amber-900">
                <Crown className="w-4.5 h-4.5 text-amber-600" aria-hidden /> {s.champion === "shared" ? SUMMARY_COPY.shared : SUMMARY_COPY.champions(s.champion)}
              </p>
            )}
            <p className={`text-[13px] text-primary-600 ${s.champion ? "mt-1" : ""}`}>{totalsLine(s)}</p>
          </div>

          {tab ? (
            <>
              {tabs.length > 1 && (
                <div className="px-3.5 pb-2">
                  <Segmented value={tab} onChange={setPicked} options={tabs.map((t) => ({ value: t, label: SUMMARY_COPY.tabs[t] }))} ariaLabel="Summary table" tall />
                </div>
              )}
              <div className="border-t border-primary-100">
                {tab === "batting" && (
                  <Table
                    caption="Batting: most runs first"
                    rows={s.batting}
                    cols={[
                      { key: "runs", value: (r) => r.runs, main: true },
                      { key: "inns", value: (r) => r.inns },
                      { key: "no", value: (r) => r.no },
                      { key: "avg", value: (r) => r.avg },
                      { key: "sr", value: (r) => r.sr },
                      { key: "hs", value: (r) => r.hs },
                      { key: "fours", value: (r) => r.fours },
                      { key: "sixes", value: (r) => r.sixes },
                    ]}
                  />
                )}
                {tab === "bowling" && (
                  <Table
                    caption="Bowling: most wickets first"
                    rows={s.bowling}
                    cols={[
                      { key: "wickets", value: (r) => r.wickets, main: true },
                      { key: "overs", value: (r) => r.overs },
                      { key: "runs", value: (r) => r.runs },
                      { key: "econ", value: (r) => r.econ },
                      { key: "avg", value: (r) => r.avg },
                      { key: "best", value: (r) => r.best },
                    ]}
                  />
                )}
                {tab === "fielding" && (
                  <Table
                    caption="Fielding: most catches, stumpings and run outs first"
                    rows={s.fielding}
                    cols={[
                      { key: "total", value: (r) => r.total, main: true },
                      { key: "c", value: (r) => r.c },
                      { key: "st", value: (r) => r.st },
                      { key: "ro", value: (r) => r.ro },
                    ]}
                  />
                )}
                {tab === "mvp" && (
                  <Table
                    caption="MVP points: most first"
                    rows={s.mvp}
                    cols={[
                      { key: "pts", value: (r) => r.total, main: true },
                      { key: "bat", value: (r) => r.bat },
                      { key: "bowl", value: (r) => r.bowl },
                      { key: "field", value: (r) => r.field },
                    ]}
                  />
                )}
              </div>
              <p className="px-3.5 py-2.5 border-t border-primary-100 text-[12px] leading-snug text-primary-500">
                {tab === "mvp" ? `${SUMMARY_COPY.mvpHow} ` : ""}
                {W.from(s.scored, s.played)}
              </p>
            </>
          ) : (
            <p className="px-3.5 py-2.5 border-t border-primary-100 text-[12px] leading-snug text-primary-500">{W.noCards}</p>
          )}

          {s.records.length > 0 && (
            <div className="border-t border-primary-100 px-3.5 py-3">
              <h3 className="text-[12px] font-bold uppercase tracking-wide text-primary-500">{SUMMARY_COPY.records}</h3>
              <dl className="mt-1.5 space-y-1.5">
                {s.records.map((r) => (
                  <div key={r.label}>
                    <dt className="text-[12px] text-primary-500">{r.label}</dt>
                    <dd className="text-[14px] text-primary-900">{r.text}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <div className="border-t border-primary-100 px-3.5 py-2.5">
            <button type="button" onClick={share} className="press-tight inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-primary-200 text-[13px] font-bold text-primary-800 hover:border-accent-500">
              {copied ? <Check className="w-4 h-4 text-accent-600" aria-hidden /> : <Share2 className="w-4 h-4" aria-hidden />}
              <span aria-live="polite">{copied ? W.copied : W.share}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
