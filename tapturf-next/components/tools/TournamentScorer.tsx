"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Crown, Pencil, Plus, Trash2, Trophy } from "lucide-react";
import { formatOvers, formatNrr } from "@/lib/cricket/overs";
import { computeStandings, decideResult, describeResult, seriesStatus, DEFAULT_POINTS, type PointsConfig, type ResultChoice } from "@/lib/cricket/nrr";
import { emptyScoreDraft, readScoreDraft, scoreDraftOf, type ScoreDraft } from "@/lib/cricket/resultForm";
import { trackTool } from "@/lib/analytics/tools";
import { AWARD_KEYS, AWARD_NAME_MAX, AWARDS_COPY, AWARDS_DEFAULT, awardTitle, readAwardName, readAwards, type AwardKey, type Awards, type EndAward } from "@/lib/tournament/awards";
import { legsOf } from "@/lib/tournament/fixtures";
import { fixtureTitle } from "@/lib/tournament/format";
import { leagueEach, pickEach, planSummary, TRI_FINAL_DEFAULT } from "@/lib/tournament/plan";
import { formatOf, isPlanned, plannedView, readPlan, type LocalMatch, type LocalTournament, type Plan, type PlannedView } from "@/lib/tournament/planned";
import { formatLabel, qualifyWord, type Resolved } from "@/lib/tournament/standings";
import type { Legs, Playoffs } from "@/lib/tournament/types";
import { ToolCta } from "./ToolCta";
import { AwardChoices } from "@/components/tournament/AwardChoices";
import { FixtureChoices } from "@/components/tournament/FixtureChoices";
import { GoLive, StartLiveCta } from "@/components/tournament/GoLive";
import { SHELF_KEY, keptLine, removeAsk, shelve, unshelve } from "@/lib/tournament/shelf";
import { Field, NumberInput, OversInput, PrimaryButton, SecondaryButton, Segmented, TextInput } from "./inputs";
import { TournamentShelf } from "./TournamentShelf";

const TOOL = "tournament_scorer";
const STORE = "tapturf_tournament_v1";

type Format = LocalTournament["format"];
/** The tournament as this browser keeps it. One set up from 3 Dec 2026 has a plan: its fixtures are made for it (lib/tournament/planned.ts). */
type Tournament = LocalTournament;

const FORMATS: { value: Format; label: string; teams: number; blurb: string }[] = [
  { value: "bilateral", label: "Bilateral series", teams: 2, blurb: "Two teams, best of a few matches." },
  { value: "tri", label: "Tri-series", teams: 3, blurb: "Three teams, a table, then a final for the top two." },
  { value: "roundrobin", label: "Round robin", teams: 4, blurb: "Up to ten teams, then playoffs if you want them." },
];

// Scores, overs, result and who batted first are read and checked in lib/cricket/resultForm.ts, as the live tournament's result sheet does.
type Draft = ScoreDraft & { teamA: string; teamB: string; /** The player of the match, for a tournament that names one. */ potm: string };
const emptyDraft = (teams: string[]): Draft => ({ teamA: teams[0] ?? "", teamB: teams[1] ?? "", potm: "", ...emptyScoreDraft() });

