"use client";

import { useState } from "react";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { TextInput } from "@/components/tools/inputs";
import {
  AWARD_KEYS,
  AWARD_NAME_MAX,
  AWARD_TITLE_MAX,
  AWARDS_COPY,
  NO_LEADERS,
  OWN_AWARDS_MAX,
  awardName,
  awardPicks,
  awardTitle,
  repeatedIn,
  tidyAwards,
  type AwardKey,
  type AwardLeaders,
  type Awards,
  type AwardWinner,
  type EndAward,
  type OwnAward,
} from "@/lib/tournament/awards";
import type { Format } from "@/lib/tournament/types";
import { AwardChoices } from "./AwardChoices";

const SELECT = "w-full h-12 px-3 rounded-xl bg-white border border-primary-200 text-[16px] text-primary-900 focus:outline-none focus:ring-2 focus:ring-accent-500/40 disabled:opacity-50";

/**
 * A tournament's awards as its organiser sets them (lib/tournament/
 * awards.ts), for the Awards sheet on a live tournament's page and for the
 * Tournament Manager on the phone: the section's own name, which awards
 * it gives, each award's own name, whether a player can hold only one,
 * each winner's name and team, and awards of the organiser's own. The
 * value is the awards as typed (nothing cleaned until a save; tidyAwards
 * only leaves out what says nothing). leaders: who the scorecards put
 * forward, offered with one tap ("Use"); none on the phone, where no
 * match has a scorecard.
 */
