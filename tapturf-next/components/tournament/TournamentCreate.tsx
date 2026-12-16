"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronDown, Loader2, Plus, Radio, Trash2, Trophy } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { trackTool } from "@/lib/analytics/tools";
import { fixtureCount, makeFixtures } from "@/lib/tournament/fixtures";
import { KindPicker, useLastKind } from "@/components/tools/scorer/KindPicker";
import { DRAFT_KEY, SIGN_IN_COPY, draftSettings, readDraft, writeDraft, type Draft } from "@/lib/tournament/draft";
import { whenLabel } from "@/lib/tournament/format";
import { readCreate, readShort, teamRange } from "@/lib/tournament/payload";
import { newSecret, saveEntry } from "@/lib/tournament/store";
import { act as actAuction, readAuction } from "@/components/auction/api";
import { teamsForTournament } from "@/lib/auction/squads";
import { deskSecret } from "@/lib/auction/store";
import { DEFAULT_TOURNAMENT_POINTS, MAX_TEAMS, type Legs, type Playoffs, type Points, type Settings, type Venue } from "@/lib/tournament/types";
import { Field, NumberInput, PrimaryButton, TextInput } from "@/components/tools/inputs";
import { VisibilityChoice } from "@/components/live/VisibilityChoice";
import { LISTED_BY_DEFAULT } from "@/lib/live/visibility";
import { AWARDS_COPY, AWARDS_DEFAULT, type AwardKey } from "@/lib/tournament/awards";
import { leagueEach, pickEach, planSummary, TRI_FINAL_DEFAULT } from "@/lib/tournament/plan";
import { AwardChoices } from "./AwardChoices";
import { FixtureChoices } from "./FixtureChoices";
import { TournamentAssist } from "./TournamentAssist";
import { VenuePicker } from "./VenuePicker";
import { createTournament, errorText, signedInNow, tournamentsReady } from "./api";

const TOOL = "live_tournament";

/** What the organiser picks; League + playoffs is a league with semis or a final. */
type Kind = "league" | "playoffs" | "bilateral" | "tri";
const KINDS: { value: Kind; label: string; blurb: string }[] = [
  { value: "league", label: "League", blurb: "Everyone plays everyone; top of the table wins." },
  { value: "playoffs", label: "League + playoffs", blurb: "Then semi-finals, IPL-style playoffs or a final." },
  { value: "bilateral", label: "Bilateral series", blurb: "Two teams, a few matches." },
  { value: "tri", label: "Tri-series", blurb: "Three teams, a table, then a final for the top two." },
];
/** The auction a tournament is being made from, kept in this tab across a sign-in (sessionStorage; the code only). */
const FROM_AUCTION_KEY = "tapturf_tournament_from_auction_v1";
const OVERS = [5, 6, 8, 10, 20];
const PLACEHOLDERS = ["Titans", "Strikers", "Royals", "Kings", "Blasters", "Warriors", "Chargers", "Mavericks"];

type TeamRow = { name: string; short: string };

function teamsFor(kind: Kind, prev: TeamRow[]): TeamRow[] {
  const [lo, hi] = teamRange(kind === "playoffs" ? "league" : kind);
  const want = kind === "playoffs" ? Math.max(4, Math.min(hi, prev.length)) : Math.max(lo, Math.min(hi, prev.length));
  const next = prev.slice(0, want);
  while (next.length < want) next.push({ name: "", short: "" });
  return next;
}

/**
 * Setting up a live tournament (/tournament/new): name, format, teams,
 * overs and, folded away, the points, the venue and the dates. The
 * fixtures are made here from the format (lib/tournament/fixtures.ts) and
 * can all be changed later. Starting one takes a sign-in (the site owner,
 * 29 Nov 2026; the server refuses anyone else): someone signed out is
 * sent to sign in from the button, and what they filled in waits in this
 * tab (lib/tournament/draft.ts) and is back in the form when they return.
 * This browser still keeps the secret that lets it manage the tournament,
 * and it is kept with the account. Until the server can take tournaments
 * (the database migration), it says they are coming soon.
 */
