"use client";

import { useId, useRef, useState } from "react";
import { Check, ImagePlus, Link2, Loader2, Pencil, Plus, RefreshCw, Star, Trash2, Undo2, UserRound } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import { keepRoom, money, preselectedOf, teamMoney } from "@/lib/auction/rules";
import { PLAYS_COPY, PLAYS_WORD } from "@/lib/auction/tags";
import { MAX_AMOUNT, MAX_TEAMS, MIN_TEAMS, OWNER_MAX, ROLE_LABEL, SHORT_MAX, TEAM_COLORS, TEAM_MAX, type Auction, type Player, type Team, type Unit } from "@/lib/auction/types";
import { errorText } from "../api";
import { smallImage } from "../imageFile";
import { Amount, TeamMark, inkOn } from "../ui";
import { AmountField, ConfirmSheet, INPUT, LABEL, amountOf } from "./SettingsTab";
import { LinkActions, QUIET_BUTTON, useOrigin } from "./ShareTab";
import type { DeskCtx } from "./types";
import { LinkPlayer } from "./players/PlayerSheet";
import { PreselectSheet } from "./players/PreselectSheet";

/**
 * The desk's Teams tab: every team with its money and squad, and the one
 * thing only the organiser has, each owner's bidding link. A team is
 * added, edited (its own purse too) or removed here, and given a logo,
 * and its pre-selected players (an icon player, a captain: whoever it
 * already has before the bidding) are added and listed on its card.
 */

const COLOR_NAMES = ["Red", "Amber", "Green", "Sky blue", "Violet", "Pink", "Orange", "Teal", "Blue", "Lime", "Magenta", "Slate", "Dark red", "Gold", "Emerald", "Indigo"];

type Open = { kind: "add" } | { kind: "edit" | "remove" | "token" | "pre"; id: number } | null;

