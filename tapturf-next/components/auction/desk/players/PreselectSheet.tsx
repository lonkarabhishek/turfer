"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import { cleanText } from "@/lib/auction/payload";
import { keepRoom, money } from "@/lib/auction/rules";
import { PLAYER_MAX, ROLES, ROLE_LABEL, type Role, type Team } from "@/lib/auction/types";
import { errorText } from "../../api";
import type { DeskCtx } from "../types";
import { ErrorLine, SheetHead, fieldCls, hintCls, labelCls, primaryBtn, quietBtn, typedAmount } from "./bits";

/**
 * A player a team already has before the bidding: an icon player, a
 * captain, an owner who plays. Opened from the team's own card, so the
 * team is given; the organiser types a name (or picks one already on the
 * list, so nobody is on it twice), an optional role and what comes off the
 * purse (0 by default). The player goes straight into that squad and never
 * on the block, and every screen shows them as pre-selected.
 *
 * Two changes are sent for a new name: the player is added, then
 * pre-selected. Nothing the server would refuse is offered (keepRoom, the
 * database's own sums); if the second step is refused all the same the
 * player stays on the list and the sheet says so.
 */
export function PreselectSheet({ desk, team, onClose }: { desk: DeskCtx; team: Team; onClose: () => void }) {
  const { auction } = desk.live;
  const unit = auction.settings.unit;
  const uid = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role | null>(null);
  const [price, setPrice] = useState("0");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<string[]>([]);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  const room = keepRoom(team, auction);
  const clean = cleanText(name, PLAYER_MAX);
  // Players who could still come up: one of them by this name is pre-selected as they are, never added a second time.
  const free = auction.players.filter((p) => (p.status === "upcoming" || p.status === "unsold") && auction.lot?.player !== p.id);
  const lower = clean?.toLowerCase() ?? "";
  const same = lower ? free.filter((p) => p.name.toLowerCase() === lower) : [];
  const existing = same.length === 1 ? same[0] : null;
  const hints = lower.length >= 2 && !existing ? free.filter((p) => p.name.toLowerCase().includes(lower)).slice(0, 4) : [];

  const read = typedAmount(price);
  const amount = read === null ? 0 : read;
  const badPrice = amount === "bad";
  const over = !badPrice && amount > room.max;
  const locked = sending || desk.busy;

  const save = async (another: boolean) => {
    if (locked) return;
    if (!clean) return setErr("Type the player's name.");
    if (room.full) return setErr(`${team.name}'s squad is full (${auction.settings.maxSquad} players).`);
    if (badPrice) return setErr("That price doesn't look right. Type a whole number, or 0.");
    if (over) return;
    setErr("");
    setSending(true);
    let id = existing?.id ?? null;
    if (id === null) {
      const before = new Set(auction.players.map((p) => p.id));
      const added = await desk.run({ op: "player_add", name: clean, role, set: null, base: null, stats: {}, username: null }, { quiet: true });
      if (!added.ok) {
        setSending(false);
        return setErr(added.error === "limit" ? "The players list is full, so nobody new can be added." : errorText(added.error, added.field));
      }
      id = added.view?.players.filter((p) => !before.has(p.id) && p.name === clean).pop()?.id ?? null;
      if (id === null) {
        setSending(false);
        return setErr(`${clean} is on the players list now. Open them there and choose "Pre-select for a team".`);
      }
    }
    const kept = await desk.run({ op: "retain", id, team: team.id, price: amount }, { quiet: true });
    setSending(false);
    if (!kept.ok) {
      const why =
        kept.error === "purse"
          ? `${team.name} can't spend that much and still fill its squad.`
          : kept.error === "squad"
            ? `${team.name}'s squad is full.`
            : kept.error === "closed"
              ? "The auction is finished."
              : errorText(kept.error, kept.field);
      // The name now matches someone on the list, so trying again only pre-selects them.
      return setErr(`${clean} is on the players list, but wasn't pre-selected. ${why}`);
    }
    desk.say(`${clean} is pre-selected for ${team.name}${amount > 0 ? ` at ${money(amount, unit)}` : ""}.`, "ok");
    if (!another) return onClose();
    setDone((was) => [...was, clean]);
    setName("");
    setRole(null);
    setPrice("0");
    nameRef.current?.focus();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save(false);
  };

  const title = `${uid}-title`;
  return (
    <Sheet labelledBy={title} onClose={onClose} locked={sending}>
      <SheetHead id={title} title={`Pre-selected player for ${team.name}`} sub="An icon player, a captain, anyone this team already has. They go straight into the squad and never on the block; everyone watching sees them as pre-selected." onClose={onClose} locked={sending} />
      <form onSubmit={submit} noValidate className="space-y-5">
        {done.length > 0 && (
          <p role="status" className="flex items-center gap-2 rounded-xl bg-accent-50 px-3.5 py-2.5 text-[14px] font-semibold text-accent-800">
            <Check className="h-4 w-4 shrink-0" aria-hidden />
            <span className="min-w-0 break-words">
              {done.length === 1 ? `${done[0]} is in.` : `${done.length} players are in: ${done.join(", ")}.`}
            </span>
          </p>
        )}
        <div>
          <label htmlFor={`${uid}-name`} className={labelCls}>
            Player&apos;s name
          </label>
          <input ref={nameRef} id={`${uid}-name`} value={name} onChange={(e) => (setName(e.target.value), setErr(""))} maxLength={PLAYER_MAX} autoComplete="off" autoCapitalize="words" enterKeyHint="next" placeholder="Rohan Patil" className={fieldCls} />
          {existing ? (
            <p className={`${hintCls} !text-accent-800`}>{existing.name} is already on the players list: they move from the list into this squad.</p>
          ) : hints.length > 0 ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Players already on the list">
              <span className="text-[12px] text-primary-500">On the list:</span>
              {hints.map((p) => (
                <button key={p.id} type="button" onClick={() => (setName(p.name), setRole(p.role), setErr(""))} className="min-h-[36px] rounded-full border border-primary-200 bg-white px-3 text-[13px] font-semibold text-primary-800 hover:border-primary-400">
                  {p.name}
                </button>
              ))}
            </div>
          ) : (
            <p className={hintCls}>New names are added to the players list for you.</p>
          )}
        </div>

        {!existing && (
          <div>
            <p id={`${uid}-role`} className={labelCls}>
              Role <span className="font-normal text-primary-500">(optional)</span>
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
        )}

        <div>
          <label htmlFor={`${uid}-price`} className={labelCls}>
            Price off {team.name}&apos;s purse
          </label>
          <input id={`${uid}-price`} value={price} onChange={(e) => (setPrice(e.target.value), setErr(""))} inputMode="numeric" maxLength={16} autoComplete="off" placeholder="0" aria-describedby={`${uid}-price-hint`} aria-invalid={badPrice || over} className={fieldCls} />
          <p id={`${uid}-price-hint`} className={`${hintCls} ${over || badPrice || room.full ? "!font-semibold !text-red-700" : ""}`}>
            {room.full
              ? `${team.name}'s squad is full (${auction.settings.maxSquad} players), so nobody more can join it.`
              : badPrice
                ? "Type a whole number, or 0."
                : over
                  ? room.max < 0
                    ? `${team.name} has nothing to spare: what it has left is needed to fill its squad.`
                    : `${team.name} can spend ${money(room.max, unit)} at most and still fill its squad.`
                  : amount === 0
                    ? "0 leaves the purse as it is. Type an amount if pre-selected players cost the team something."
                    : `${money(amount, unit)} comes off the purse before the bidding starts.`}
          </p>
        </div>

        <ErrorLine>{err}</ErrorLine>
        <div className="flex flex-col gap-2 min-[420px]:flex-row-reverse">
          <button type="submit" disabled={locked || over || badPrice || room.full} className={`${primaryBtn} min-[420px]:flex-1`}>
            {sending ? "Saving" : "Pre-select"}
          </button>
          <button type="button" onClick={() => void save(true)} disabled={locked || over || badPrice || room.full} className={`${quietBtn} min-[420px]:flex-1`}>
            Save and add another
          </button>
        </div>
      </form>
    </Sheet>
  );
}
