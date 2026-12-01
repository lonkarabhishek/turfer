"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import { useAuth } from "@/components/auth/AuthProvider";
import { cachedLiveCities, loadLiveCities, type LiveRow } from "@/components/city/liveCityList";
import { cityInfo } from "@/lib/city";
import { readyAreas, readySet } from "@/lib/ready/client";
import { READY_BANDS, READY_COPY as C, READY_LIMITS, READY_SPORTS, checkDraft, isOn, whenChoices, whenOf, type Ready, type ReadyBand, type ReadyDraft, type ReadySport, type WhenId } from "@/lib/ready/ready";

/**
 * "Ready to play?": the form behind the Games page's button
 * (lib/ready/ready.ts has the rules and the words). City, up to three
 * sports, up to three of the city's localities (from its listed turfs;
 * none is anywhere), the days and the time of day. It says who will see
 * what, and when it turns off by itself. Fetched on the first tap.
 */

const chip = (on: boolean) =>
  `press-tight inline-flex min-h-11 items-center rounded-full border px-4 text-[14px] font-semibold transition-colors focus-neon ${
    on ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800 hover:border-primary-400"
  }`;
const label = "text-[13px] font-semibold text-primary-900";
const hint = "ml-1.5 text-[12px] font-normal text-primary-500";