export function AwardsEditor({
  value,
  onChange,
  format,
  teams,
  leaders = NO_LEADERS,
  disabled,
  matchNote,
  idPrefix,
}: {
  value: Awards;
  onChange: (a: Awards) => void;
  format: Format;
  teams: { id: number; name: string }[];
  leaders?: AwardLeaders;
  disabled?: boolean;
  /** What is said of the player of the match, which is typed with each result. */
  matchNote: string;
  idPrefix: string;
}) {
  // Which awards have their name box open.
  const [renaming, setRenaming] = useState<AwardKey[]>(() => AWARD_KEYS.filter((k) => !!value.names?.[k]));
  const set = (next: Awards) => onChange(tidyAwards(next));
  const teamName = (id: number | null) => teams.find((t) => t.id === id)?.name ?? null;
  const picks = awardPicks(value, leaders, teamName);

  const setHas = (has: AwardKey[]) => set({ ...value, has });
  const setTitle = (k: AwardKey, name: string) => set({ ...value, names: { ...value.names, [k]: name } });
  const setWon = (k: EndAward, name: string, team: number | null) => {
    const won = { ...value.won };
    if (name.trim()) won[k] = { name: name.slice(0, AWARD_NAME_MAX), team };
    else delete won[k];
    set({ ...value, won });
  };
  const more = value.more ?? [];
  const setMore = (list: OwnAward[]) => set({ ...value, more: list });
  const setOwn = (i: number, own: OwnAward) => setMore(more.map((m, j) => (j === i ? own : m)));
  const setOwnWon = (i: number, name: string, team: number | null) => setOwn(i, name.trim() ? { name: more[i].name, won: { name: name.slice(0, AWARD_NAME_MAX), team } } : { name: more[i].name });

  const teamSelect = (w: AwardWinner | undefined, label: string, onTeam: (team: number | null) => void) => (
    <select value={w?.team ?? ""} disabled={!w || disabled} onChange={(e) => onTeam(e.target.value ? Number(e.target.value) : null)} aria-label={`${label}: team`} className={SELECT}>
      <option value="">Team</option>
      {teams.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
        </option>
      ))}
    </select>
  );
  const repeated = (at: EndAward | number, w: AwardWinner | undefined) => {
    const other = w ? repeatedIn(value, at, { name: w.name, team: teamName(w.team) }, format, teamName) : null;
    return other ? <p className="text-[12px] text-amber-700">{AWARDS_COPY.repeated(other)}</p> : null;
  };

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={`${idPrefix}-section`} className="block text-[13px] font-semibold text-primary-800 mb-1.5">
          {AWARDS_COPY.sectionLabel}
        </label>
        <TextInput id={`${idPrefix}-section`} value={value.title ?? ""} onChange={(v) => set({ ...value, title: v })} placeholder={AWARDS_COPY.heading} maxLength={AWARD_TITLE_MAX} />
      </div>

      <AwardChoices format={format} value={value.has} onChange={setHas} names={value.names} disabled={disabled} heading="Which awards" />

      <button
        type="button"
        role="switch"
        aria-checked={!!value.once}
        disabled={disabled}
        onClick={() => set({ ...value, once: value.once ? undefined : true })}
        className={`press-tight w-full flex items-start gap-3 rounded-xl border-2 p-3 text-left transition-colors disabled:opacity-50 ${value.once ? "border-accent-500 bg-accent-50" : "border-primary-200 bg-white"}`}
      >
        <span className={`mt-0.5 inline-flex w-5 h-5 shrink-0 items-center justify-center rounded-md border-2 ${value.once ? "border-accent-600 bg-accent-600 text-white" : "border-primary-300 bg-white"}`} aria-hidden>
          {value.once && <Check className="w-3.5 h-3.5" />}
        </span>
        <span className="min-w-0">
          <span className="block text-[14px] font-semibold text-primary-900">{AWARDS_COPY.onceLabel}</span>
          <span className="block text-[12px] leading-snug text-primary-500">{AWARDS_COPY.onceDetail}</span>
        </span>
      </button>

      {AWARD_KEYS.filter((k) => value.has.includes(k)).map((k) => {
        const title = awardName(value, k, format);
        const open = renaming.includes(k);
        const w = k === "match" ? undefined : value.won?.[k];
        const lead = k === "match" ? null : (picks[k] ?? null);
        const leadTeam = lead ? teams.find((x) => x.name === lead.team) : undefined;
        return (
          <div key={k} className="rounded-xl bg-primary-50 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-[13px] font-semibold text-primary-800">{title}</p>
              <button
                type="button"
                aria-expanded={open}
                disabled={disabled}
                onClick={() => setRenaming(open ? renaming.filter((x) => x !== k) : [...renaming, k])}
                className="press-tight inline-flex items-center gap-1 min-h-10 px-2 -my-1.5 text-[12px] font-semibold text-accent-700"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden /> {AWARDS_COPY.renameLabel}
              </button>
            </div>
            {open && <TextInput value={value.names?.[k] ?? ""} onChange={(v) => setTitle(k, v)} placeholder={awardTitle(k, format)} maxLength={AWARD_TITLE_MAX} ariaLabel={`${awardTitle(k, format)}: ${AWARDS_COPY.ownName.toLowerCase()}`} />}
            {k === "match" ? (
              <p className="text-[12px] text-primary-500">{matchNote}</p>
            ) : (
              <>
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] gap-2">
                  <TextInput value={w?.name ?? ""} onChange={(v) => setWon(k, v, w?.team ?? null)} placeholder={AWARDS_COPY.nameLabel} maxLength={AWARD_NAME_MAX} ariaLabel={`${title}: ${AWARDS_COPY.nameLabel.toLowerCase()}`} />
                  {teamSelect(w, title, (team) => w && setWon(k, w.name, team))}
                </div>
                {repeated(k, w)}
                {lead && lead.name !== (w?.name ?? "") && (
                  <button type="button" disabled={disabled} onClick={() => setWon(k, lead.name, leadTeam ? leadTeam.id : null)} className="press-tight min-h-10 text-left text-[13px] font-semibold text-accent-700">
                    {AWARDS_COPY.useLeader} {lead.name}
                    {lead.team ? ` (${lead.team})` : ""}: {lead.text}
                  </button>
                )}
              </>
            )}
          </div>
        );
      })}

      <div>
        <p className="text-[13px] font-semibold text-primary-800">{AWARDS_COPY.ownHeading}</p>
        <p className="mt-0.5 text-[12px] text-primary-500">{AWARDS_COPY.ownHint}</p>
        <div className="mt-2 space-y-2">
          {more.map((m, i) => (
            <div key={i} className="rounded-xl bg-primary-50 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <TextInput value={m.name} onChange={(v) => setOwn(i, { ...m, name: v })} placeholder={AWARDS_COPY.ownName} maxLength={AWARD_TITLE_MAX} ariaLabel={`Your award ${i + 1}: ${AWARDS_COPY.ownName.toLowerCase()}`} />
                </div>
                <button type="button" disabled={disabled} onClick={() => setMore(more.filter((_, j) => j !== i))} aria-label={`${AWARDS_COPY.ownRemove} ${m.name.trim() || `your award ${i + 1}`}`} className="press-tight inline-flex w-11 h-11 shrink-0 items-center justify-center rounded-full text-primary-500 hover:text-red-600">
                  <Trash2 className="w-4.5 h-4.5" aria-hidden />
                </button>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] gap-2">
                <TextInput value={m.won?.name ?? ""} onChange={(v) => setOwnWon(i, v, m.won?.team ?? null)} placeholder={AWARDS_COPY.nameLabel} maxLength={AWARD_NAME_MAX} ariaLabel={`${m.name.trim() || `Your award ${i + 1}`}: ${AWARDS_COPY.nameLabel.toLowerCase()}`} />
                {teamSelect(m.won, m.name.trim() || `Your award ${i + 1}`, (team) => m.won && setOwnWon(i, m.won.name, team))}
              </div>
              {repeated(i, m.won)}
            </div>
          ))}
        </div>
        {more.length < OWN_AWARDS_MAX && (
          <button type="button" disabled={disabled} onClick={() => setMore([...more, { name: "" }])} className="press-tight mt-2 inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-primary-200 bg-white text-[13px] font-bold text-primary-800 hover:border-accent-500 disabled:opacity-50">
            <Plus className="w-4 h-4" aria-hidden /> {AWARDS_COPY.ownAdd}
          </button>
        )}
      </div>
    </div>
  );
}