/** A tournament as stored, read whole; null when it is not one. */
function readStored(v: unknown): Tournament | null {
  const t = v as Tournament | null;
  if (!t || typeof t !== "object" || t.v !== 1 || !Array.isArray(t.teams) || !Array.isArray(t.matches)) return null;
  // A plan is read again as stored: one that does not read whole is no plan, and the tournament works as it did before plans.
  const plan = readPlan(t.plan, t.format, t.teams.length);
  const awards = readAwards(t.awards, t.teams.length);
  const { plan: _stored, awards: _awards, ...rest } = t;
  void _stored;
  void _awards;
  return { ...rest, ...(plan ? { plan } : {}), ...(awards ? { awards } : {}) };
}
function load(): Tournament | null {
  try {
    const raw = localStorage.getItem(STORE);
    return raw ? readStored(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
/** The tournaments put aside on this phone (lib/tournament/shelf.ts), each read as the open one is. */
function loadShelf(): Tournament[] {
  try {
    const raw = localStorage.getItem(SHELF_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.map(readStored).filter((t): t is Tournament => t !== null && typeof t.startedAt === "number") : [];
  } catch {
    return [];
  }
}
function saveShelf(list: readonly Tournament[]) {
  try {
    if (list.length) localStorage.setItem(SHELF_KEY, JSON.stringify(list));
    else localStorage.removeItem(SHELF_KEY);
  } catch {
    /* storage blocked: they are kept for this visit only */
  }
}
function save(t: Tournament | null) {
  try {
    if (t) localStorage.setItem(STORE, JSON.stringify(t));
    else localStorage.removeItem(STORE);
  } catch {
    /* storage blocked: the session still works, it just will not persist */
  }
}

/** The result being typed in: for a planned fixture (its teams are set) or a match of its own (the teams are picked). */
type Entry = { fx: number | null; title: string; note: string | null };

export function TournamentScorer({ cta }: { cta: { label: string; href: string } }) {
  const [t, setT] = useState<Tournament | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [restored, setRestored] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [shelf, setShelf] = useState<Tournament[]>([]);
  const [shelfNote, setShelfNote] = useState<string | null>(null);
  const used = useRef(false);
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    trackTool("tool_opened", TOOL);
    // Restore after mount so server and client markup match first.
    const timer = setTimeout(() => {
      const saved = load();
      if (saved) {
        setT(saved);
        setRestored(true);
      }
      // The ones put aside, without the one that is open (it is listed as open).
      setShelf(loadShelf().filter((x) => x.startedAt !== saved?.startedAt));
      setHydrated(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (hydrated) save(t);
  }, [t, hydrated]);
  useEffect(() => {
    if (hydrated) saveShelf(shelf);
  }, [shelf, hydrated]);

  // More than one tournament on this phone (lib/tournament/shelf.ts): the open one is put aside, never cleared.
  const leaveForm = () => {
    setDraft(null);
    setEditing(null);
    setEntry(null);
    setFormError(null);
    setRestored(false);
  };
  const startNew = () => {
    if (!t) return;
    setShelf(shelve(shelf, t));
    setShelfNote(keptLine(t));
    setT(null);
    leaveForm();
    trackTool("tool_action", TOOL, { action: "new_tournament" });
  };
  const openSaved = (startedAt: number) => {
    const { list, picked } = unshelve(shelf, startedAt);
    if (!picked) return;
    setShelf(t ? shelve(list, t) : list);
    setShelfNote(null);
    setT(picked);
    leaveForm();
    trackTool("tool_action", TOOL, { action: "open_tournament" });
  };
  const removeSaved = (x: Tournament) => {
    if (!window.confirm(removeAsk(x))) return;
    setShelf(shelf.filter((y) => y.startedAt !== x.startedAt));
    setShelfNote(null);
  };

  const update = (next: Tournament | null) => {
    if (!used.current) {
      used.current = true;
      trackTool("tool_used", TOOL);
    }
    setT(next);
  };

  // With a plan: the fixtures, the table, the playoffs' teams and the winner, as the live tournament page works them out.
  const view = useMemo(() => (t && isPlanned(t) ? plannedView(t) : null), [t]);
  const standings = useMemo(() => (view ? view.res.table : t ? computeStandings(t.teams, t.matches, t.points) : []), [t, view]);
  const series = useMemo(() => (view ? view.res.series : t && t.format === "bilateral" ? seriesStatus(t.teams[0], t.teams[1], t.matches) : null), [t, view]);

  if (!hydrated) {
    return <div className="rounded-3xl border border-primary-200 bg-white p-6 shadow-soft min-h-[200px]" aria-busy="true" />;
  }

  if (!t) {
    return (
      <>
        {shelf.length > 0 && <TournamentShelf open={null} saved={shelf} note={shelfNote} onNew={startNew} onOpen={openSaved} onRemove={removeSaved} />}
        <Setup
          onStart={(nt) => {
            setShelfNote(null);
            update(nt);
          }}
        />
      </>
    );
  }

  /** The tournament names a player of the match: the result form asks for one. */
  const namesPotm = !!t.awards?.has.includes("match");
  const toForm = () => setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  const closeForm = () => {
    setDraft(null);
    setEditing(null);
    setEntry(null);
    setFormError(null);
  };
  /** A match of its own: the two teams are picked in the form. */
  const openAdd = () => {
    setEditing(null);
    setEntry(null);
    setDraft(emptyDraft(t.teams));
    setFormError(null);
    toForm();
  };
  const openEdit = (m: LocalMatch, at: Entry | null = null) => {
    setEditing(m.id);
    setEntry(at);
    setDraft({ teamA: m.teamA, teamB: m.teamB, potm: m.potm ?? "", ...scoreDraftOf(m) });
    setFormError(null);
    toForm();
  };
  /** A planned fixture: its result as typed, or a blank one for its two teams. */
  const openFixture = (r: Resolved, title: string) => {
    if (!view || !r.homeName || !r.awayName || r.home === r.away) return;
    const f = r.fixture;
    const note =
      f.stage === "final"
        ? "A tie or no result shares the title, unless you pick the winner under Result."
        : f.stage === "semi"
          ? `A tie or no result sends ${r.homeName} through, unless you pick the winner under Result.`
          : null;
    const at: Entry = { fx: f.id, title, note };
    const m = view.matchOf.get(f.id);
    if (m) return openEdit(m, at);
    setEditing(null);
    setEntry(at);
    setDraft({ teamA: r.homeName, teamB: r.awayName, potm: "", ...emptyScoreDraft() });
    setFormError(null);
    toForm();
  };
  const remove = (id: string, planned = false) => {
    if (!window.confirm(planned ? "Clear this result?" : "Delete this match?")) return;
    update({ ...t, matches: t.matches.filter((m) => m.id !== id) });
    if (editing === id) closeForm();
  };
  const reset = () => {
    if (!window.confirm("Reset the whole tournament? This clears every match.")) return;
    update(null);
    closeForm();
    setRestored(false);
  };

  const submit = () => {
    if (!draft) return;
    if (draft.teamA === draft.teamB) return setFormError("Pick two different teams.");
    const read = readScoreDraft(draft, { a: draft.teamA, b: draft.teamB });
    if ("error" in read) return setFormError(read.error);
    const potm = namesPotm ? readAwardName(draft.potm) : "";
    if (namesPotm && draft.potm.trim() && !potm) return setFormError("Type the player's name only: no phone number, email or link.");
    const m: LocalMatch = {
      id: editing ?? `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      teamA: draft.teamA,
      teamB: draft.teamB,
      ...read.ok,
      at: Date.now(),
      ...(entry?.fx != null ? { fx: entry.fx } : {}),
      ...(potm ? { potm } : {}),
    };
    const matches = editing ? t.matches.map((x) => (x.id === editing ? { ...m, at: x.at, ...(x.fx != null ? { fx: x.fx } : {}) } : x)) : [...t.matches, m];
    update({ ...t, matches });
    trackTool("tool_result_generated", TOOL, { matches: matches.length, format: t.format, ...(t.plan ? { playoffs: t.plan.playoffs } : {}) });
    closeForm();
  };

  const quota = t.points.oversPerSide;
  const format = formatOf(t.format);
  const label = view ? formatLabel(view.settings) : FORMATS.find((f) => f.value === t.format)?.label;
  const progress = view ? `${view.res.played} of ${view.res.total} match${view.res.total === 1 ? "" : "es"} played` : `${t.matches.length} match${t.matches.length === 1 ? "" : "es"}`;
  const champion = view?.res.champion ?? null;
  const championName = champion && "id" in champion ? (view!.teams.find((x) => x.id === champion.id)?.name ?? null) : null;
  // The first planned match that can be played now: its result is the one to type in next.
  const next = view && !draft ? (view.res.fixtures.find((r) => r.state !== "done" && r.homeName && r.awayName && r.home !== r.away) ?? null) : null;
  const titleOf = (r: Resolved) => (view ? fixtureTitle(r.fixture, view.tournament.fixtures, view.settings.playoffs) : "");

  return (
    <>
    <TournamentShelf open={t} saved={shelf} note={shelfNote} onNew={startNew} onOpen={openSaved} onRemove={removeSaved} />
    <div className="rounded-3xl border border-primary-200 bg-white p-4 sm:p-6 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wide text-accent-700">{label}</p>
          <h2 className="font-display text-2xl text-primary-900 truncate">{t.name || "Untitled tournament"}</h2>
          <p className="text-[12px] text-primary-400 mt-0.5">
            {progress} · win {t.points.win}, tie {t.points.tie}, no result {t.points.nr}
            {quota ? ` · ${quota} overs a side` : ""}
            {restored ? " · restored from this browser" : ""}
          </p>
        </div>
        <button type="button" onClick={reset} className="shrink-0 text-[13px] font-semibold text-primary-500 hover:text-red-600 h-9 px-2">
          Reset
        </button>
      </div>

      {champion && (
        <div className="mt-4 rounded-2xl bg-amber-300 text-amber-950 p-3.5 flex items-center gap-3" role="status">
          <Crown className="w-6 h-6 shrink-0" aria-hidden />
          <span className="min-w-0">
            <span className="block text-[12px] font-bold uppercase tracking-wide">{t.format === "bilateral" ? "Series" : "Champions"}</span>
            <span className="block text-[16px] font-bold truncate">{championName ? (t.format === "bilateral" ? `${championName} won the series` : championName) : t.format === "bilateral" ? "Series drawn" : "Title shared"}</span>
          </span>
        </div>
      )}

      {/* Series status or standings */}
      {series ? (
        <div className="mt-4 rounded-2xl bg-primary-900 text-white p-4 text-center" aria-live="polite">
          <p className="text-[11px] uppercase tracking-wide text-primary-300">Series</p>
          <p className="font-display text-2xl sm:text-3xl mt-1">{series.line}</p>
          <p className="text-[13px] text-primary-300 mt-1">{series.leader ? `${series.leader} lead${series.leader.endsWith("s") ? "" : "s"}` : t.matches.length ? "All square" : "No matches yet"}</p>
        </div>
      ) : (
        <div className="mt-4 -mx-4 sm:mx-0 overflow-x-auto scrollbar-hide" aria-live="polite">
          <table className="min-w-full text-[13px] sm:text-[14px]">
            <thead>
              <tr className="text-left text-primary-500 border-b border-primary-200">
                <th className="sticky left-0 bg-white pl-4 sm:pl-3 pr-3 py-2 font-semibold">Team</th>
                {["P", "W", "L", "T", "NR", "Pts", "NRR"].map((h) => (
                  <th key={h} className={`px-2 py-2 font-semibold text-right ${h === "Pts" ? "text-primary-900" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {standings.map((s, i) => (
                <tr key={s.team} className="border-b border-primary-100 last:border-0">
                  <td className="sticky left-0 bg-white pl-4 sm:pl-3 pr-3 py-2.5 font-semibold text-primary-900 whitespace-nowrap max-w-[150px] truncate">
                    <span className="text-primary-400 tabular mr-1.5">{i + 1}</span>
                    {s.team}
                  </td>
                  <td className="px-2 py-2.5 text-right tabular">{s.played}</td>
                  <td className="px-2 py-2.5 text-right tabular">{s.won}</td>
                  <td className="px-2 py-2.5 text-right tabular">{s.lost}</td>
                  <td className="px-2 py-2.5 text-right tabular">{s.tied}</td>
                  <td className="px-2 py-2.5 text-right tabular">{s.nr}</td>
                  <td className="px-2 py-2.5 text-right tabular font-bold text-primary-900">{s.points}</td>
                  <td className={`px-2 py-2.5 pr-4 sm:pr-3 text-right tabular ${s.nrr != null && s.nrr < 0 ? "text-red-600" : "text-accent-700"}`}>{formatNrr(s.nrr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {series && standings.length === 2 && (
        <p className="mt-2 text-[12px] text-primary-500 text-center">
          NRR: {standings.map((s) => `${s.team} ${formatNrr(s.nrr)}`).join(" · ")}
        </p>
      )}
      {view && view.res.qualify > 0 && (
        <p className="mt-2 text-[12px] text-primary-500">
          Top {view.res.qualify} go to the {qualifyWord(view.settings.playoffs, view.res.qualify)}.
        </p>
      )}

      {/* The result being typed in, or the way to the next one */}
      <div ref={formRef} className="mt-5 scroll-mt-20">
        {draft ? (
          <MatchForm
            heading={entry ? `${entry.title} · ${draft.teamA} v ${draft.teamB}` : editing ? "Edit match" : view ? "Extra match" : `Match ${t.matches.length + 1}`}
            note={entry?.note ?? null}
            teams={entry ? null : t.teams}
            draft={draft}
            setDraft={setDraft}
            quota={quota}
            potm={namesPotm}
            error={formError}
            submitLabel={editing ? "Save changes" : entry ? "Save result" : "Add match"}
            onSubmit={submit}
            onCancel={closeForm}
          />
        ) : view ? (
          next ? (
            <PrimaryButton onClick={() => openFixture(next, titleOf(next))} className="w-full h-auto min-h-12 py-2">
              <Plus className="w-4 h-4 shrink-0" aria-hidden />
              <span className="min-w-0 truncate">
                Enter result: {titleOf(next)}, {next.homeName} v {next.awayName}
              </span>
            </PrimaryButton>
          ) : null
        ) : (
          <PrimaryButton onClick={openAdd} className="w-full">
            <Plus className="w-4 h-4" aria-hidden /> Add match
          </PrimaryButton>
        )}
      </div>

      {view ? (
        <Fixtures view={view} titleOf={titleOf} onOpen={openFixture} onClear={(m, planned) => remove(m.id, planned)} onExtra={openAdd} busy={!!draft} />
      ) : (
        t.matches.length > 0 && (
          <ul className="mt-5 divide-y divide-primary-100 rounded-2xl border border-primary-200 overflow-hidden">
            {t.matches.map((m, i) => {
              const out = decideResult(m);
              return (
                <li key={m.id} className="flex items-center gap-3 px-3 py-2.5 bg-white">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] text-primary-900 truncate">
                      <span className="text-primary-400 tabular mr-1.5">{i + 1}.</span>
                      <span className={out === "a" ? "font-semibold" : ""}>{m.teamA}</span> {m.result === "nr" ? "" : `${m.a.runs}/${m.a.wickets} (${formatOvers(m.a.balls)})`}
                      <span className="text-primary-400"> v </span>
                      <span className={out === "b" ? "font-semibold" : ""}>{m.teamB}</span> {m.result === "nr" ? "" : `${m.b.runs}/${m.b.wickets} (${formatOvers(m.b.balls)})`}
                    </p>
                    <p className="text-[12px] text-primary-500 truncate">{describeResult(m, m.battedFirst)}</p>
                  </div>
                  <button type="button" onClick={() => openEdit(m)} aria-label={`Edit match ${i + 1}`} className="w-10 h-10 inline-flex items-center justify-center rounded-full text-primary-500 hover:text-primary-900 hover:bg-primary-100">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => remove(m.id)} aria-label={`Delete match ${i + 1}`} className="w-10 h-10 inline-flex items-center justify-center rounded-full text-primary-500 hover:text-red-600 hover:bg-red-50">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )
      )}

      {t.awards && <LocalAwards awards={t.awards} format={format} teams={t.teams} onChange={(awards) => update({ ...t, awards })} />}

      {/* Live tournaments: this one as a page anyone can follow (only once the server can take them). */}
      <GoLive local={t} tool={TOOL} />

      <ToolCta tool={TOOL} label={cta.label} href={cta.href} />
    </div>
    </>
  );
}

/**
 * The fixtures made for the tournament, in playing order: the league by
 * round (one list when a round is a single match), any extra matches,
 * then the playoffs. A match that can be played has "Enter result"; a
 * played one shows its result with edit and clear; a playoff still
 * waiting names its places ("1st v 2nd").
 */
function Fixtures({ view, titleOf, onOpen, onClear, onExtra, busy }: { view: PlannedView; titleOf: (r: Resolved) => string; onOpen: (r: Resolved, title: string) => void; onClear: (m: LocalMatch, planned: boolean) => void; onExtra: () => void; busy: boolean }) {
  const { res, settings, lastPlanned } = view;
  const league = res.fixtures.filter((r) => r.fixture.stage === "league" && r.fixture.id <= lastPlanned);
  const extras = res.fixtures.filter((r) => r.fixture.stage === "league" && r.fixture.id > lastPlanned);
  const playoffs = res.fixtures.filter((r) => r.fixture.stage !== "league");
  const rounds = [...new Set(league.map((r) => r.fixture.round))].sort((a, b) => a - b);
  // A series, and a league whose rounds are one match each (three teams), read better as one list.
  const byRound = settings.format !== "bilateral" && league.length > rounds.length;
  const groups: { key: string; title: string; note: string | null; items: Resolved[] }[] = byRound
    ? rounds.map((n) => ({ key: `r${n}`, title: `Round ${n}`, note: null, items: league.filter((r) => r.fixture.round === n) }))
    : league.length
      ? [{ key: "league", title: settings.format === "bilateral" ? "Matches" : "League matches", note: null, items: league }]
      : [];
  if (extras.length) groups.push({ key: "extra", title: "Extra matches", note: null, items: extras });
  if (playoffs.length) {
    const waiting = !res.leagueDone;
    groups.push({ key: "playoffs", title: playoffs.length === 1 ? "Final" : "Playoffs", note: waiting ? "The teams fill in from the table once every league match has a result." : null, items: playoffs });
  }
  return (
    <div className="mt-5 space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-bold text-primary-900">Fixtures</h3>
        <p className="text-[12px] text-primary-400">Made for you from the format</p>
      </div>
      {groups.map((g) => (
        <section key={g.key} aria-label={g.title}>
          <p className="text-[12px] font-bold uppercase tracking-wide text-primary-500">{g.title}</p>
          {g.note && <p className="mt-0.5 text-[12px] text-primary-400">{g.note}</p>}
          <ul className="mt-1.5 divide-y divide-primary-100 rounded-2xl border border-primary-200 overflow-hidden">
            {g.items.map((r) => {
              const title = titleOf(r);
              const m = view.matchOf.get(r.fixture.id) ?? null;
              // Results changed after a playoff was played can leave the same team on both sides of a later one: not playable until they are put right.
              const clash = r.home !== null && r.home === r.away;
              const ready = !!r.homeName && !!r.awayName && !clash;
              const planned = r.fixture.id <= lastPlanned;
              const won = (side: "a" | "b") => r.state === "done" && r.outcome === side;
              // Both scores, unless there was no result to score.
              const scored = r.match && r.match.result !== "nr" ? r.match : null;
              return (
                <li key={r.fixture.id} className="flex items-center gap-2 px-3 py-2.5 bg-white">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-primary-400">{title}</p>
                    {scored ? (
                      // Played: a line a side, so both scores stay whole on a narrow phone.
                      (["a", "b"] as const).map((side) => (
                        <p key={side} className="flex items-baseline gap-2 text-[14px]">
                          <span className={`min-w-0 flex-1 truncate ${won(side) ? "font-semibold text-primary-900" : "text-primary-800"}`}>{side === "a" ? r.homeLabel : r.awayLabel}</span>
                          <span className={`shrink-0 tabular ${won(side) ? "font-semibold text-primary-900" : "text-primary-700"}`}>
                            {scored[side].runs}/{scored[side].wickets} <span className="text-[12px] font-normal text-primary-400">({formatOvers(scored[side].balls)})</span>
                          </span>
                        </p>
                      ))
                    ) : (
                      <p className={`text-[14px] truncate ${ready ? "text-primary-900" : "text-primary-400 italic"}`}>
                        {r.homeLabel}
                        <span className="text-primary-400 not-italic"> v </span>
                        {r.awayLabel}
                      </p>
                    )}
                    {r.state === "done" && r.text && <p className="text-[12px] text-accent-700 truncate">{r.text}</p>}
                    {m?.potm && <p className="text-[12px] text-primary-500 truncate">Player of the match: {m.potm}</p>}
                    {clash && <p className="text-[12px] text-amber-800">The same team is on both sides. Check the results of the playoffs before this one.</p>}
                  </div>
                  {m ? (
                    <>
                      <button type="button" onClick={() => onOpen(r, title)} disabled={busy} aria-label={`Edit the result of ${title}`} className="w-10 h-10 shrink-0 inline-flex items-center justify-center rounded-full text-primary-500 hover:text-primary-900 hover:bg-primary-100 disabled:opacity-40">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => onClear(m, planned)} disabled={busy} aria-label={planned ? `Clear the result of ${title}` : `Delete ${title}`} className="w-10 h-10 shrink-0 inline-flex items-center justify-center rounded-full text-primary-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-40">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  ) : ready ? (
                    <button type="button" onClick={() => onOpen(r, title)} disabled={busy} aria-label={`Enter the result of ${title}`} className="press-tight shrink-0 h-10 px-3.5 rounded-full border border-primary-200 text-[13px] font-bold text-primary-800 hover:border-accent-500 disabled:opacity-40">
                      Enter result
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <button type="button" onClick={onExtra} disabled={busy} className="min-h-11 text-[14px] font-semibold text-accent-700 hover:underline disabled:opacity-40">
        + Add a match that is not in the fixtures
      </button>
    </div>
  );
}

/**
 * The tournament's awards on the phone: each one it gives, and for the
 * ones given at the end a name to type and the team to pick. Kept with
 * the tournament in this browser as it is typed; "Go live" carries them
 * to the live page. The player of the match is typed with each result.
 */
function LocalAwards({ awards, format, teams, onChange }: { awards: Awards; format: "league" | "bilateral" | "tri"; teams: string[]; onChange: (a: Awards) => void }) {
  const set = (k: EndAward, name: string, team: number | null) => {
    const won = { ...awards.won };
    // Kept as typed while typing; a name that is not one (a phone number, an email) is not kept.
    if (name.trim()) won[k] = { name: name.slice(0, AWARD_NAME_MAX), team };
    else delete won[k];
    onChange(Object.keys(won).length ? { has: awards.has, won } : { has: awards.has });
  };
  return (
    <section aria-labelledby="ts-awards" className="mt-6">
      <h3 id="ts-awards" className="text-[15px] font-bold text-primary-900">
        {AWARDS_COPY.heading}
      </h3>
      <ul className="mt-2 divide-y divide-primary-100 rounded-2xl border border-primary-200 overflow-hidden">
        {AWARD_KEYS.filter((k) => awards.has.includes(k)).map((k) => {
          const title = awardTitle(k, format);
          if (k === "match") {
            return (
              <li key={k} className="px-3 py-2.5 bg-white">
                <p className="text-[13px] font-semibold text-primary-800">{title}</p>
                <p className="text-[12px] text-primary-500">Type the name when you enter each result.</p>
              </li>
            );
          }
          const w = awards.won?.[k];
          return (
            <li key={k} className="px-3 py-2.5 bg-white">
              <p className="text-[13px] font-semibold text-primary-800 mb-1.5">{title}</p>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] gap-2">
                <TextInput value={w?.name ?? ""} onChange={(v) => set(k, v, w?.team ?? null)} placeholder={AWARDS_COPY.nameLabel} maxLength={AWARD_NAME_MAX} ariaLabel={`${title}: ${AWARDS_COPY.nameLabel.toLowerCase()}`} />
                <select value={w?.team ?? ""} disabled={!w} onChange={(e) => w && set(k, w.name, e.target.value ? Number(e.target.value) : null)} aria-label={`${title}: team`} className="w-full h-12 px-3 rounded-xl bg-white border border-primary-200 text-[16px] text-primary-900 disabled:text-primary-300 focus:outline-none focus:ring-2 focus:ring-accent-500/40">
                  <option value="">Team</option>
                  {teams.map((name, i) => (
                    <option key={name} value={i + 1}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** One match's result: both scores, who batted first and how it ended. teams: the names to pick the two sides from, or null when the fixture sets them. */
function MatchForm({
  heading,
  note,
  teams,
  draft,
  setDraft,
  quota,
  potm = false,
  error,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  heading: string;
  note: string | null;
  teams: string[] | null;
  draft: Draft;
  setDraft: (d: Draft) => void;
  quota: number | null | undefined;
  /** Ask for the player of the match. */
  potm?: boolean;
  error: string | null;
  submitLabel: string;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="rounded-2xl bg-primary-50 p-3 sm:p-4 space-y-3">
      <p className="font-semibold text-primary-900">{heading}</p>
      {teams && (
        <div className="grid grid-cols-2 gap-2">
          {(["teamA", "teamB"] as const).map((k) => (
            <Field key={k} label={k === "teamA" ? "Team A" : "Team B"} htmlFor={`ts-${k}`}>
              <select id={`ts-${k}`} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} className="w-full h-12 px-3 rounded-xl bg-white border border-primary-200 text-[16px] text-primary-900 focus:outline-none focus:ring-2 focus:ring-accent-500/40">
                {teams.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>
          ))}
        </div>
      )}
      {(["a", "b"] as const).map((side) => {
        const name = side === "a" ? draft.teamA : draft.teamB;
        const runsK = side === "a" ? "aRuns" : "bRuns";
        const wktsK = side === "a" ? "aWkts" : "bWkts";
        const oversK = side === "a" ? "aOvers" : "bOvers";
        const allOutK = side === "a" ? "aAllOut" : "bAllOut";
        return (
          <div key={side} className="rounded-xl bg-white border border-primary-200 p-3">
            <p className="text-[13px] font-semibold text-primary-800 mb-2 truncate">{name || `Team ${side.toUpperCase()}`}</p>
            <div className="grid grid-cols-3 gap-2">
              <NumberInput value={draft[runsK]} onChange={(v) => setDraft({ ...draft, [runsK]: v })} placeholder="Runs" ariaLabel={`${name} runs`} />
              <NumberInput value={draft[wktsK]} onChange={(v) => setDraft({ ...draft, [wktsK]: v })} placeholder="Wkts" max={10} ariaLabel={`${name} wickets`} />
              <OversInput value={draft[oversK]} onChange={(v) => setDraft({ ...draft, [oversK]: v })} placeholder="Overs" ariaLabel={`${name} overs`} />
            </div>
            {quota ? (
              <label className="mt-2 inline-flex items-center gap-2 text-[13px] text-primary-700">
                <input type="checkbox" checked={draft[allOutK]} onChange={(e) => setDraft({ ...draft, [allOutK]: e.target.checked })} className="w-4 h-4 accent-accent-500" />
                All out (counts the full {quota} overs for NRR)
              </label>
            ) : null}
          </div>
        );
      })}
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <p className="text-[13px] font-semibold text-primary-800 mb-1.5">Batted first</p>
          <Segmented
            value={draft.battedFirst}
            onChange={(v) => setDraft({ ...draft, battedFirst: v })}
            ariaLabel="Who batted first"
            options={[
              { value: "a", label: draft.teamA || "A" },
              { value: "b", label: draft.teamB || "B" },
            ]}
          />
        </div>
        <div>
          <p className="text-[13px] font-semibold text-primary-800 mb-1.5">Result</p>
          <select value={draft.result} onChange={(e) => setDraft({ ...draft, result: e.target.value as ResultChoice })} className="w-full h-12 px-3 rounded-xl bg-white border border-primary-200 text-[16px] text-primary-900 focus:outline-none focus:ring-2 focus:ring-accent-500/40" aria-label="Result">
            <option value="auto">From the scores</option>
            <option value="a">{draft.teamA || "Team A"} won</option>
            <option value="b">{draft.teamB || "Team B"} won</option>
            <option value="tie">Tie</option>
            <option value="nr">No result</option>
          </select>
        </div>
      </div>
      {potm && (
        <Field label={AWARDS_COPY.potmLabel} htmlFor="ts-potm">
          <TextInput id="ts-potm" value={draft.potm} onChange={(v) => setDraft({ ...draft, potm: v })} placeholder="Player's name" maxLength={AWARD_NAME_MAX} />
        </Field>
      )}
      {note && <p className="text-[12px] text-primary-500">{note}</p>}
      {error && <p className="text-[13px] text-red-600">{error}</p>}
      <div className="flex gap-2">
        <PrimaryButton onClick={onSubmit} className="flex-1">
          {submitLabel}
        </PrimaryButton>
        <SecondaryButton onClick={onCancel}>Cancel</SecondaryButton>
      </div>
    </div>
  );
}

/** First screen: format, name, teams, what decides the fixtures, points. */
function Setup({ onStart }: { onStart: (t: Tournament) => void }) {
  const [format, setFormat] = useState<Format>("tri");
  const [name, setName] = useState("");
  const [teams, setTeams] = useState<string[]>(["", "", ""]);
  const [legs, setLegs] = useState<Legs>(1);
  // A round robin's matches per team; null: everyone plays everyone once, whatever the number of teams becomes.
  const [each, setEach] = useState<number | null>(null);
  const [seriesLength, setSeriesLength] = useState(3);
  const [playoffs, setPlayoffs] = useState<Playoffs>("semis");
  const [triFinal, setTriFinal] = useState<boolean>(TRI_FINAL_DEFAULT);
  const [awards, setAwards] = useState<AwardKey[]>([...AWARDS_DEFAULT]);
  const [points, setPoints] = useState<PointsConfig>(DEFAULT_POINTS);
  const [showPoints, setShowPoints] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickFormat = (f: Format) => {
    setFormat(f);
    // A tri-series' times round and a round robin's are different things: going from one to the other starts at once round.
    if ((f === "tri") !== (format === "tri")) setLegs(1);
    const n = FORMATS.find((x) => x.value === f)!.teams;
    setTeams((prev) => {
      const next = prev.slice(0, f === "roundrobin" ? Math.max(n, prev.length) : n);
      while (next.length < n) next.push("");
      return next;
    });
  };

  /** The plan the choices come to for this many teams: playoffs a round robin of that size cannot have give way to the final, then to none. */
  const planFor = (count: number): Plan => {
    const asked: Playoffs = format === "tri" ? (triFinal ? "final" : "none") : format === "roundrobin" ? playoffs : "none";
    const want = format === "roundrobin" ? { ...leagueEach(count, each, legs).settings, matches: seriesLength } : { legs: legsOf({ format: formatOf(format), legs }), matches: seriesLength };
    const first = readPlan({ ...want, playoffs: asked }, format, count)!;
    return first.playoffs === asked || asked === "none" ? first : readPlan({ ...want, playoffs: "final" }, format, count)!;
  };
  // What Start would make: by the teams named so far once there are enough of them, else by the rows on screen.
  const named = teams.filter((s) => s.trim()).length;
  const rows = named >= (format === "bilateral" ? 2 : 3) ? Math.min(named, 10) : teams.length;
  const plan = planFor(rows);
  const summary = planSummary({ format: formatOf(format), legs: plan.legs, matches: plan.matches, playoffs: plan.playoffs, each: plan.each }, rows);

  const start = () => {
    const clean = teams.map((s) => s.trim()).filter(Boolean);
    const min = FORMATS.find((x) => x.value === format)!.teams;
    if (clean.length < (format === "roundrobin" ? 3 : min)) return setError(`Enter at least ${format === "roundrobin" ? 3 : min} team names.`);
    if (new Set(clean.map((s) => s.toLowerCase())).size !== clean.length) return setError("Team names must be different.");
    const kept = clean.slice(0, 10);
    onStart({ v: 1, format, name: name.trim(), teams: kept, points, matches: [], startedAt: Date.now(), plan: planFor(kept.length), ...(awards.length ? { awards: { has: awards } } : {}) });
  };

  const num = (k: keyof PointsConfig) => (v: string) => setPoints({ ...points, [k]: v === "" ? (k === "oversPerSide" ? null : 0) : Math.max(0, Math.min(99, Number(v))) });

  return (
    <div className="rounded-3xl border border-primary-200 bg-white p-4 sm:p-6 shadow-soft">
      <p className="text-[13px] font-semibold text-primary-800 mb-2">What are you running?</p>
      <div role="radiogroup" aria-label="Format" className="grid sm:grid-cols-3 gap-2">
        {FORMATS.map((f) => (
          <button key={f.value} type="button" role="radio" aria-checked={format === f.value} onClick={() => pickFormat(f.value)} className={`press-tight text-left rounded-2xl border-2 p-3 transition-colors ${format === f.value ? "border-accent-500 bg-accent-50" : "border-primary-200 bg-white hover:border-accent-400"}`}>
            <span className="block font-semibold text-primary-900 text-[15px]">{f.label}</span>
            <span className="block text-[12px] text-primary-500 mt-0.5">{f.blurb}</span>
          </button>
        ))}
      </div>

      <div className="mt-4">
        <Field label="Tournament or series name" htmlFor="ts-name">
          <TextInput id="ts-name" value={name} onChange={setName} placeholder="Sunday Box League" maxLength={48} />
        </Field>
      </div>

      <div className="mt-4">
        <p className="text-[13px] font-semibold text-primary-800 mb-1.5">Teams</p>
        <div className="space-y-2">
          {teams.map((v, i) => (
            <div key={i} className="flex gap-2">
              <TextInput value={v} onChange={(s) => setTeams(teams.map((x, j) => (j === i ? s : x)))} placeholder={`Team ${i + 1}`} maxLength={24} ariaLabel={`Team ${i + 1} name`} />
              {format === "roundrobin" && teams.length > 3 && (
                <button type="button" onClick={() => setTeams(teams.filter((_, j) => j !== i))} aria-label={`Remove team ${i + 1}`} className="w-12 h-12 shrink-0 inline-flex items-center justify-center rounded-xl text-primary-400 hover:text-red-600 hover:bg-red-50">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
        {format === "roundrobin" && teams.length < 10 && (
          <button type="button" onClick={() => setTeams([...teams, ""])} className="mt-2 text-[14px] font-semibold text-accent-700 hover:underline">
            + Add a team
          </button>
        )}
      </div>

      {/* What decides the fixtures: they are made from these, and each result is then typed in. */}
      <div className="mt-4">
        <p className="text-[13px] font-semibold text-primary-800 mb-2">Fixtures</p>
        <FixtureChoices
          id="ts"
          format={formatOf(format)}
          teams={rows}
          legs={legs}
          onLegs={setLegs}
          each={leagueEach(rows, each, legs).each}
          onEach={(k) => {
            const p = pickEach(rows, k);
            setEach(p.each);
            setLegs(p.legs);
          }}
          series={seriesLength}
          onSeries={setSeriesLength}
          playoffs={format === "roundrobin" ? playoffs : null}
          onPlayoffs={setPlayoffs}
          none
          triFinal={triFinal}
          onTriFinal={setTriFinal}
        />
        <p className="mt-2 rounded-xl bg-primary-50 px-3 py-2 text-[13px] text-primary-700" aria-live="polite">
          <span className="font-semibold text-primary-900">{summary}</span> The fixtures are made for you.
        </p>
      </div>

      <div className="mt-4">
        <AwardChoices format={formatOf(format)} value={awards} onChange={setAwards} note={AWARDS_COPY.setupLocal} />
      </div>

      <button type="button" onClick={() => setShowPoints((v) => !v)} className="mt-4 text-[14px] font-semibold text-accent-700 hover:underline">
        {showPoints ? "Hide points settings" : "Points and overs settings"}
      </button>
      {showPoints && (
        <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Field label="Win" htmlFor="ts-pw">
            <NumberInput id="ts-pw" value={String(points.win)} onChange={num("win")} max={99} />
          </Field>
          <Field label="Tie" htmlFor="ts-pt">
            <NumberInput id="ts-pt" value={String(points.tie)} onChange={num("tie")} max={99} />
          </Field>
          <Field label="No result" htmlFor="ts-pn">
            <NumberInput id="ts-pn" value={String(points.nr)} onChange={num("nr")} max={99} />
          </Field>
          <Field label="Overs a side" htmlFor="ts-ov" hint="For the all-out rule">
            <NumberInput id="ts-ov" value={points.oversPerSide == null ? "" : String(points.oversPerSide)} onChange={num("oversPerSide")} placeholder="6" max={50} />
          </Field>
        </div>
      )}

      {error && <p className="mt-3 text-[13px] text-red-600">{error}</p>}
      <PrimaryButton onClick={start} className="mt-4 w-full">
        <Trophy className="w-4 h-4" aria-hidden /> Make fixtures and start
      </PrimaryButton>
      <p className="mt-2 text-[12px] text-primary-400 text-center">Saved in this browser only. No account needed.</p>
      <StartLiveCta tool={TOOL} className="mt-4" />
    </div>
  );
}
