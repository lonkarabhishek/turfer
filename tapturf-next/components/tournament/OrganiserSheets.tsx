"use client";

import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { LinkPlayer } from "@/components/auction/desk/players/PlayerSheet";
import { ArrowDown, ArrowUp, Eye, EyeOff, Loader2, Trash2, Unlink } from "lucide-react";
import { Sheet } from "@/components/tools/scorer/ui";
import { Field, NumberInput, OversInput, PrimaryButton, Segmented, SecondaryButton, TextInput } from "@/components/tools/inputs";
import { emptyScoreDraft, readScoreDraft, scoreDraftOf, type ScoreDraft } from "@/lib/cricket/resultForm";
import type { ResultChoice } from "@/lib/cricket/nrr";
import { AWARD_NAME_MAX, AWARDS_COPY, AWARDS_DEFAULT, awardsProblem, readAwardName, readAwards, type AwardLeaders, type Awards } from "@/lib/tournament/awards";
import { AUTO_COPY, addButton, addingLine, addsLine, autoChoices, autoPlan, choiceLabel, leagueNow, nowLine, stoppedLine } from "@/lib/tournament/autoFixtures";
import { eachOf } from "@/lib/tournament/fixtures";
import { ownOvers, withFixtureOvers } from "@/lib/tournament/overs";
import { eachNote } from "@/lib/tournament/plan";
import { OWNER_COPY, OWNER_NAME_MAX, ownerOf, readOwnerName, withOwner } from "@/lib/tournament/owners";
import { SQUAD_COPY, SQUAD_MAX, SQUAD_NAME_MAX, fitsRoom, readSquadText, squadOf, withSquad } from "@/lib/tournament/squads";
import { readShort } from "@/lib/tournament/payload";
import type { HostNote } from "@/lib/tournament/host";
import type { Resolved } from "@/lib/tournament/standings";
import { DEFAULT_TOURNAMENT_POINTS, MAX_WICKETS, type Op, type Points, type Settings, type Team, type Tournament, type Venue } from "@/lib/tournament/types";
import { VisibilityChoice } from "@/components/live/VisibilityChoice";
import { AwardsEditor } from "./AwardsEditor";
import { VenuePicker } from "./VenuePicker";

/** A change sent; resolves to an error to show, or null when it went through. */
export type Send = (op: Op) => Promise<string | null>;

const SELECT = "w-full h-12 px-3 rounded-xl bg-white border border-primary-200 text-[16px] text-primary-900 focus:outline-none focus:ring-2 focus:ring-accent-500/40";

function useSend(send: Send, onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (op: Op) => {
    setBusy(true);
    setError(null);
    const e = await send(op);
    setBusy(false);
    if (e) setError(e);
    else onDone();
  };
  return { busy, error, setError, run };
}

const Spinner = () => <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden />;
const ErrorLine = ({ error }: { error: string | null }) =>
  error ? (
    <p role="alert" className="text-[13px] font-medium text-red-700">
      {error}
    </p>
  ) : null;

/**
 * A result by hand: for a match not scored live, or to correct or
 * override one that was (a DLS call, a super over, a washout). The form is
 * the Cricket Tournament Manager's (lib/cricket/resultForm.ts). A hand
 * result always wins; clearing it brings the live scorecard's back.
 */
