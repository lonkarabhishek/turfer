"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Camera, Check, Search, Trash2, X } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Sheet } from "@/components/account/Sheet";
import { UserAvatar } from "@/components/account/UserAvatar";
import { searchPlayers, signInToken } from "@/lib/account/client";
import type { PlayerHit } from "@/lib/account/types";
import { cleanText } from "@/lib/auction/payload";
import { money, setsOf } from "@/lib/auction/rules";
import { NOTE_MAX, PLAYER_MAX, ROLES, ROLE_LABEL, SET_MAX, type Player, type PlayerInput, type Role, type Stats } from "@/lib/auction/types";
import { errorText } from "../../api";
import { smallImage } from "../../imageFile";
import { PlayerPhoto } from "../../ui";
import type { DeskCtx } from "../types";
import { ErrorLine, SheetHead, fieldCls, footCls, footStyle, hintCls, labelCls, primaryBtn, quietBtn, typedAmount } from "./bits";

/**
 * Add a player, or change one: name, role, set, base price, a few numbers,
 * a note, a photo and (signed in) the TapTurf profile that is theirs.
 * "Add and add another" keeps the sheet open for typing a whole list.
 */

type Picked = { mime: "image/jpeg"; data: string; url: string };
const digits = (v: string) => v.replace(/\D/g, "").slice(0, 5);
const numText = (n: number | undefined) => (n === undefined ? "" : String(n));