export function TeamsTab({ desk }: { desk: DeskCtx }) {
  const { live, manage, busy, run, say } = desk;
  const { auction } = live;
  const origin = useOrigin();
  const [open, setOpen] = useState<Open>(null);
  const done = auction.status === "done";
  const full = auction.teams.length >= MAX_TEAMS;
  const target = open && open.kind !== "add" ? (auction.teams.find((t) => t.id === open.id) ?? null) : null;

  const remove = async (team: Team) => {
    const r = await run({ op: "team_remove", id: team.id }, { quiet: true });
    setOpen(null);
    if (r.ok) return say(`${team.name} removed.`);
    say(r.error === "busy" ? `${team.name} can't be removed right now: it holds a player or the highest bid, or only ${MIN_TEAMS} teams are left.` : errorText(r.error, r.field), "error");
  };
  const newLink = async (team: Team) => {
    const r = await run({ op: "team_token", id: team.id }, { quiet: true });
    setOpen(null);
    if (r.ok) say(`${team.name} has a new link. The old one no longer works.`);
    else say(errorText(r.error, r.field), "error");
  };
  const askRemove = (team: Team) => {
    if (auction.teams.length <= MIN_TEAMS) return say(`An auction needs at least ${MIN_TEAMS} teams. Add another team first, then remove this one.`, "error");
    setOpen({ kind: "remove", id: team.id });
  };

  return (
    <div>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-[20px] font-bold leading-tight text-primary-900">
            Teams <span className="text-[14px] font-semibold tabular-nums text-primary-500">{auction.teams.length} of {MAX_TEAMS}</span>
          </h2>
          <p className="mt-1 text-[14px] leading-snug text-primary-600">Whoever has a team&apos;s link can bid for that team, so send each link only to that team&apos;s owner.</p>
        </div>
        {!done && (
          <button type="button" onClick={() => setOpen({ kind: "add" })} disabled={full || busy} className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-primary-600 px-5 text-[15px] font-semibold text-white hover:bg-primary-700 disabled:opacity-40">
            <Plus className="h-4 w-4" aria-hidden /> Add team
          </button>
        )}
      </div>
      {full && !done && <p className="mt-2 text-[13px] text-primary-500">That&apos;s {MAX_TEAMS} teams, the most an auction can have.</p>}
      {done && <p className="mt-2 text-[13px] text-primary-500">The auction is finished. Open it again in Settings to add a team.</p>}
      {auction.settings.mode === "room" && !done && (
        <p className="mt-3 rounded-xl bg-primary-100 px-3 py-2.5 text-[13px] leading-snug text-primary-600">
          Bids are being taken at the desk. Owners&apos; phones follow along on their links but can&apos;t bid until &ldquo;Owners bid from their phones&rdquo; is turned on in{" "}
          <a data-same-page href="?tab=settings" className="font-semibold text-primary-900 underline underline-offset-4">
            Settings
          </a>
          .
        </p>
      )}

      <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        {auction.teams.map((team) => (
          <TeamCard key={team.id} desk={desk} team={team} link={origin && manage?.tokens[String(team.id)] ? `${origin}/auction/${auction.code}/bid#t=${manage.tokens[String(team.id)]}` : ""} onEdit={() => setOpen({ kind: "edit", id: team.id })} onRemove={() => askRemove(team)} onNewLink={() => setOpen({ kind: "token", id: team.id })} onPreselect={() => setOpen({ kind: "pre", id: team.id })} />
        ))}
      </ul>

      {open?.kind === "add" && <TeamSheet desk={desk} team={null} onClose={() => setOpen(null)} />}
      {open?.kind === "edit" && target && <TeamSheet desk={desk} team={target} onClose={() => setOpen(null)} />}
      {open?.kind === "pre" && target && <PreselectSheet desk={desk} team={target} onClose={() => setOpen(null)} />}
      {open?.kind === "remove" && target && (
        <ConfirmSheet title={`Remove ${target.name}?`} action="Remove team" danger busy={busy} onConfirm={() => void remove(target)} onClose={() => setOpen(null)}>
          <p>The team comes off every screen and its owner&apos;s link stops working at once.</p>
        </ConfirmSheet>
      )}
      {open?.kind === "token" && target && (
        <ConfirmSheet title={`Make a new link for ${target.name}?`} action="Make a new link" busy={busy} onConfirm={() => void newLink(target)} onClose={() => setOpen(null)}>
          <p>
            <span className="font-semibold text-primary-900">The old link stops working at once.</span> Whoever is using it can&apos;t bid for {target.name} until you send them the new one.
          </p>
          <p>Do this if the link reached someone it shouldn&apos;t have.</p>
        </ConfirmSheet>
      )}
    </div>
  );
}

function Stat({ label, value, unit, strong = false }: { label: string; value: number; unit: Unit; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary-500">{label}</dt>
      <dd className={`break-words text-[14px] leading-tight tabular-nums min-[360px]:text-[15px] ${strong ? "font-bold text-primary-900" : "font-semibold text-primary-800"}`}>
        <Amount value={value} unit={unit} />
      </dd>
    </div>
  );
}