export function ResultSheet({ t, r, title, send, onClose }: { t: Tournament; r: Resolved; title: string; send: Send; onClose: () => void }) {
  const home = r.homeName ?? "Home";
  const away = r.awayName ?? "Away";
  const start = r.fixture.result ? scoreDraftOf(r.fixture.result) : r.match ? scoreDraftOf(r.match) : emptyScoreDraft();
  const [d, setD] = useState<ScoreDraft>(start);
  const { busy, error, setError, run } = useSend(send, onClose);
  const quota = t.settings.overs;
  const pin = r.filled ? { home: r.home, away: r.away } : {};
  // The player of the match, typed, for a tournament that names one (a match scored live has its scorecard's own unless one is typed here).
  const namesPotm = !!t.settings.awards?.has.includes("match");
  const [potm, setPotm] = useState(r.fixture.result?.potm ?? "");
  const save = () => {
    const read = readScoreDraft(d, { a: home, b: away });
    if ("error" in read) return setError(read.error);
    const named = namesPotm ? readAwardName(potm) : "";
    if (namesPotm && potm.trim() && !named) return setError("Type the player's name only: no phone number, email or link.");
    void run({ op: "result", id: r.fixture.id, result: { ...read.ok, ...(named ? { potm: named } : {}) }, ...pin });
  };
  return (
    <Sheet title={r.fixture.result ? "Edit the result" : "Enter the result"} subtitle={`${title}: ${home} v ${away}`} onClose={onClose}>
      <div className="px-4 pt-3 space-y-3">
        {r.source === "live" && !r.fixture.result && <p className="rounded-xl bg-accent-50 px-3 py-2 text-[13px] text-accent-800">Filled in from the live scorecard. Change anything that is wrong; your result then counts instead.</p>}
        {(["a", "b"] as const).map((side) => {
          const name = side === "a" ? home : away;
          const k = (x: "Runs" | "Wkts" | "Overs" | "AllOut") => `${side}${x}` as keyof ScoreDraft;
          return (
            <div key={side} className="rounded-xl bg-primary-50 p-3">
              <p className="text-[14px] font-semibold text-primary-900 mb-2 truncate">{name}</p>
              <div className="grid grid-cols-3 gap-2 mb-1 text-[11px] font-semibold text-primary-500" aria-hidden>
                <span>Runs</span>
                <span>Wickets</span>
                <span>Overs</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <NumberInput value={String(d[k("Runs")])} onChange={(v) => setD({ ...d, [k("Runs")]: v })} placeholder="Runs" ariaLabel={`${name} runs`} />
                <NumberInput value={String(d[k("Wkts")])} onChange={(v) => setD({ ...d, [k("Wkts")]: v })} placeholder="Wkts" max={MAX_WICKETS} ariaLabel={`${name} wickets`} />
                <OversInput value={String(d[k("Overs")])} onChange={(v) => setD({ ...d, [k("Overs")]: v })} placeholder="Overs" ariaLabel={`${name} overs`} />
              </div>
              {quota ? (
                <label className="mt-2 flex items-center gap-2 min-h-[36px] text-[13px] text-primary-700">
                  <input type="checkbox" checked={!!d[k("AllOut")]} onChange={(e) => setD({ ...d, [k("AllOut")]: e.target.checked })} className="w-4 h-4 accent-accent-500" />
                  All out (counts the full {quota} overs for NRR)
                </label>
              ) : null}
            </div>
          );
        })}
        <div>
          <p className="text-[13px] font-semibold text-primary-800 mb-1.5">Batted first</p>
          <Segmented value={d.battedFirst} onChange={(v) => setD({ ...d, battedFirst: v })} ariaLabel="Who batted first" options={[{ value: "a", label: home }, { value: "b", label: away }]} />
        </div>
        <Field label="Result" htmlFor="rs-result" hint="For a DLS result or a super over, pick the winner.">
          <select id="rs-result" value={d.result} onChange={(e) => setD({ ...d, result: e.target.value as ResultChoice })} className={SELECT}>
            <option value="auto">From the scores</option>
            <option value="a">{home} won</option>
            <option value="b">{away} won</option>
            <option value="tie">Tie</option>
            <option value="nr">No result</option>
          </select>
        </Field>
        {namesPotm && (
          <Field label={AWARDS_COPY.potmLabel} htmlFor="rs-potm">
            <TextInput id="rs-potm" value={potm} onChange={setPotm} placeholder="Player's name" maxLength={AWARD_NAME_MAX} />
          </Field>
        )}
        <ErrorLine error={error} />
        <PrimaryButton onClick={save} disabled={busy} className="w-full">
          {busy && <Spinner />} Save result
        </PrimaryButton>
        {r.fixture.result && (
          <SecondaryButton onClick={() => void run({ op: "result", id: r.fixture.id, result: null })} disabled={busy} className="w-full">
            {r.fixture.live ? "Use the live scorecard's result" : "Clear the result"}
          </SecondaryButton>
        )}
      </div>
    </Sheet>
  );
}