export function PlayerSheet({ desk, player, onClose }: { desk: DeskCtx; player: Player | null; onClose: () => void }) {
  const { auction } = desk.live;
  const unit = auction.settings.unit;
  const uid = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(player?.name ?? "");
  const [role, setRole] = useState<Role | null>(player?.role ?? null);
  const [set, setSet] = useState(player?.set ?? "");
  const [base, setBase] = useState(player ? String(player.base) : "");
  const [matches, setMatches] = useState(numText(player?.stats.matches));
  const [runs, setRuns] = useState(numText(player?.stats.runs));
  const [wickets, setWickets] = useState(numText(player?.stats.wickets));
  const [note, setNote] = useState(player?.stats.note ?? "");
  // The linked TapTurf username comes with the organiser's own read (it is in nothing followers are served).
  const [username, setUsername] = useState<string | null>(player ? (desk.manage?.usernames[String(player.id)] ?? null) : null);
  const [photo, setPhoto] = useState<Picked | null>(null);
  const [clearPhoto, setClearPhoto] = useState(false);
  const [reading, setReading] = useState(false);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [added, setAdded] = useState<{ name: string; n: number } | null>(null);

  // An edit sends the link too, so it waits for the organiser's read: a save before it would clear a link it never saw.
  const locked = sending || desk.busy || (player !== null && desk.manage === null);
  // The server keeps a base price once the player is on the block or sold.
  const baseFixed = !!player && (player.status === "sold" || auction.lot?.player === player.id);
  const sets = setsOf(auction.players).filter(Boolean);
  const baseRead = typedAmount(base);
  const clean = cleanText(name, PLAYER_MAX);
  const double = clean ? auction.players.some((p) => p.id !== player?.id && p.name.toLowerCase() === clean.toLowerCase()) : false;

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    const small = await smallImage(file);
    setReading(false);
    if (!small) return setErr(errorText("bad", "photo"));
    setErr("");
    setPhoto(small);
    setClearPhoto(false);
  };

  const input = (): PlayerInput | null => {
    if (!clean) {
      setErr(name.trim() ? `Keep the name to ${PLAYER_MAX} letters, on one line.` : "Give the player a name.");
      nameRef.current?.focus();
      return null;
    }
    if (!baseFixed && (baseRead === "bad" || (baseRead !== null && baseRead < 1))) {
      setErr("That base price doesn't look right. Type a whole number, like 2000.");
      return null;
    }
    const stats: Stats = {};
    if (matches) stats.matches = Number(matches);
    if (runs) stats.runs = Number(runs);
    if (wickets) stats.wickets = Number(wickets);
    const n = cleanText(note, NOTE_MAX);
    if (n) stats.note = n;
    // Editing: an empty base price means the auction's own, said outright (the server would otherwise keep the old one).
    const price = baseFixed ? null : (baseRead as number | null) ?? (player ? auction.settings.basePrice : null);
    return { name: clean, role, set: cleanText(set, SET_MAX), base: price, stats, username };
  };

  const save = async (another: boolean) => {
    if (locked) return;
    const body = input();
    if (!body) return;
    setErr("");
    setAdded(null);
    setSending(true);
    const r = await desk.run(player ? { op: "player_edit", id: player.id, ...body } : { op: "player_add", ...body }, { quiet: true });
    if (!r.ok) {
      setSending(false);
      return setErr(r.error === "closed" ? "The auction is over, so nobody can be added now." : r.error === "limit" ? "The list is full: 500 players at most." : errorText(r.error, r.field));
    }
    // A new player's id is only in the answer: the newest with this name.
    const id = player ? player.id : (r.view?.players.filter((p) => p.name === body.name).reduce((m, p) => Math.max(m, p.id), 0) ?? 0);
    let photoFailed = false;
    if (id && photo) photoFailed = !(await desk.run({ op: "photo", kind: "p", id, mime: photo.mime, data: photo.data }, { quiet: true })).ok;
    else if (id && player && clearPhoto && player.photo > 0) await desk.run({ op: "photo_clear", kind: "p", id }, { quiet: true });
    setSending(false);
    const total = r.view?.players.length ?? auction.players.length;
    if (photoFailed) {
      desk.say(`${body.name} is ${player ? "saved" : "on the list"}, but the photo didn't go through. Open them to try another one.`, "error");
      if (!another) return onClose();
    } else if (!another) {
      desk.say(player ? `Saved ${body.name}.` : `${body.name} is on the list.`, "ok");
      return onClose();
    }
    setAdded({ name: body.name, n: total });
    setName("");
    setRole(null);
    setMatches("");
    setRuns("");
    setWickets("");
    setNote("");
    setUsername(null);
    setPhoto(null);
    if (fileRef.current) fileRef.current.value = "";
    nameRef.current?.focus();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save(false);
  };

  const hasPhoto = !!photo || (!!player && player.photo > 0 && !clearPhoto);
  const title = `${uid}-title`;
  return (
    <Sheet labelledBy={title} onClose={onClose} locked={sending}>
      <SheetHead id={title} title={player ? "Edit player" : "Add a player"} onClose={onClose} locked={sending} />
      <form onSubmit={submit} noValidate className="space-y-5">
        {added && (
          <p role="status" className="flex items-center gap-2 rounded-xl bg-accent-50 px-3.5 py-2.5 text-[14px] font-semibold text-accent-800">
            <Check className="h-4 w-4 shrink-0" aria-hidden />
            <span className="min-w-0 break-words">
              {added.name} is on the list. {added.n} {added.n === 1 ? "player" : "players"} so far.
            </span>
          </p>
        )}

        <div>
          <label htmlFor={`${uid}-name`} className={labelCls}>
            Name
          </label>
          <input ref={nameRef} id={`${uid}-name`} value={name} onChange={(e) => setName(e.target.value)} maxLength={PLAYER_MAX} autoComplete="off" autoCapitalize="words" enterKeyHint="done" placeholder="Player's name" className={fieldCls} />
          {double && <p className={hintCls}>There is already a {clean} on the list. You can still add this one.</p>}
        </div>

        <div>
          <p id={`${uid}-role`} className={labelCls}>
            Role
          </p>
          <div role="radiogroup" aria-labelledby={`${uid}-role`} className="flex flex-wrap gap-2">
            {[...ROLES, null].map((r) => (
              <button
                key={r ?? "none"}
                type="button"
                role="radio"
                aria-checked={role === r}
                onClick={() => setRole(r)}
                className={`min-h-[44px] rounded-full border-2 px-3.5 text-[14px] font-semibold ${role === r ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800 hover:border-primary-400"}`}
              >
                {r ? ROLE_LABEL[r] : "Not set"}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor={`${uid}-set`} className={labelCls}>
              Set or category <span className="font-normal text-primary-500">(optional)</span>
            </label>
            <input id={`${uid}-set`} value={set} onChange={(e) => setSet(e.target.value)} maxLength={SET_MAX} autoComplete="off" placeholder="Marquee, Set A" className={fieldCls} />
            {sets.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Sets on the list">
                {sets.slice(0, 12).map((s) => (
                  <button key={s} type="button" aria-pressed={set.trim().toLowerCase() === s.toLowerCase()} onClick={() => setSet(s)} className={`min-h-[36px] max-w-full truncate rounded-full border px-3 text-[13px] font-semibold ${set.trim().toLowerCase() === s.toLowerCase() ? "border-accent-500 bg-accent-50 text-accent-800" : "border-primary-200 bg-white text-primary-700 hover:border-primary-400"}`}>
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="min-w-0">
            <label htmlFor={`${uid}-base`} className={labelCls}>
              Base price
            </label>
            {baseFixed ? (
              <input id={`${uid}-base`} value={money(player?.base, unit)} readOnly aria-describedby={`${uid}-base-hint`} className={`${fieldCls} !bg-primary-100 font-semibold !text-primary-600 focus:!bg-primary-100`} />
            ) : (
              <input id={`${uid}-base`} value={base} onChange={(e) => setBase(e.target.value)} inputMode="numeric" maxLength={16} autoComplete="off" placeholder={String(auction.settings.basePrice)} aria-describedby={`${uid}-base-hint`} className={fieldCls} />
            )}
            <p id={`${uid}-base-hint`} className={hintCls}>
              {baseFixed
                ? "The base price can't change once a player is on the block or sold."
                : baseRead === "bad" || (baseRead !== null && baseRead < 1)
                  ? "Type a whole number, like 2000."
                  : baseRead !== null
                    ? `Bidding starts at ${money(baseRead, unit)}.`
                    : `Leave it empty for the auction's base price: ${money(auction.settings.basePrice, unit)}.`}
            </p>
          </div>
        </div>

        <fieldset className="min-w-0">
          <legend className={labelCls}>
            Numbers <span className="font-normal text-primary-500">(optional)</span>
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["Matches", matches, setMatches],
                ["Runs", runs, setRuns],
                ["Wickets", wickets, setWickets],
              ] as const
            ).map(([label, value, change]) => (
              <label key={label} className="min-w-0">
                <span className="mb-1 block text-[12px] text-primary-500">{label}</span>
                <input value={value} onChange={(e) => change(digits(e.target.value))} inputMode="numeric" autoComplete="off" className={`${fieldCls} px-3 tabular-nums`} />
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor={`${uid}-note`} className={labelCls}>
            A short note <span className="font-normal text-primary-500">(optional)</span>
          </label>
          <input id={`${uid}-note`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} autoComplete="off" placeholder="Opens the batting, left-arm spin" className={fieldCls} />
        </div>

        <div>
          <p className={labelCls}>
            Photo <span className="font-normal text-primary-500">(optional)</span>
          </p>
          <div className="flex items-center gap-3">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo.url} alt="The photo you chose" width={64} height={64} className="h-16 w-16 shrink-0 rounded-2xl object-cover" />
            ) : player && player.photo > 0 && !clearPhoto ? (
              <PlayerPhoto code={auction.code} player={player} size={64} />
            ) : (
              <span className="inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-dashed border-primary-300 bg-primary-50 text-primary-400" aria-hidden>
                <Camera className="h-6 w-6" />
              </span>
            )}
            <div className="flex min-w-0 flex-wrap gap-2">
              <input ref={fileRef} id={`${uid}-photo`} type="file" accept="image/*" className="sr-only" onChange={(e) => void choose(e.target.files?.[0])} />
              <label htmlFor={`${uid}-photo`} className={`${quietBtn} !min-h-[44px] cursor-pointer px-4 text-[14px] focus-within:ring-2 focus-within:ring-accent-500/40`}>
                {reading ? "Reading" : hasPhoto ? "Change photo" : "Choose a photo"}
              </label>
              {hasPhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setPhoto(null);
                    setClearPhoto(true);
                    if (fileRef.current) fileRef.current.value = "";
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold text-primary-600 hover:bg-primary-100"
                >
                  <Trash2 className="h-4 w-4" aria-hidden /> Remove
                </button>
              )}
            </div>
          </div>
          <p className={hintCls}>It is cropped square and made small before it is sent.</p>
        </div>

        <LinkPlayer
          uid={uid}
          username={username}
          onPick={(hit) => {
            setUsername(hit.u);
            if (!name.trim()) setName(hit.name.slice(0, PLAYER_MAX));
          }}
          onClear={() => setUsername(null)}
        />

        <div className={footCls} style={footStyle}>
          <ErrorLine>{err}</ErrorLine>
          <div className="flex flex-col gap-2 min-[420px]:flex-row-reverse">
            <button type="submit" disabled={locked || reading} className={`${primaryBtn} min-[420px]:flex-1`}>
              {sending ? "Saving" : player ? "Save" : "Add player"}
            </button>
            {!player && (
              <button type="button" disabled={locked || reading} onClick={() => void save(true)} className={`${quietBtn} min-[420px]:flex-1`}>
                Add and add another
              </button>
            )}
          </div>
        </div>
      </form>
    </Sheet>
  );
}

/**
 * The TapTurf profile that is this player's (or, on a team's form, its owner's): a search for signed-in
 * organisers, and the one picked. `label` and `hint` are the player form's own words unless given.
 */
export function LinkPlayer({ uid, username, onPick, onClear, label = "Link a TapTurf player", hint = "Picking one fills in the name if it is empty. Only people who let others find them show up.", optional = true }: { uid: string; username: string | null; onPick: (hit: PlayerHit) => void; onClear: () => void; label?: string; hint?: string; optional?: boolean }) {
  const { user, settled } = useAuth();
  const [q, setQ] = useState("");
  const [result, setResult] = useState<{ q: string; players: PlayerHit[] } | { q: string; error: true } | null>(null);
  const query = q.trim().replace(/^@/, "");
  const ready = !!user && query.length >= 2 && query.length <= 30;

  useEffect(() => {
    if (!ready) return;
    let on = true;
    const t = setTimeout(async () => {
      const tok = await signInToken();
      if (!on) return;
      if (!("token" in tok)) return setResult({ q: query, error: true });
      const a = await searchPlayers(tok.token, query);
      if (!on) return;
      const players = (a.body as { players?: unknown }).players;
      setResult(a.status === 200 && Array.isArray(players) ? { q: query, players: players as PlayerHit[] } : { q: query, error: true });
    }, 300);
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [ready, query]);

  const current = ready && result && result.q === query ? result : null;
  return (
    <div>
      <label htmlFor={`${uid}-link`} className={labelCls}>
        {label} {optional && <span className="font-normal text-primary-500">(optional)</span>}
      </label>
      {username ? (
        <div className="flex items-center gap-2 rounded-xl border border-accent-200 bg-accent-50 py-1.5 pl-3.5 pr-1.5">
          <span className="min-w-0 truncate text-[15px] font-semibold text-accent-800">@{username}</span>
          <span className="shrink-0 text-[12px] text-accent-700">TapTurf profile</span>
          <button type="button" onClick={onClear} aria-label={`Clear the link to @${username}`} className="ml-auto inline-flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-primary-700 hover:bg-white">
            <X className="h-4 w-4" aria-hidden /> Clear
          </button>
        </div>
      ) : !settled ? (
        <div className="h-12 rounded-xl bg-primary-50" aria-hidden />
      ) : !user ? (
        <p className="rounded-xl bg-primary-50 px-3.5 py-3 text-[14px] leading-snug text-primary-600">Finding a TapTurf player needs a sign-in.{optional ? " You can leave this out." : ""}</p>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-primary-400" aria-hidden />
            <input id={`${uid}-link`} type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={30} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="Search by name or @username" className={`${fieldCls} pl-10`} />
          </div>
          <div aria-live="polite">
            {current && "error" in current && <p className={hintCls}>Couldn&apos;t search right now. Try again in a moment.</p>}
            {current && "players" in current && current.players.length === 0 && <p className={hintCls}>Nobody found by that name.</p>}
            {current && "players" in current && current.players.length > 0 && (
              <ul className="mt-2 divide-y divide-primary-100 overflow-hidden rounded-xl border border-primary-200">
                {current.players.slice(0, 6).map((p) => (
                  <li key={p.u}>
                    <button
                      type="button"
                      onClick={() => {
                        onPick(p);
                        setQ("");
                        setResult(null);
                      }}
                      className="flex min-h-[52px] w-full items-center gap-3 px-3 py-2 text-left hover:bg-primary-50"
                    >
                      <UserAvatar src={p.photo} name={p.name} size={36} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold text-primary-900">{p.name}</span>
                        <span className="block truncate text-[13px] text-primary-500">@{p.u}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {!current && <p className={hintCls}>{hint}</p>}
        </>
      )}
    </div>
  );
}