function TeamCard({ desk, team, link, onEdit, onRemove, onNewLink, onPreselect }: { desk: DeskCtx; team: Team; link: string; onEdit: () => void; onRemove: () => void; onNewLink: () => void; onPreselect: () => void }) {
  const { live, busy, run, say } = desk;
  const { auction } = live;
  const unit = auction.settings.unit;
  const m = teamMoney(team, auction.players, auction.settings);
  const done = auction.status === "done";
  const file = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(false);
  const leading = auction.lot?.team === team.id;
  const max = auction.settings.maxSquad;
  const pre = preselectedOf(auction, team.id);
  const squadFull = keepRoom(team, auction).full;
  // The owner's TapTurf profile, as the organiser saved it (20261222_auction_owner_tags.sql).
  const ownerTag = desk.manage?.owners[String(team.id)] ?? null;
  const ownerPlays = desk.manage?.ownerPlays.includes(team.id) ?? false;
  const release = async (p: Player) => {
    const r = await run({ op: "release", id: p.id }, { quiet: true });
    if (r.ok) say(`${p.name} is back on the players list${(p.price ?? 0) > 0 ? `, and ${money(p.price ?? 0, unit)} is back in ${team.name}'s purse` : ""}.`);
    else say(r.error === "closed" ? "The auction is finished. Open it again in Settings to change a squad." : errorText(r.error, r.field), "error");
  };

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setSending(true);
    const img = await smallImage(f);
    if (!img) {
      setSending(false);
      return say(errorText("bad", "photo"), "error");
    }
    const r = await run({ op: "photo", kind: "t", id: team.id, mime: img.mime, data: img.data }, { quiet: true });
    setSending(false);
    if (r.ok) say(`${team.name} has its logo.`);
    else say(errorText(r.error, r.field), "error");
  };
  const clearLogo = async () => {
    const r = await run({ op: "photo_clear", kind: "t", id: team.id }, { quiet: true });
    if (r.ok) say("Logo removed.");
    else say(errorText(r.error, r.field), "error");
  };

  const quiet = "inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-primary-600 hover:bg-primary-100 hover:text-primary-900 disabled:opacity-50";
  return (
    <li className="min-w-0 overflow-hidden rounded-2xl border border-primary-200 bg-white shadow-soft">
      <div aria-hidden className="h-1.5" style={{ background: team.color }} />
      <div className="p-4 pb-2.5">
        <div className="flex items-start gap-3">
          <TeamMark code={auction.code} team={team} size={52} className="ring-1 ring-primary-200" />
          <div className="min-w-0 flex-1">
            <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="min-w-0 break-words text-[17px] font-bold leading-tight text-primary-900">{team.name}</span>
              {team.short && <span className="shrink-0 rounded-md bg-primary-100 px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-primary-700">{team.short}</span>}
            </h3>
            <p className="mt-1 flex items-center gap-1 truncate text-[13px] text-primary-500">
              <UserRound className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span data-team-owner="" className="truncate">
                {team.owner ? `Owner: ${team.owner}` : ownerTag ? "Owner:" : "No owner named yet"}
                {ownerTag && <span className="font-semibold text-accent-700"> @{ownerTag}</span>}
                {ownerPlays && (team.owner || ownerTag) && <span data-team-owner-plays=""> · {PLAYS_WORD}</span>}
              </span>
            </p>
          </div>
          <button type="button" onClick={onEdit} disabled={busy} aria-label={`Edit ${team.name}`} className={`${QUIET_BUTTON} shrink-0`}>
            <Pencil className="h-4 w-4" aria-hidden /> Edit
          </button>
        </div>

        <div className="mt-3 rounded-xl bg-primary-50 px-3 py-2.5">
          <dl className="grid grid-cols-3 gap-x-3">
            <Stat label="Purse" value={team.purse} unit={unit} />
            <Stat label="Spent" value={m.spent} unit={unit} />
            <Stat label="Left" value={m.left} unit={unit} strong />
          </dl>
          <div className="mt-2.5 flex items-center gap-3 border-t border-primary-200 pt-2.5">
            <p className="shrink-0 text-[13px] text-primary-600">
              Squad{" "}
              <span className="font-semibold tabular-nums text-primary-900">
                {m.squad} of {max}
              </span>
            </p>
            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-primary-200" role="img" aria-label={`${m.squad} of ${max} places filled`}>
              <div className="h-full rounded-full" style={{ width: `${Math.min(100, (m.squad / max) * 100)}%`, background: team.color }} />
            </div>
            {m.needed > 0 && <p className="shrink-0 text-[12px] text-primary-500">needs {m.needed} more</p>}
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-primary-200 p-3">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-primary-900">
            <Star className="h-4 w-4 shrink-0 text-amber-500" aria-hidden />
            <span className="min-w-0 flex-1 truncate">Pre-selected players</span>
            {pre.length > 0 && <span className="shrink-0 text-[12px] font-semibold tabular-nums text-primary-500">{pre.length}</span>}
          </p>
          {pre.length === 0 ? (
            <p className="mt-1 text-[13px] leading-snug text-primary-500">An icon player, a captain, anyone this team already has. They skip the bidding and everyone sees them in the squad from the start.</p>
          ) : (
            <ul className="mt-1.5 divide-y divide-primary-100">
              {pre.map((p) => (
                <li key={p.id} className="flex min-h-[44px] items-center gap-2 py-1">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-primary-900">{p.name}</span>
                    <span className="block truncate text-[12px] text-primary-500">{[p.role ? ROLE_LABEL[p.role] : "", (p.price ?? 0) > 0 ? `${money(p.price ?? 0, unit)} off the purse` : "Nothing off the purse"].filter(Boolean).join(" · ")}</span>
                  </span>
                  {!done && (
                    <button type="button" onClick={() => void release(p)} disabled={busy} aria-label={`Take ${p.name} out of ${team.name}'s squad, back to the players list`} className={`${quiet} shrink-0 !px-2.5`}>
                      <Undo2 className="h-4 w-4" aria-hidden /> Release
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {!done && (
            <button type="button" onClick={onPreselect} disabled={busy || squadFull} className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border-2 border-primary-200 px-4 text-[14px] font-semibold text-primary-800 hover:border-primary-400 disabled:opacity-50">
              <Plus className="h-4 w-4" aria-hidden /> {squadFull ? "Squad is full" : "Add a pre-selected player"}
            </button>
          )}
        </div>

        <div className="mt-3 rounded-xl border border-primary-200 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-primary-900">
            <Link2 className="h-4 w-4 shrink-0" aria-hidden />
            <span className="truncate">{team.owner ? `${team.owner}'s bidding link` : "Owner's bidding link"}</span>
          </p>
          {desk.manage ? (
            <LinkActions url={link} what={`bidding link for ${team.name}`} shareText={`Your bidding link for ${team.name} in ${auction.name}`} qrNote={`Only for ${team.owner ?? `the owner of ${team.name}`}: whoever scans it can bid for this team.`} say={say}>
              <button type="button" onClick={onNewLink} disabled={busy} className={quiet}>
                <RefreshCw className="h-4 w-4" aria-hidden /> Make a new link
              </button>
            </LinkActions>
          ) : (
            <p className="flex min-h-[44px] items-center text-[13px] text-primary-500">Getting the link...</p>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-1">
          <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => (void pick(e.target.files?.[0]), (e.target.value = ""))} />
          <button type="button" onClick={() => file.current?.click()} disabled={busy || sending} className={quiet}>
            {sending ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden /> : <ImagePlus className="h-4 w-4" aria-hidden />}
            {team.logo > 0 ? "Change logo" : "Add a logo"}
          </button>
          {team.logo > 0 && (
            <button type="button" onClick={() => void clearLogo()} disabled={busy} className={quiet}>
              Remove logo
            </button>
          )}
          {m.squad === 0 && !leading && !done && (
            <button type="button" onClick={onRemove} disabled={busy} className={`${quiet} ml-auto hover:bg-red-50 hover:text-red-700`}>
              <Trash2 className="h-4 w-4" aria-hidden /> Remove team
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

/** Why an owner's tag was not saved, after its team was. */
function tagRefusal(error: string, tag: string | null): string {
  if (error === "taken") return `@${tag} is already another team's owner in this auction, so the tag wasn't saved.`;
  if (error === "bad") return tag ? `@${tag} can't be tagged right now: their profile isn't public.` : "The tag couldn't be changed.";
  return "The owner's tag couldn't be saved right now. Open the team again in a moment.";
}

/** The first of the offered colours no team is using (the first of all when every one is taken). */
function freeColor(a: Pick<Auction, "teams">): string {
  const used = new Set(a.teams.map((t) => t.color.toLowerCase()));
  return TEAM_COLORS.find((c) => !used.has(c)) ?? TEAM_COLORS[0];
}

function TeamSheet({ desk, team, onClose }: { desk: DeskCtx; team: Team | null; onClose: () => void }) {
  const { live, busy, run, say } = desk;
  const { auction } = live;
  const unit = auction.settings.unit;
  const spent = team ? teamMoney(team, auction.players, auction.settings).spent : 0;
  const [name, setName] = useState(team?.name ?? "");
  const [short, setShort] = useState(team?.short ?? "");
  const [color, setColor] = useState(() => team?.color.toLowerCase() ?? freeColor(auction));
  const [owner, setOwner] = useState(team?.owner ?? "");
  const [purse, setPurse] = useState(String(team?.purse ?? auction.settings.purse));
  const [error, setError] = useState<string | null>(null);
  // The owner's TapTurf profile: what was saved, and what the form has now.
  const uid = useId();
  const tagWas = team ? (desk.manage?.owners[String(team.id)] ?? null) : null;
  const [tag, setTag] = useState<string | null>(tagWas);
  // Whether the owner also plays (20261224_auction_owner_plays.sql): what was saved, and what the form has now.
  const playsWas = team ? (desk.manage?.ownerPlays.includes(team.id) ?? false) : false;
  const [plays, setPlays] = useState(playsWas);

  const colors: string[] = (TEAM_COLORS as readonly string[]).includes(color) ? [...TEAM_COLORS] : [color, ...TEAM_COLORS];
  const usedBy = (c: string) => auction.teams.find((t) => t.id !== team?.id && t.color.toLowerCase() === c);

  const save = async () => {
    const clean = name.replace(/\s+/g, " ").trim();
    const p = amountOf(purse);
    if (!clean) return setError("Give the team a name.");
    if (Number.isNaN(p) || p < 1 || p > MAX_AMOUNT) return setError("Give the purse as a whole number, 1 or more.");
    if (team && p < spent) return setError(`${team.name} has already spent ${money(spent, unit)}, so its purse can't be less than that.`);
    if (plays && !owner.trim() && !tag) return setError(PLAYS_COPY.needsName);
    setError(null);
    const input = { name: clean, short: short || null, color, owner: owner.replace(/\s+/g, " ").trim() || null, purse: p };
    const r = await run(team ? { op: "team_edit", id: team.id, ...input } : { op: "team_add", ...input }, { quiet: true });
    if (r.ok) {
      const saved = team ? `${clean} saved.` : `${clean} added. Its owner's link is ready below.`;
      // The owner's tag is its own change, after the team is there (a new team's number comes with the answer).
      const id = team?.id ?? r.view?.teams.find((t) => t.name.toLowerCase() === clean.toLowerCase())?.id ?? null;
      if (tag !== tagWas && id !== null) {
        const t = await run({ op: "team_tag", id, username: tag }, { quiet: true });
        if (!t.ok) {
          say(`${saved} ${tagRefusal(t.error, tag)}`, "error");
          return onClose();
        }
      }
      // Whether the owner also plays is its own change too.
      if (plays !== playsWas && id !== null) {
        const o = await run({ op: "team_owner_plays", id, plays }, { quiet: true });
        if (!o.ok) {
          say(`${saved} Whether the owner plays couldn't be saved right now. Open the team again in a moment.`, "error");
          return onClose();
        }
      }
      say(tag && tag !== tagWas ? `${saved} @${tag} is tagged as its owner.` : saved);
      return onClose();
    }
    setError(
      r.error === "purse"
        ? "This team has already spent more than that (a leading bid on the player on the block counts), so its purse can't be that low."
        : r.error === "limit" && !team
          ? `That's ${MAX_TEAMS} teams, the most an auction can have.`
          : r.error === "closed"
            ? "The auction is finished. Open it again in Settings to add a team."
            : r.error === "bad" && r.field === "team_name"
              ? "Give the team a name."
              : r.error === "bad" && r.field === "short"
                ? `The short code is up to ${SHORT_MAX} letters or digits.`
                : errorText(r.error, r.field),
    );
  };

  return (
    <Sheet labelledBy="team-sheet-title" onClose={onClose} locked={busy}>
      <form
        noValidate
        onChange={() => setError(null)}
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void save();
        }}
      >
        <div className="flex items-center gap-3">
          <TeamMark code={auction.code} team={{ id: team?.id ?? 0, name: name || "Team", short: short || null, color, logo: team?.logo ?? 0 }} size={48} className="ring-1 ring-primary-200" />
          <h2 id="team-sheet-title" className="min-w-0 truncate text-[20px] font-bold leading-tight text-primary-900">
            {team ? `Edit ${team.name}` : "Add a team"}
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
          <div className="min-w-0">
            <label htmlFor="team-name" className={LABEL}>
              Team name
            </label>
            <input id="team-name" type="text" value={name} maxLength={TEAM_MAX} onChange={(e) => setName(e.target.value)} autoComplete="off" placeholder="Nashik Titans" className={INPUT} />
          </div>
          <div className="min-w-0">
            <label htmlFor="team-short" className={LABEL}>
              Short code
            </label>
            <input
              id="team-short"
              type="text"
              value={short}
              onChange={(e) =>
                setShort(
                  e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, "")
                    .slice(0, SHORT_MAX),
                )
              }
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="NT"
              className={`${INPUT} font-semibold uppercase placeholder:font-normal`}
            />
          </div>
        </div>

        <p id="team-color-label" className={`${LABEL} mt-4`}>
          Colour
        </p>
        <div role="radiogroup" aria-labelledby="team-color-label" className="grid grid-cols-6 gap-1 sm:grid-cols-8">
          {colors.map((c) => {
            const on = c === color;
            const other = usedBy(c);
            const label = COLOR_NAMES[(TEAM_COLORS as readonly string[]).indexOf(c)] ?? "This team's colour";
            return (
              <button key={c} type="button" role="radio" aria-checked={on} aria-label={other ? `${label}, used by ${other.name}` : label} title={other ? `Used by ${other.name}` : label} onClick={() => (setColor(c), setError(null))} className="flex h-11 items-center justify-center rounded-xl hover:bg-primary-50">
                <span className={`flex h-8 w-8 items-center justify-center rounded-full ${on ? "ring-2 ring-primary-900 ring-offset-2" : ""} ${other && !on ? "opacity-35" : ""}`} style={{ background: c, color: inkOn(c) }}>
                  {on && <Check className="h-4 w-4" aria-hidden />}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-1 text-[12px] text-primary-500">Faded colours are already another team&apos;s.</p>

        <div className="mt-4">
          <label htmlFor="team-owner" className={LABEL}>
            Owner&apos;s name <span className="font-normal text-primary-500">(optional)</span>
          </label>
          <input id="team-owner" type="text" value={owner} maxLength={OWNER_MAX} onChange={(e) => setOwner(e.target.value)} autoComplete="off" placeholder="Who bids for this team" className={INPUT} />
        </div>

        <label data-owner-plays-toggle="" className="mt-3 flex min-h-[48px] cursor-pointer items-start gap-3 rounded-xl border border-primary-200 px-3 py-2.5">
          <input type="checkbox" checked={plays} onChange={(e) => (setPlays(e.target.checked), setError(null))} className="mt-0.5 h-5 w-5 shrink-0 accent-accent-600" />
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold text-primary-900">{PLAYS_COPY.toggle}</span>
            <span className="block text-[12px] leading-snug text-primary-500">{PLAYS_COPY.toggleSub}</span>
          </span>
        </label>

        <div className="mt-4" data-owner-tag="">
          <LinkPlayer
            uid={uid}
            username={tag}
            label="Tag the owner's TapTurf profile"
            hint="Their profile is linked from this team on the auction's page, and the auction shows on their own home. Tagging them also lets them bid for this team from their own TapTurf account, signed in, without the link. Only people who let others find them show up."
            onPick={(hit) => {
              setTag(hit.u);
              setError(null);
              if (!owner.trim()) setOwner(hit.name.slice(0, OWNER_MAX));
            }}
            onClear={() => setTag(null)}
          />
        </div>

        <div className="mt-4">
          <AmountField id="team-purse" label="Purse" value={purse} onChange={setPurse} unit={unit} hint={team && spent > 0 ? `Spent so far: ${money(spent, unit)}.` : !team ? `New teams start with the purse in Settings, ${money(auction.settings.purse, unit)}. Change it here for this team only.` : undefined} />
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-[14px] font-medium text-red-700">
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={busy} className="min-h-[48px] rounded-full border border-primary-200 px-6 text-[15px] font-semibold text-primary-900 hover:border-primary-400 disabled:opacity-50">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-primary-600 px-6 text-[15px] font-semibold text-white hover:bg-primary-700 disabled:opacity-60">
            {busy && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}
            {team ? "Save team" : "Add team"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