export function ReadySheet({
  cityId,
  today,
  start,
  onClose,
  onSaved,
}: {
  /** The city on screen, when there is one. */
  cityId: string | null;
  /** India's day when the form was opened. */
  today: string;
  /** What they set last, to fill the form. */
  start: Ready | null;
  onClose: () => void;
  onSaved: (ready: Ready) => void;
}) {
  const { getToken } = useAuth();
  const token = useRef(getToken);
  useEffect(() => {
    token.current = getToken;
  });

  const choices = useMemo(() => whenChoices(today), [today]);
  const startWhen: WhenId = (start && isOn(start, today) && whenOf(start, today)) || "today";
  const [city, setCity] = useState<string>(start?.city ?? cityId ?? "");
  const [sports, setSports] = useState<ReadySport[]>(start?.sports ?? []);
  const [areas, setAreas] = useState<string[]>(start?.areas ?? []);
  const [when, setWhen] = useState<WhenId>(startWhen);
  const [bands, setBands] = useState<ReadyBand[]>(start?.bands ?? []);
  const [cities, setCities] = useState<LiveRow[] | null>(cachedLiveCities());
  const [areaList, setAreaList] = useState<{ city: string; areas: string[] } | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    void loadLiveCities().then((l) => alive && l && setCities(l));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!city) return;
    let alive = true;
    void readyAreas(city).then((r) => alive && setAreaList({ city, areas: r?.areas ?? [] }));
    return () => {
      alive = false;
    };
  }, [city]);

  const known = areaList && areaList.city === city ? areaList.areas : null;
  const q = search.trim().toLowerCase();
  const shown = known ? (q ? known.filter((a) => a.toLowerCase().includes(q)).slice(0, 12) : [...new Set([...areas, ...known.slice(0, 10)])]) : [];
  const pick = choices.find((c) => c.id === when) ?? choices[0];

  const toggle = <T extends string>(list: T[], v: T, max: number): T[] => (list.includes(v) ? list.filter((x) => x !== v) : list.length >= max ? list : [...list, v]);

  const changeCity = (id: string) => {
    setCity(id);
    setAreas([]);
    setSearch("");
  };

  const save = async () => {
    if (busy) return;
    const draft: ReadyDraft = { city, sports, areas, from: pick.from, to: pick.to, bands };
    const problem = checkDraft(draft, today);
    if (problem) {
      setError(C.fieldProblem[problem]);
      return;
    }
    setBusy(true);
    setError("");
    const r = await readySet(() => token.current(), draft);
    setBusy(false);
    if (r.r === "ok") onSaved(r.ready);
    else if (r.r === "bad") setError(r.field ? C.fieldProblem[r.field] : C.failed);
    else if (r.r === "limit") setError(C.limit);
    else if (r.r === "off") setError(C.notYet);
    else if (r.r === "login") setError(C.signIn);
    else setError(C.failed);
  };

  const cityRows = cities ?? (city ? [{ id: city, label: cityInfo(city).label, n: 0 }] : []);

  return (
    <Sheet labelledBy="ready-sheet-h" onClose={onClose} locked={busy}>
      <div className="flex items-start justify-between gap-3">
        <h2 id="ready-sheet-h" className="text-[20px] font-bold leading-tight text-primary-900">
          {C.sheetTitle}
        </h2>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-primary-100 disabled:opacity-50">
          <X className="h-5 w-5 text-primary-700" aria-hidden />
        </button>
      </div>
      <p className="mt-1 text-[14px] leading-snug text-primary-600">{C.sheetLead}</p>

      <div className="mt-4">
        <label htmlFor="ready-city" className={label}>
          {C.city}
        </label>
        <select
          id="ready-city"
          value={city}
          onChange={(e) => changeCity(e.target.value)}
          className="mt-1.5 block h-12 w-full rounded-xl border-2 border-primary-200 bg-white px-3 text-[16px] text-primary-900 focus:border-accent-500 focus:outline-none"
        >
          {!city && <option value="">Pick a city</option>}
          {cityRows.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      <fieldset className="mt-4">
        <legend className={label}>
          {C.sports}
          <span className={hint}>{C.sportsHint}</span>
        </legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {READY_SPORTS.map((s) => (
            <button key={s.id} type="button" aria-pressed={sports.includes(s.id)} onClick={() => setSports((l) => toggle(l, s.id, READY_LIMITS.sports))} className={chip(sports.includes(s.id))}>
              {s.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-4">
        <legend className={label}>{C.when}</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {choices.map((c) => (
            <button key={c.id} type="button" aria-pressed={when === c.id} onClick={() => setWhen(c.id)} className={chip(when === c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-4">
        <legend className={label}>
          {C.bands}
          <span className={hint}>{C.bandsHint}</span>
        </legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {READY_BANDS.map((b) => (
            <button key={b.id} type="button" aria-pressed={bands.includes(b.id)} onClick={() => setBands((l) => toggle(l, b.id, READY_BANDS.length))} className={chip(bands.includes(b.id))} title={b.hint}>
              {b.label}
            </button>
          ))}
        </div>
      </fieldset>

      {city && (
        <fieldset className="mt-4">
          <legend className={label}>
            {C.areas}
            <span className={hint}>{C.areasHint}</span>
          </legend>
          {known === null ? (
            <p className="mt-2 flex items-center gap-2 text-[13px] text-primary-500" role="status">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading localities…
            </p>
          ) : known.length === 0 ? (
            <p className="mt-1.5 text-[13px] text-primary-500">{C.noAreas}</p>
          ) : (
            <>
              {known.length > 10 && (
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={C.areaSearch}
                  aria-label={C.areaSearch}
                  className="mt-1.5 block h-11 w-full rounded-full border-2 border-primary-200 bg-white px-4 text-[16px] text-primary-900 placeholder:text-primary-400 focus:border-accent-500 focus:outline-none"
                />
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                {!q && (
                  <button type="button" aria-pressed={areas.length === 0} onClick={() => setAreas([])} className={chip(areas.length === 0)}>
                    {C.anywhere}
                  </button>
                )}
                {shown.map((a) => (
                  <button key={a} type="button" aria-pressed={areas.includes(a)} onClick={() => setAreas((l) => toggle(l, a, READY_LIMITS.areas))} className={chip(areas.includes(a))}>
                    {a}
                  </button>
                ))}
                {q && shown.length === 0 && <p className="text-[13px] text-primary-500">No locality by that name.</p>}
              </div>
            </>
          )}
        </fieldset>
      )}

      <p className="mt-4 rounded-2xl bg-primary-50 px-4 py-3 text-[13px] leading-snug text-primary-700">
        {C.privacy} {C.ends(pick.to, today)}
      </p>

      {error && (
        <p role="alert" className="mt-3 text-[14px] font-medium text-red-700">
          {error}
        </p>
      )}

      <button type="button" onClick={() => void save()} disabled={busy} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary-900 text-[16px] font-semibold text-white hover:bg-primary-800 disabled:opacity-60">
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {busy ? C.saving : C.save}
      </button>
    </Sheet>
  );
}
