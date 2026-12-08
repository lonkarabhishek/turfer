"use client";

import { useId, useRef, useState } from "react";
import { Camera, Loader2, X } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import { useAuth } from "@/components/auth/AuthProvider";
import { readMyShots, saveMyImport } from "@/lib/stats/client";
import { IMPORT_COPY, IMPORT_FIELDS, draftOf, numbersOfDraft, readCricheroesLink, type ImportDraft, type ImportMethod, type Imported, type ImportedNumbers } from "@/lib/stats/imported";
import { SHOTS_MAX } from "@/lib/stats/importRoutes";
import { screenshotFile } from "./screenshotFile";

const GROUPS = ["Batting", "Bowling", "Fielding"] as const;
const FIELD = "block w-full min-h-[44px] rounded-xl border border-primary-300 bg-white px-3 text-[16px] text-primary-900 tabular-nums focus-neon";
const LABEL = "mb-1 block text-[13px] font-medium text-primary-600";

/**
 * Add or change the player's self-declared CricHeroes numbers
 * (lib/stats/imported.ts). Two ways in, one form: screenshots of their
 * own Stats screen are read into the form as a first draft (nothing is
 * saved by that, and no picture is kept), or they type. Either way they
 * check the numbers, may paste their CricHeroes profile link, tick that
 * the numbers are their own, and save. Fetched on the first tap.
 */