export function TournamentCreate() {
  const router = useRouter();
  const { user, settled, login } = useAuth();
  const [ready, setReady] = useState<boolean | null>(null);
  /** Back from signing in with what was filled in before. */
  const [restored, setRestored] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Kind>("playoffs");
  const [legs, setLegs] = useState<Legs>(1);
  // A league's matches per team; null: by its legs (once, or home and away), whatever the number of teams becomes (lib/tournament/plan.ts leagueEach, pickEach).
  const [each, setEach] = useState<number | null>(null);
  const [playoffs, setPlayoffs] = useState<Exclude<Playoffs, "none">>("semis");
  const [triFinal, setTriFinal] = useState<boolean>(TRI_FINAL_DEFAULT);
  // The awards it gives: all of them unless the organiser takes one off (lib/tournament/awards.ts).
  const [awards, setAwards] = useState<AwardKey[]>([...AWARDS_DEFAULT]);
  // What kind of cricket every match is (lib/cricket/kind.ts): the scorer's own last choice to start with.
  const [cricket, setCricket] = useLastKind(null);
  const [series, setSeries] = useState(3);
  const [teams, setTeams] = useState<TeamRow[]>(() => teamsFor("playoffs", Array.from({ length: 5 }, () => ({ name: "", short: "" }))));
  const [overs, setOvers] = useState(6);
  const [points, setPoints] = useState<Points>(DEFAULT_TOURNAMENT_POINTS);
  const [venue, setVenue] = useState<Venue | null>(null);
  // Public unless the organiser says otherwise (the site owner, 30 Nov 2026: "by default keep it public").
  const [listed, setListed] = useState<boolean>(LISTED_BY_DEFAULT);
  const [starts, setStarts] = useState("");
  const [ends, setEnds] = useState("");
  const [more, setMore] = useState(false);
  /** The setup helper is reading a message: the form is held still until its answer is in. */
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    trackTool("tool_opened", TOOL, { from: "new" });
    let on = true;
    void tournamentsReady().then((r) => on && setReady(r));
    return () => {
      on = false;
    };
  }, []);

  /** A whole form put in place: one kept through a sign-in, or what the setup helper filled in. */
  const applyForm = (d: Draft) => {
    setName(d.name);
    setKind(d.kind);
    setLegs(d.legs);
    setEach(d.each ?? null);
    setPlayoffs(d.playoffs);
    setTriFinal(d.triFinal);
    if (d.awards) setAwards(d.awards);
    setSeries(d.series);
    setTeams(d.teams);
    setOvers(d.overs);
    setPoints(d.points);
    setVenue(d.venue);
    setListed(d.listed !== false);
    setStarts(d.starts);
    setEnds(d.ends);
  };

  // From a player auction's results ("Take these teams into a tournament", /tournament/new?auction=<code>):
  // its teams start the form, and once the tournament is made the auction is told which tournament it is for,
  // so the tournament's page can show the squads. The code waits in this tab across a sign-in. Declared before
  // the draft's effect below, so it still sees whether a draft is waiting: a draft is what the organiser last
  // had on screen, and wins over the auction's teams.
  const [fromAuction, setFromAuction] = useState<{ code: string; name: string; here: boolean } | null>(null);
  useEffect(() => {
    let code: string | null = null;
    let hadDraft = false;
    try {
      hadDraft = sessionStorage.getItem(DRAFT_KEY) !== null;
      code = new URLSearchParams(window.location.search).get("auction");
      if (!code) {
        // The code kept in the tab is for the sign-in round trip only: it counts while that trip's draft is waiting
        // and for half an hour, so a later, unrelated tournament made in this tab is never tied to the auction.
        const [kept, at] = (sessionStorage.getItem(FROM_AUCTION_KEY) ?? "").split(":");
        if (hadDraft && kept && Date.now() - Number(at) < 30 * 60_000) code = kept;
        else sessionStorage.removeItem(FROM_AUCTION_KEY);
      }
    } catch {
      /* storage blocked: the address alone */
    }
    if (!code || !/^[a-z0-9]{12}$/.test(code)) return;
    const from = code;
    let off = false;
    void readAuction(from).then((a) => {
      if (off || !a || a === "gone" || a.status === "removed" || a.teams.length < 2) return;
      try {
        sessionStorage.setItem(FROM_AUCTION_KEY, `${from}:${Date.now()}`);
      } catch {
        /* this visit only */
      }
      setFromAuction({ code: from, name: a.name, here: deskSecret(from) !== null });
      if (hadDraft) return;
      const rows = teamsForTournament(a);
      const k: Kind = rows.length === 2 ? "bilateral" : rows.length === 3 ? "tri" : "playoffs";
      setKind(k);
      setTeams(teamsFor(k, rows));
      setName((was) => was || a.name.slice(0, 60));
    });
    return () => {
      off = true;
    };
  }, []);

  // What was filled in before a trip to the sign-in page (this tab only, 30 minutes), put back once.
  useEffect(() => {
    let d: Draft | null = null;
    try {
      d = readDraft(sessionStorage.getItem(DRAFT_KEY), Date.now());
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* storage blocked: an empty form */
    }
    if (!d) return;
    const draft = d;
    const t = setTimeout(() => {
      // The rows as they were when they fit the format (a league and a final can be three teams); else fitted to it.
      const [lo, hi] = teamRange(draft.kind === "playoffs" ? "league" : draft.kind);
      applyForm({ ...draft, teams: draft.teams.length >= lo && draft.teams.length <= hi ? draft.teams : teamsFor(draft.kind, draft.teams) });
      setMore(!!draft.venue || !!draft.starts || !!draft.ends);
      setRestored(true);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  /** What the setup helper filled in (components/tournament/TournamentAssist.tsx); the folded part opens when it set a date or the points, so it is seen. */
  const applyAssisted = (d: Draft) => {
    if (d.starts !== starts || d.ends !== ends || d.points.win !== points.win || d.points.tie !== points.tie || d.points.nr !== points.nr || d.points.loss !== points.loss) setMore(true);
    setError(null);
    applyForm(d);
  };

  /** The form as it stands, as a draft keeps it. */
  const form = (): Draft => ({ name, kind, legs, ...(each !== null ? { each } : {}), playoffs, triFinal, series, teams, overs, points, venue, starts, ends, listed, awards, cricket });

  /** Off to sign in, with the form kept for the way back. */
  const signInFirst = () => {
    try {
      sessionStorage.setItem(DRAFT_KEY, writeDraft(form(), Date.now()));
    } catch {
      /* storage blocked: they fill it in again */
    }
    trackTool("tool_action", TOOL, { action: "sign_in_first" });
    login();
  };

  const pick = (k: Kind) => {
    setKind(k);
    setTeams((prev) => teamsFor(k, prev));
    if (k === "playoffs" && teams.length < 4) setPlayoffs("semis");
    // A tri-series' times round and a league's are different things: going from one to the other starts at once round.
    if ((k === "tri") !== (kind === "tri")) setLegs(1);
  };

  // The settings the form comes to (lib/tournament/draft.ts draftSettings: the one place that works them out, for this screen and for the setup helper's preview).
  const settings: Settings = useMemo(
    () => draftSettings({ name: "", kind, legs, ...(each !== null ? { each } : {}), playoffs, triFinal, series, teams, overs, points, venue, starts, ends, listed, awards, cricket }),
    [kind, legs, each, series, playoffs, triFinal, overs, points, venue, starts, ends, listed, awards, teams, cricket],
  );
  const counts = fixtureCount(settings, teams.length);
  // Overs that are not one of the five (the setup helper can set any from 1 to 50) are shown among them.
  const oversShown = OVERS.includes(overs) ? OVERS : [...OVERS, overs].sort((a, b) => a - b);
  const [, maxTeams] = teamRange(settings.format);
  const fixed = kind === "bilateral" || kind === "tri";

  const submit = async () => {
    setError(null);
    const secret = newSecret();
    const ids = teams.map((_, i) => i + 1);
    const body = {
      secret,
      name: name.trim(),
      settings,
      teams: teams.map((t) => ({ name: t.name.trim(), short: readShort(t.short) })),
      fixtures: makeFixtures(settings, ids),
    };
    const checked = readCreate(body);
    if ("error" in checked) return setError(errorText("bad", checked.field));
    setBusy(true);
    // Starting one takes a sign-in: asked of this device first (it waits a moment for a sign-in still being read).
    if (!(await signedInNow())) {
      setBusy(false);
      return signInFirst();
    }
    const res = await createTournament(body);
    setBusy(false);
    // The server would not take this device's sign-in (it ran out): sign in again, the form kept.
    if (res.status === 401) return signInFirst();
    if (!("code" in res.body)) return setError(errorText(res.body.error, "field" in res.body ? (res.body as { field?: string }).field : undefined));
    const { code } = res.body;
    saveEntry(code, { secret, name: checked.ok.name, at: Date.now(), ...((res.body as { kept?: boolean }).kept && user ? { acct: user.id } : {}) });
    trackTool("tool_used", TOOL, { action: "created", format: kind, teams: teams.length, matches: counts.league + counts.playoffs, ...(fromAuction ? { from: "auction" } : {}) });
    // Made from an auction's teams: the auction is told its tournament (only the device that runs the auction can), so the squads show on the tournament's page.
    if (fromAuction) {
      try {
        sessionStorage.removeItem(FROM_AUCTION_KEY);
      } catch {
        /* nothing kept */
      }
      const desk = deskSecret(fromAuction.code);
      if (desk) await actAuction(fromAuction.code, desk, { op: "link", tournament: code });
    }
    router.push(`/tournament/${code}?new=1`);
  };

  if (ready === null) return <div className="rounded-3xl border border-primary-200 bg-white p-6 shadow-soft min-h-[420px]" aria-busy="true" />;
  if (!ready) {
    return (
      <div className="rounded-3xl border border-primary-200 bg-white p-6 shadow-soft">
        <p className="text-[12px] font-bold uppercase tracking-wide text-accent-700">Coming soon</p>
        <h2 className="mt-1 text-[22px] font-bold text-primary-900 leading-tight">Live tournaments are almost here</h2>
        <p className="mt-2 text-[15px] text-primary-600">Soon you can share one link for your whole tournament: the table, the fixtures and every match scored live. Until then, run it on this phone.</p>
        <Link href="/tools/cricket-tournament-scorer" className="press-tight mt-4 inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full bg-primary-900 text-white text-[15px] font-semibold hover:bg-accent-600">
          <Trophy className="w-4 h-4" aria-hidden /> Open the Tournament Manager
        </Link>
      </div>
    );
  }

  /** Known to be signed out (never while the sign-in is still being read). */
  const signedOut = settled && !user;
  const num = (k: keyof Points) => (v: string) => setPoints({ ...points, [k]: v === "" ? 0 : Math.max(0, Math.min(99, Number(v))) });

  return (
    <form
      className="rounded-3xl border border-primary-200 bg-white p-4 sm:p-6 shadow-soft space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {restored && user && (
        <p role="status" className="rounded-2xl bg-accent-50 px-4 py-3 text-[14px] font-semibold text-primary-900">
          {SIGN_IN_COPY.back}
        </p>
      )}
      {fromAuction && (
        <p role="status" className="rounded-2xl border border-primary-200 bg-primary-50 px-4 py-3 text-[14px] text-primary-700">
          <span className="font-semibold text-primary-900">Teams from the {fromAuction.name} auction.</span>{" "}
          {fromAuction.here ? "Its squads will show on this tournament's page, and fill in the players when you score a match live." : "To carry the squads over, create this on the phone that ran the auction."}
        </p>
      )}
      <TournamentAssist form={form()} userId={user?.id ?? null} onApply={applyAssisted} onSignIn={signInFirst} onBusy={setReading} disabled={busy} />

      {/* Held still while the helper reads a message, so nothing typed meanwhile is lost to its answer. */}
      <fieldset disabled={reading} aria-busy={reading} className={`min-w-0 space-y-6 ${reading ? "opacity-60" : ""}`}>
      <Field label="Tournament name" htmlFor="tc-name">
        <TextInput id="tc-name" value={name} onChange={setName} placeholder="Sunday Box League" maxLength={60} />
      </Field>

      <div>
        <p className="text-[13px] font-semibold text-primary-800 mb-2">Format</p>
        <div role="radiogroup" aria-label="Format" className="grid grid-cols-2 gap-2">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              role="radio"
              aria-checked={kind === k.value}
              onClick={() => pick(k.value)}
              className={`press-tight text-left rounded-2xl border-2 p-3 transition-colors min-h-[84px] ${kind === k.value ? "border-accent-500 bg-accent-50" : "border-primary-200 bg-white hover:border-accent-400"}`}
            >
              <span className="block font-semibold text-primary-900 text-[15px] leading-tight">{k.label}</span>
              <span className="block text-[12px] text-primary-500 mt-1 leading-snug">{k.blurb}</span>
            </button>
          ))}
        </div>
        <div className="mt-3">
          <FixtureChoices
            id="tc"
            format={settings.format}
            teams={teams.length}
            legs={legs}
            onLegs={setLegs}
            each={leagueEach(teams.length, each, legs).each}
            onEach={(k) => {
              const p = pickEach(teams.length, k);
              setEach(p.each);
              setLegs(p.legs);
            }}
            series={series}
            onSeries={setSeries}
            playoffs={kind === "playoffs" ? (teams.length < 4 ? "final" : playoffs) : null}
            onPlayoffs={(v) => v !== "none" && setPlayoffs(v)}
            triFinal={triFinal}
            onTriFinal={setTriFinal}
          />
        </div>
      </div>

      <div>
        <div className="flex items-baseline justify-between mb-2">
          <p className="text-[13px] font-semibold text-primary-800">Teams</p>
          <p className="text-[12px] text-primary-400 tabular-nums">
            {teams.length}
            {fixed ? "" : ` of ${maxTeams}`}
          </p>
        </div>
        <ol className="space-y-2">
          {teams.map((t, i) => (
            <li key={i} className="flex gap-2 items-center">
              <span className="w-6 shrink-0 text-right text-[13px] font-bold text-primary-400 tabular-nums">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <TextInput value={t.name} onChange={(s) => setTeams(teams.map((x, j) => (j === i ? { ...x, name: s } : x)))} placeholder={PLACEHOLDERS[i] ?? `Team ${i + 1}`} maxLength={30} ariaLabel={`Team ${i + 1} name`} />
              </div>
              <input
                value={t.short}
                onChange={(e) => setTeams(teams.map((x, j) => (j === i ? { ...x, short: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4) } : x)))}
                placeholder="Code"
                aria-label={`Team ${i + 1} short code, optional`}
                autoComplete="off"
                className="w-[4.5rem] shrink-0 h-12 px-2.5 rounded-xl bg-primary-50 border border-primary-200 text-[16px] font-semibold uppercase text-primary-900 placeholder:text-primary-300 placeholder:normal-case placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:bg-white"
              />
              {!fixed && teams.length > 3 && (
                <button type="button" onClick={() => setTeams(teams.filter((_, j) => j !== i))} aria-label={`Remove team ${i + 1}`} className="w-10 h-12 shrink-0 inline-flex items-center justify-center rounded-xl text-primary-400 hover:text-red-600 hover:bg-red-50">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </li>
          ))}
        </ol>
        {!fixed && teams.length < Math.min(MAX_TEAMS, maxTeams) && (
          <button type="button" onClick={() => setTeams([...teams, { name: "", short: "" }])} className="mt-2 inline-flex items-center gap-1.5 min-h-[44px] text-[14px] font-semibold text-accent-700 hover:underline">
            <Plus className="w-4 h-4" aria-hidden /> Add a team
          </button>
        )}
      </div>

      <div>
        <p id="tc-overs" className="text-[13px] font-semibold text-primary-800 mb-1.5">
          Overs a side
        </p>
        <div role="radiogroup" aria-labelledby="tc-overs" className={`grid gap-2 ${oversShown.length === 6 ? "grid-cols-6" : "grid-cols-5"}`}>
          {oversShown.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={overs === n} aria-label={`${n} overs`} onClick={() => setOvers(n)} className={`press-tight h-12 rounded-xl border-2 text-[17px] font-bold tabular-nums ${overs === n ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800"}`}>
              {n}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[12px] text-primary-400">The live scorer starts with these; a side bowled out counts the full overs for NRR.</p>
      </div>

      <KindPicker value={cricket} onChange={setCricket} note="Every match takes it, and players' stats are kept apart by type. You can skip it." />

      <AwardChoices format={settings.format} value={awards} onChange={setAwards} note={AWARDS_COPY.setup} disabled={busy} />

      <div className="rounded-2xl bg-primary-50">
        <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="w-full flex items-center justify-between gap-3 px-4 min-h-[52px] text-left">
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold text-primary-900">Venue, dates and points</span>
            <span className="block text-[12px] text-primary-500 truncate">
              {[venue?.name, whenLabel({ format: settings.format, starts: starts || null, ends: settings.ends }), `win ${points.win}, tie ${points.tie}, no result ${points.nr}`].filter(Boolean).join(" · ")}
            </span>
          </span>
          <ChevronDown className={`w-5 h-5 text-primary-500 shrink-0 transition-transform ${more ? "rotate-180" : ""}`} aria-hidden />
        </button>
        {more && (
          <div className="px-4 pb-4 space-y-4">
            <div>
              <p className="text-[13px] font-semibold text-primary-800 mb-1.5">Venue</p>
              <VenuePicker value={venue} onChange={setVenue} />
            </div>
            <div className={kind === "tri" ? "" : "grid grid-cols-2 gap-2"}>
              <Field label={kind === "tri" ? "Date" : "Starts"} htmlFor="tc-starts">
                <input id="tc-starts" type="date" value={starts} onChange={(e) => setStarts(e.target.value)} className="w-full h-12 px-3 rounded-xl bg-white border border-primary-200 text-[16px] text-primary-900" />
              </Field>
              {kind !== "tri" && (
                <Field label="Ends" htmlFor="tc-ends">
                  <input id="tc-ends" type="date" value={ends} min={starts || undefined} onChange={(e) => setEnds(e.target.value)} className="w-full h-12 px-3 rounded-xl bg-white border border-primary-200 text-[16px] text-primary-900" />
                </Field>
              )}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(["win", "tie", "nr", "loss"] as const).map((k) => (
                <Field key={k} label={k === "nr" ? "No result" : k[0].toUpperCase() + k.slice(1)} htmlFor={`tc-p-${k}`}>
                  <NumberInput id={`tc-p-${k}`} value={String(points[k])} onChange={num(k)} max={99} />
                </Field>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Public or Private: on the Live page for anyone, or by its link only. */}
      <VisibilityChoice kind="tournament" value={listed} onChange={setListed} disabled={busy} />

      <div className="rounded-2xl border border-primary-200 p-3.5 flex items-start gap-3">
        <CalendarDays className="w-5 h-5 text-accent-600 shrink-0 mt-0.5" aria-hidden />
        <p className="text-[14px] text-primary-700">
          <span className="font-semibold text-primary-900">{planSummary(settings, teams.length)}</span> Made for you. Change, move or add any of them later.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-[14px] text-red-700 font-medium">
          {error}
        </p>
      )}
      <div>
        <PrimaryButton type="submit" disabled={busy} className="w-full h-14 px-4 text-[16px] sm:text-[17px]">
          {busy ? <Loader2 className="w-5 h-5 motion-safe:animate-spin" aria-hidden /> : <Radio className="w-5 h-5" aria-hidden />} {signedOut ? SIGN_IN_COPY.button : "Create and get the link"}
        </PrimaryButton>
        {/* Nothing while the sign-in is still being read: no line that changes under the button. */}
        {(user || settled) && <p className="mt-2 text-[12px] leading-snug text-primary-500 text-center">{signedOut ? SIGN_IN_COPY.why : SIGN_IN_COPY.kept}</p>}
      </div>
      </fieldset>
    </form>
  );
}