/**
 * Change a fixture (its teams, day and time), move it up or down
 * the list, unlink its live scorecard, or take it out (it stays out of the
 * table and the list; the database only marks it). With no fixture, a new
 * league match at the end.
 */
export function FixtureSheet({ t, r, order, title, send, onClose }: { t: Tournament; r: Resolved | null; order: number[]; title: string; send: Send; onClose: () => void }) {
  const f = r?.fixture ?? null;
  const playoff = !!f && f.stage !== "league";
  const lastRound = t.fixtures.filter((x) => x.stage === "league").reduce((m, x) => Math.max(m, x.round), 1);
  const [home, setHome] = useState<string>(f?.home != null ? String(f.home) : playoff ? "" : String(t.teams[0]?.id ?? ""));
  const [away, setAway] = useState<string>(f?.away != null ? String(f.away) : playoff ? "" : String(t.teams[1]?.id ?? ""));
  // Nobody is shown or asked a round any more (the site owner, 10 Dec 2026: "Remove the round system"); a fixture keeps the one it has, and a new one takes the last.
  const round = f?.round ?? lastRound;
  const [day, setDay] = useState(f?.day ?? "");
  const [time, setTime] = useState(f?.time ?? "");
  // This match's own overs; empty is the tournament's (lib/tournament/overs.ts).
  const [overs, setOvers] = useState(f && ownOvers(t.settings, f.id) ? String(ownOvers(t.settings, f.id)) : "");
  const { busy, error, setError, run } = useSend(send, onClose);
  const id = (s: string) => (s ? Number(s) : null);

  const save = () => {
    const h = id(home);
    const a = id(away);
    if (!playoff && (h === null || a === null)) return setError("Pick both teams.");
    if (h !== null && h === a) return setError("Pick two different teams.");
    const n = round;
    if (f && f.result && (h !== f.home || a !== f.away)) {
      if (!window.confirm("This match has a result. Change its teams anyway? The result stays with the new teams.")) return;
    }
    const when = { day: day || null, time: time || null };
    if (!f) return void run({ op: "fixture_add", stage: "league", slot: null, round: n, home: h, away: a, ...when });
    // Its own overs changed: the settings first (they hold them), then the match itself.
    const want = overs === "" ? null : Math.max(1, Math.min(50, Math.round(Number(overs)) || 1));
    const next = (want === t.settings.overs ? null : want) !== ownOvers(t.settings, f.id) ? withFixtureOvers(t.settings, f.id, want) : undefined;
    if (next === null) return setError("That is too many matches with overs of their own. Change the tournament's overs under Settings.");
    void (async () => {
      if (next) {
        const e = await send({ op: "settings", name: t.name, settings: next });
        if (e) return setError(e);
      }
      await run({ op: "fixture_edit", id: f.id, round: n, home: h, away: a, ...when });
    })();
  };
  const move = (dir: -1 | 1) => {
    if (!f) return;
    const i = order.indexOf(f.id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    void run({ op: "fixture_order", ids: next });
  };
  const teamOptions = (none: string) => (
    <>
      {playoff && <option value="">{none}</option>}
      {t.teams.map((x) => (
        <option key={x.id} value={x.id}>
          {x.name}
        </option>
      ))}
    </>
  );
  const at = f ? order.indexOf(f.id) : -1;
  return (
    <Sheet title={f ? `Edit ${title}` : "Add a match"} subtitle={r && f ? `${r.homeLabel} v ${r.awayLabel}` : "A league match, at the end of the list."} onClose={onClose}>
      <div className="px-4 pt-3 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <Field label={playoff ? "First" : "Team A"} htmlFor="fs-home">
            <select id="fs-home" value={home} onChange={(e) => setHome(e.target.value)} className={SELECT}>
              {teamOptions(r?.homeLabel && !f?.home ? `${r.homeLabel} (from the table)` : "From the table")}
            </select>
          </Field>
          <Field label={playoff ? "Second" : "Team B"} htmlFor="fs-away">
            <select id="fs-away" value={away} onChange={(e) => setAway(e.target.value)} className={SELECT}>
              {teamOptions(r?.awayLabel && !f?.away ? `${r.awayLabel} (from the table)` : "From the table")}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Day" htmlFor="fs-day">
            <input id="fs-day" type="date" value={day} onChange={(e) => setDay(e.target.value)} className={`${SELECT} px-2`} />
          </Field>
          <Field label="Time" htmlFor="fs-time">
            <input id="fs-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={`${SELECT} px-2`} />
          </Field>
        </div>
        {f && (
          <Field label="Overs a side for this match" htmlFor="fs-overs" hint={`Leave empty for the tournament's${t.settings.overs ? ` ${t.settings.overs}` : ""}. Score live opens with this.`}>
            <NumberInput id="fs-overs" value={overs} onChange={setOvers} min={1} max={50} placeholder={t.settings.overs ? String(t.settings.overs) : ""} />
          </Field>
        )}
        <ErrorLine error={error} />
        <PrimaryButton onClick={save} disabled={busy} className="w-full">
          {busy && <Spinner />} {f ? "Save" : "Add the match"}
        </PrimaryButton>
        {f && (
          <div className="pt-2 border-t border-primary-100 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <SecondaryButton onClick={() => move(-1)} disabled={busy || at <= 0}>
                <ArrowUp className="w-4 h-4" aria-hidden /> Move up
              </SecondaryButton>
              <SecondaryButton onClick={() => move(1)} disabled={busy || at < 0 || at >= order.length - 1}>
                <ArrowDown className="w-4 h-4" aria-hidden /> Move down
              </SecondaryButton>
            </div>
            {f.live && (
              <SecondaryButton onClick={() => window.confirm("Unlink the live scorecard from this match? Its score stops showing here.") && void run({ op: "live_unlink", id: f.id })} disabled={busy} className="w-full">
                <Unlink className="w-4 h-4" aria-hidden /> Unlink the live scorecard
              </SecondaryButton>
            )}
            <button
              type="button"
              onClick={() => window.confirm(`Take ${title} out of the tournament?${f.result || f.liveResult ? " Its result stops counting." : ""}`) && void run({ op: "fixture_remove", id: f.id })}
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-1.5 h-11 rounded-full text-[14px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40"
            >
              <Trash2 className="w-4 h-4" aria-hidden /> Take this match out
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}

/**
 * "Add matches automatically" (lib/tournament/autoFixtures.ts has the rules
 * and every word; the site owner, 7 Dec 2026: "it should ask how many
 * matches per side for leagues, and based on that we should be able to make
 * the fixtures"): the organiser picks the league matches each team should
 * have, sees how many that adds, and the missing matches are sent one
 * change at a time, with the count as it goes. What was planned is fixed
 * when Add is tapped, so the page taking each new match as it lands does
 * not change the plan under it. Nothing is ever taken out.
 */
export function AutoFixturesSheet({ t, send, onClose }: { t: Tournament; send: Send; onClose: () => void }) {
  const choices = autoChoices(t);
  const now = leagueNow(t);
  const teamName = (id: number) => t.teams.find((x) => x.id === id)?.name ?? "Team";
  // Start on what the settings say each team plays, or the first number that adds something.
  const [each, setEach] = useState<number>(() => {
    const set = eachOf(t.settings, t.teams.length);
    return choices.find((k) => k > now.min) ?? (choices.includes(set) ? set : (choices[choices.length - 1] ?? 0));
  });
  const [run, setRun] = useState<{ done: number; of: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const plan = autoPlan(t, each);
  const busy = run !== null;

  const add = async () => {
    if (!plan || plan.over || plan.ops.length === 0) return;
    const ops = plan.ops;
    const of = plan.adds.length;
    setError(null);
    setRun({ done: 0, of });
    let done = 0;
    for (const op of ops) {
      const e = await send(op);
      if (e) {
        setRun(null);
        return setError(stoppedLine(Math.min(done, of), of, e));
      }
      done += 1;
      setRun({ done: Math.min(done, of), of });
    }
    setRun(null);
    onClose();
  };

  return (
    <Sheet title={AUTO_COPY.title} subtitle={nowLine(now)} onClose={busy ? undefined : onClose}>
      <div className="px-4 pt-3 space-y-3" data-auto-fixtures="">
        <Field label={AUTO_COPY.label} htmlFor="af-each" hint={eachNote(t.teams.length) ?? undefined}>
          <select id="af-each" value={each} onChange={(e) => (setEach(Number(e.target.value)), setError(null))} disabled={busy} className={SELECT}>
            {choices.map((k) => (
              <option key={k} value={k}>
                {choiceLabel(t.teams.length, k)}
              </option>
            ))}
          </select>
        </Field>
        {plan && (
          <div className="rounded-2xl bg-primary-50 px-3.5 py-3 text-[14px] leading-snug text-primary-700" role="status">
            {plan.over ? (
              <p>{AUTO_COPY.over}</p>
            ) : plan.adds.length === 0 ? (
              <p>{AUTO_COPY.none}</p>
            ) : (
              <>
                <p className="font-semibold text-primary-900">{addsLine(plan)}</p>
                <ul className="mt-1.5 space-y-0.5 text-[13px] text-primary-600">
                  {plan.adds.slice(0, 6).map((a, i) => (
                    <li key={i}>
                      {teamName(a.home)} v {teamName(a.away)}
                    </li>
                  ))}
                  {plan.adds.length > 6 && <li>and {plan.adds.length - 6} more</li>}
                </ul>
                <p className="mt-2 text-[13px] text-primary-500">
                  {AUTO_COPY.keeps} {AUTO_COPY.after}
                </p>
              </>
            )}
          </div>
        )}
        <ErrorLine error={error} />
        <PrimaryButton onClick={() => void add()} disabled={busy || !plan || plan.over || plan.adds.length === 0} className="w-full">
          {busy ? (
            <>
              <Spinner /> {addingLine(run.done, run.of)}
            </>
          ) : (
            addButton(plan && !plan.over ? plan.adds.length : 0)
          )}
        </PrimaryButton>
      </div>
    </Sheet>
  );
}

/**
 * The tournament's awards: which ones it gives, and the winner of each
 * once the organiser names them (a name and, if they like, the team). For
 * matches scored live the scorecards' leader is offered with one tap; the
 * name saved is always the organiser's own choice. Kept in the
 * tournament's settings (lib/tournament/awards.ts), so it is one settings
 * change like any other.
 */
export function AwardsSheet({ t, leaders, send, onClose }: { t: Tournament; leaders: AwardLeaders; send: Send; onClose: () => void }) {
  const [draft, setDraft] = useState<Awards>(t.settings.awards ?? { has: [...AWARDS_DEFAULT] });
  const { busy, error, setError, run } = useSend(send, onClose);
  const save = () => {
    const problem = awardsProblem(draft, t.settings.format);
    if (problem) return setError(problem);
    const awards = readAwards(draft, t.teams.length);
    const { awards: _was, ...rest } = t.settings;
    void _was;
    void run({ op: "settings", name: t.name, settings: awards ? { ...rest, awards } : rest });
  };
  return (
    <Sheet title="Awards" subtitle="Shown on the tournament's page" onClose={onClose}>
      <div className="px-4 pt-3 space-y-4">
        <AwardsEditor
          value={draft}
          onChange={setDraft}
          format={t.settings.format}
          teams={t.teams}
          leaders={leaders}
          disabled={busy}
          idPrefix="aw"
          matchNote="A match scored live shows its scorecard's own. For any match, you can type one when you enter its result."
        />
        <ErrorLine error={error} />
        <PrimaryButton onClick={save} disabled={busy} className="w-full">
          {busy && <Spinner />} Save awards
        </PrimaryButton>
      </div>
    </Sheet>
  );
}

/** The tournament's name, overs, points, venue and dates. The format and teams stay as made (teams can be renamed). */
export function SettingsSheet({ t, send, onClose }: { t: Tournament; send: Send; onClose: () => void }) {
  const [name, setName] = useState(t.name);
  const [overs, setOvers] = useState(t.settings.overs == null ? "" : String(t.settings.overs));
  const [points, setPoints] = useState<Points>(t.settings.points ?? DEFAULT_TOURNAMENT_POINTS);
  const [venue, setVenue] = useState<Venue | null>(t.settings.venue);
  const [starts, setStarts] = useState(t.settings.starts ?? "");
  const [ends, setEnds] = useState(t.settings.ends ?? "");
  // Public or Private. Undefined: started before the Live page and never chosen (public), which a save leaves as it is.
  const [listed, setListed] = useState<boolean | undefined>(t.settings.listed);
  // A tri-series has a date, not a start and an end (unless it was already given an end on another day).
  const oneDate = t.settings.format === "tri" && (!t.settings.ends || t.settings.ends === t.settings.starts);
  const { busy, error, setError, run } = useSend(send, onClose);
  const save = () => {
    if (!name.trim()) return setError("Give the tournament a name.");
    const o = overs === "" ? null : Math.max(1, Math.min(50, Number(overs)));
    const settings: Settings = { ...t.settings, overs: o, points, venue, starts: starts || null, ends: !oneDate && ends && (!starts || ends >= starts) ? ends : null, ...(listed === undefined ? {} : { listed }) };
    void run({ op: "settings", name: name.trim(), settings });
  };
  const num = (k: keyof Points) => (v: string) => setPoints({ ...points, [k]: v === "" ? 0 : Math.max(0, Math.min(99, Number(v))) });
  return (
    <Sheet title="Tournament settings" onClose={onClose}>
      <div className="px-4 pt-3 space-y-3">
        <Field label="Name" htmlFor="ss-name">
          <TextInput id="ss-name" value={name} onChange={setName} maxLength={60} />
        </Field>
        <Field label="Overs a side" htmlFor="ss-overs" hint="Blank: NRR uses the overs faced, even when a side is bowled out.">
          <NumberInput id="ss-overs" value={overs} onChange={setOvers} max={50} />
        </Field>
        <div className="grid grid-cols-4 gap-2">
          {(["win", "tie", "nr", "loss"] as const).map((k) => (
            <Field key={k} label={k === "nr" ? "No result" : k[0].toUpperCase() + k.slice(1)} htmlFor={`ss-p-${k}`}>
              <NumberInput id={`ss-p-${k}`} value={String(points[k])} onChange={num(k)} max={99} />
            </Field>
          ))}
        </div>
        <div>
          <p className="text-[13px] font-semibold text-primary-800 mb-1.5">Venue</p>
          <VenuePicker value={venue} onChange={setVenue} />
        </div>
        <div className={oneDate ? "" : "grid grid-cols-2 gap-2"}>
          <Field label={oneDate ? "Date" : "Starts"} htmlFor="ss-starts">
            <input id="ss-starts" type="date" value={starts} onChange={(e) => setStarts(e.target.value)} className={SELECT} />
          </Field>
          {!oneDate && (
            <Field label="Ends" htmlFor="ss-ends">
              <input id="ss-ends" type="date" value={ends} min={starts || undefined} onChange={(e) => setEnds(e.target.value)} className={SELECT} />
            </Field>
          )}
        </div>
        <VisibilityChoice kind="tournament" value={listed} onChange={setListed} disabled={busy} />
        <ErrorLine error={error} />
        <PrimaryButton onClick={save} disabled={busy} className="w-full">
          {busy && <Spinner />} Save settings
        </PrimaryButton>
      </div>
    </Sheet>
  );
}

/** Rename a team, or give it a short code. Its results stay with it. */
export function TeamSheet({ t, team, send, onClose }: { t: Tournament; team: Team; send: Send; onClose: () => void }) {
  const [name, setName] = useState(team.name);
  const [short, setShort] = useState(team.short ?? "");
  // The team's owner, and whether the owner also plays (lib/tournament/owners.ts): kept in the settings.
  const ownerWas = ownerOf(t.settings, team.id);
  const [owner, setOwner] = useState(ownerWas?.name ?? "");
  const [plays, setPlays] = useState(ownerWas?.plays ?? false);
  // The owner's TapTurf profile, picked from search (only people who let others find them show up).
  const [tag, setTag] = useState<string | null>(ownerWas?.u ?? null);
  const tagId = useId();
  // The team's players, one per line (lib/tournament/squads.ts): kept in the settings too.
  const squadWas = squadOf(t.settings, team.id);
  const [squad, setSquad] = useState(squadWas.join("\n"));
  const typed = readSquadText(squad);
  const { busy, error, setError, run } = useSend(send, onClose);
  const save = () => {
    if (!name.trim()) return setError("A team needs a name.");
    const ownerName = readOwnerName(owner);
    if (owner.trim() && !ownerName) return setError(OWNER_COPY.badName);
    if ((plays || tag) && !ownerName) return setError(OWNER_COPY.needsName);
    if ("error" in typed) return setError(typed.error);
    const players = typed.ok;
    const ownerChanged = (ownerWas?.name ?? "") !== ownerName || (ownerWas?.plays ?? false) !== (ownerName ? plays : false) || (ownerWas?.u ?? null) !== (ownerName ? tag : null);
    const squadChanged = players.join("\n") !== squadWas.join("\n");
    const changed = ownerChanged || squadChanged;
    const next = withSquad(withOwner(t.settings, team.id, ownerName ? { name: ownerName, plays, ...(tag ? { u: tag } : {}) } : null), team.id, players);
    if (squadChanged && players.length > 0 && !fitsRoom(next)) return setError(SQUAD_COPY.noRoom);
    void (async () => {
      // The owner and the players first (the settings hold them), then the team's own name and code.
      if (changed) {
        const e = await send({ op: "settings", name: t.name, settings: next });
        if (e) return setError(e);
      }
      await run({ op: "team", id: team.id, name: name.trim(), short: readShort(short) });
    })();
  };
  return (
    <Sheet title={`Edit ${team.name}`} subtitle="Its results and place in the table stay with it." onClose={onClose}>
      <div className="px-4 pt-3 space-y-3">
        <div className="grid grid-cols-[1fr_5.5rem] gap-2">
          <Field label="Name" htmlFor="ts-name">
            <TextInput id="ts-name" value={name} onChange={setName} maxLength={30} />
          </Field>
          <Field label="Code" htmlFor="ts-short">
            <TextInput id="ts-short" value={short} onChange={(v) => setShort(v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4))} maxLength={4} />
          </Field>
        </div>
        <Field label={`${OWNER_COPY.label} (${OWNER_COPY.optional})`} htmlFor="ts-owner">
          <TextInput id="ts-owner" value={owner} onChange={setOwner} maxLength={OWNER_NAME_MAX} />
        </Field>
        <div data-owner-tag="">
          <LinkPlayer
            uid={tagId}
            username={tag}
            label="Tag the owner's TapTurf profile"
            hint="Their profile is linked from this team on the tournament's page, while it is public. Only people who let others find them show up."
            onPick={(hit) => {
              setTag(hit.u);
              setError(null);
              if (!owner.trim()) setOwner(hit.name.slice(0, OWNER_NAME_MAX));
            }}
            onClear={() => setTag(null)}
          />
        </div>
        <label data-owner-plays-toggle="" className="flex min-h-[48px] cursor-pointer items-start gap-3 rounded-xl border border-primary-200 px-3 py-2.5">
          <input type="checkbox" checked={plays} onChange={(e) => (setPlays(e.target.checked), setError(null))} className="mt-0.5 h-5 w-5 shrink-0 accent-accent-600" />
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold text-primary-900">{OWNER_COPY.toggle}</span>
            <span className="block text-[12px] leading-snug text-primary-500">{OWNER_COPY.toggleSub}</span>
          </span>
        </label>
        <div data-team-players="">
          <Field label={`${SQUAD_COPY.label} (${SQUAD_COPY.optional})`} htmlFor="ts-players" hint={`${SQUAD_COPY.hint} ${"ok" in typed && typed.ok.length > 0 ? `${SQUAD_COPY.count(typed.ok.length)} so far.` : ""}`.trim()}>
            <textarea
              id="ts-players"
              value={squad}
              onChange={(e) => (setSquad(e.target.value.slice(0, SQUAD_MAX * (SQUAD_NAME_MAX + 6))), setError(null))}
              rows={6}
              autoCapitalize="words"
              autoComplete="off"
              spellCheck={false}
              placeholder={SQUAD_COPY.placeholder}
              className="w-full rounded-xl border border-primary-200 bg-primary-50 px-3.5 py-2.5 text-[16px] text-primary-900 placeholder:text-primary-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent-500/40"
            />
          </Field>
          <p className="mt-1 text-[12px] leading-snug text-primary-500">{SQUAD_COPY.note}</p>
        </div>
        <ErrorLine error={error} />
        <PrimaryButton onClick={save} disabled={busy} className="w-full">
          {busy && <Spinner />} Save
        </PrimaryButton>
      </div>
    </Sheet>
  );
}

/** A row in the organiser's panel: icon, words, and what tapping it does. */
export function ManageRow({ icon, title, sub, onClick, tone = "default" }: { icon: ReactNode; title: string; sub?: string; onClick: () => void; tone?: "default" | "danger" }) {
  return (
    <button type="button" onClick={onClick} className="press-tight w-full flex items-center gap-3 px-4 py-3 min-h-[60px] text-left hover:bg-primary-50">
      <span className={`grid place-items-center w-10 h-10 shrink-0 rounded-xl ${tone === "danger" ? "bg-red-50 text-red-600" : "bg-accent-50 text-accent-700"}`}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[15px] font-semibold ${tone === "danger" ? "text-red-700" : "text-primary-900"}`}>{title}</span>
        {sub && <span className="block text-[13px] text-primary-500 truncate">{sub}</span>}
      </span>
    </button>
  );
}

/**
 * The organiser's one line about their name on the page (the words are
 * lib/tournament/host.ts hostNote): that it shows because their profile
 * is public, with the way to the switch, or that the page names nobody.
 * Nothing is set here. No line when the page could not ask who started it.
 */
export function HostLine({ note, named }: { note: HostNote | null; named: boolean }) {
  if (!note) return null;
  const Icon = named ? Eye : EyeOff;
  return (
    <div data-host-note className="mt-2 rounded-2xl bg-primary-50 px-4 py-3 flex items-start gap-3">
      <Icon className="w-5 h-5 text-accent-600 shrink-0 mt-0.5" aria-hidden />
      <p className="text-[13px] text-primary-700">
        {note.text}
        {note.link && (
          <>
            {" "}
            <Link href={note.link.href} className="font-semibold text-accent-700 underline">
              {note.link.label}
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