export function ImportSheet({ userId, current, onClose }: { userId: string; current: Imported | null; onClose: (saved: boolean) => void }) {
  const { getToken } = useAuth();
  const uid = useId();
  const pick = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<ImportDraft>(() => (current ? draftOf(current.n) : { m: "", hsno: false }));
  const [link, setLink] = useState(current?.link ?? "");
  const [method, setMethod] = useState<ImportMethod>(current?.method ?? "typed");
  const [shots, setShots] = useState<{ media: "image/jpeg"; data: string; url: string }[]>([]);
  const [reading, setReading] = useState(false);
  const [shotNote, setShotNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [agree, setAgree] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = reading || saving;

  const set = (key: keyof ImportDraft, value: string) => setDraft((d) => ({ ...d, [key]: value }));

  async function addFiles(files: FileList | null) {
    if (!files) return;
    setShotNote(null);
    const next = [...shots];
    for (const f of Array.from(files)) {
      if (next.length >= SHOTS_MAX) break;
      const small = await screenshotFile(f);
      if (small) next.push(small);
    }
    setShots(next);
    if (pick.current) pick.current.value = "";
  }

  async function read() {
    if (shots.length === 0 || reading) return;
    setReading(true);
    setShotNote(null);
    const out = await readMyShots(getToken, shots.map((s) => ({ media: s.media, data: s.data })));
    setReading(false);
    if ("numbers" in out) {
      // What was read goes over what was typed; what was not read stays as it was (draftOf sets only what is given).
      const read = out.numbers;
      const got = draftOf({ ...blank(), ...read, m: read.m ?? 0 });
      setDraft((d) => ({ ...d, ...got, m: read.m ? got.m : d.m, hsno: read.hs != null ? read.hsno : d.hsno }));
      setMethod("screenshot");
      return setShotNote({ tone: "ok", text: IMPORT_COPY.shotDone });
    }
    const text = out.error === "limit" ? IMPORT_COPY.shotLimit : out.error === "nothing" || out.error === "unreadable" || out.error === "bad" ? IMPORT_COPY.shotNothing : IMPORT_COPY.shotDown;
    setShotNote({ tone: "bad", text });
  }

  async function save() {
    if (saving) return;
    setError(null);
    const n = numbersOfDraft(draft);
    if ("error" in n) return setError(n.error);
    const pasted = link.trim();
    if (pasted && !readCricheroesLink(pasted)) return setError(IMPORT_COPY.linkBad);
    if (!agree) return setError(IMPORT_COPY.agreeNeeded);
    setSaving(true);
    const out = await saveMyImport(userId, getToken, pasted, n.ok, method);
    setSaving(false);
    if ("ok" in out) return onClose(true);
    setError(out.error === "limit" ? IMPORT_COPY.limit : out.error === "link" ? IMPORT_COPY.linkBad : out.error === "bad" && "message" in out && out.message ? out.message : out.error === "unavailable" ? IMPORT_COPY.unavailable : IMPORT_COPY.failed);
  }

  return (
    <Sheet labelledBy={`${uid}-h`} onClose={() => onClose(false)} locked={busy}>
      <div className="flex items-start justify-between gap-3">
        <h2 id={`${uid}-h`} className="text-[20px] font-bold leading-tight text-primary-900">
          {IMPORT_COPY.sheetTitle}
        </h2>
        <button type="button" onClick={() => onClose(false)} disabled={busy} aria-label="Close" className="-mr-2 -mt-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-primary-100 disabled:opacity-50">
          <X className="h-5 w-5 text-primary-700" aria-hidden />
        </button>
      </div>
      <p className="mt-1 text-[14px] leading-snug text-primary-600">{IMPORT_COPY.sheetIntro}</p>

      {/* ─── From a screenshot ─── */}
      <section className="mt-4 rounded-2xl bg-primary-50 px-4 py-4">
        <h3 className="text-[15px] font-semibold text-primary-900">{IMPORT_COPY.shotTitle}</h3>
        <p className="mt-0.5 text-[13px] leading-snug text-primary-600">{IMPORT_COPY.shotLine}</p>
        <input ref={pick} type="file" accept="image/*" multiple className="sr-only" id={`${uid}-file`} onChange={(e) => void addFiles(e.target.files)} disabled={busy} />
        {shots.length > 0 && (
          <ul className="mt-3 flex gap-2" aria-label="Your screenshots">
            {shots.map((s, i) => (
              <li key={s.url.slice(-24) + i} className="relative">
                {/* A picture this browser just made, shown from memory: nothing to load. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.url} alt={`Screenshot ${i + 1}`} className="h-20 w-14 rounded-lg border border-primary-200 object-cover object-top" />
                <button
                  type="button"
                  onClick={() => setShots((all) => all.filter((_, j) => j !== i))}
                  disabled={busy}
                  aria-label={`Take screenshot ${i + 1} out`}
                  className="absolute -right-2 -top-2 grid size-7 cursor-pointer place-items-center rounded-full bg-primary-900 text-white disabled:opacity-50"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {shots.length < SHOTS_MAX && (
            <label htmlFor={`${uid}-file`} className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-primary-300 bg-white px-4 text-[14px] font-semibold text-primary-900 hover:border-primary-500 focus-within:ring-2 focus-within:ring-accent-500 ${busy ? "pointer-events-none opacity-50" : ""}`}>
              <Camera className="h-4 w-4" aria-hidden />
              {IMPORT_COPY.shotPick}
            </label>
          )}
          {shots.length > 0 && (
            <button type="button" onClick={() => void read()} disabled={busy} className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-primary-900 px-4 text-[14px] font-semibold text-white disabled:cursor-default disabled:opacity-60">
              {reading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {reading ? IMPORT_COPY.shotReading : IMPORT_COPY.shotRead}
            </button>
          )}
        </div>
        {shotNote && (
          <p role={shotNote.tone === "bad" ? "alert" : "status"} className={`mt-2 text-[13px] font-medium leading-snug ${shotNote.tone === "bad" ? "text-red-700" : "text-accent-700"}`}>
            {shotNote.text}
          </p>
        )}
        <p className="mt-2 text-[12px] leading-snug text-primary-500">{IMPORT_COPY.shotPrivacy}</p>
      </section>

      {/* ─── The numbers ─── */}
      <section className="mt-5">
        <h3 className="text-[15px] font-semibold text-primary-900">{IMPORT_COPY.typeTitle}</h3>
        <div className="mt-2">
          <label htmlFor={`${uid}-m`} className={LABEL}>
            Matches
          </label>
          <input id={`${uid}-m`} inputMode="numeric" autoComplete="off" value={draft.m} onChange={(e) => set("m", e.target.value)} className={`${FIELD} max-w-[160px]`} disabled={busy} />
        </div>
        {GROUPS.map((group) => (
          <fieldset key={group} className="mt-4">
            <legend className="mb-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-primary-500">{group}</legend>
            <div className="grid grid-cols-2 gap-x-3 gap-y-3 min-[420px]:grid-cols-3">
              {IMPORT_FIELDS.filter((f) => f.group === group).map((f) => (
                <div key={f.key}>
                  <label htmlFor={`${uid}-${f.key}`} className={LABEL}>
                    {f.label}
                  </label>
                  <input
                    id={`${uid}-${f.key}`}
                    inputMode={f.decimal || f.key === "overs" ? "decimal" : "numeric"}
                    autoComplete="off"
                    value={draft[f.key] ?? ""}
                    onChange={(e) => set(f.key, e.target.value)}
                    className={FIELD}
                    disabled={busy}
                  />
                  {f.key === "hs" && (
                    <label className="mt-1.5 flex min-h-[32px] cursor-pointer items-center gap-2 text-[13px] text-primary-700">
                      <input type="checkbox" checked={draft.hsno} onChange={(e) => setDraft((d) => ({ ...d, hsno: e.target.checked }))} className="size-4 accent-accent-600" disabled={busy} />
                      Not out
                    </label>
                  )}
                </div>
              ))}
            </div>
          </fieldset>
        ))}
      </section>

      {/* ─── The link ─── */}
      <section className="mt-5">
        <label htmlFor={`${uid}-link`} className="block text-[15px] font-semibold text-primary-900">
          {IMPORT_COPY.linkField}
        </label>
        <p className="mb-1.5 mt-0.5 text-[13px] leading-snug text-primary-600">{IMPORT_COPY.linkHint}</p>
        <input id={`${uid}-link`} type="url" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="https://cricheroes.com/player-profile/..." value={link} onChange={(e) => setLink(e.target.value)} className={FIELD.replace(" tabular-nums", "")} disabled={busy} />
      </section>

      <label className="mt-5 flex min-h-[44px] cursor-pointer items-start gap-3 text-[14px] leading-snug text-primary-800">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-accent-600" disabled={busy} />
        {IMPORT_COPY.agree}
      </label>

      {error && (
        <p role="alert" className="mt-2 text-[14px] font-medium text-red-700">
          {error}
        </p>
      )}
      <button type="button" onClick={() => void save()} disabled={busy} className="mt-3 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-accent-600 px-5 text-[16px] font-semibold text-white hover:bg-accent-700 disabled:cursor-default disabled:opacity-60 focus-neon">
        {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {saving ? IMPORT_COPY.saving : IMPORT_COPY.save}
      </button>
    </Sheet>
  );
}

/** Every number of a set as "not given", to lay a reading over. */
function blank(): ImportedNumbers {
  return { m: 0, hsno: false, i: null, no: null, r: null, hs: null, avg: null, sr: null, f4: null, s6: null, c50: null, c100: null, ob: null, wr: null, w: null, bw: null, br: null, eco: null, c: null, st: null, ro: null };
}
