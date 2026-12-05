"use client";

import { useId, useState, type FormEvent } from "react";
import { Sheet } from "@/components/account/Sheet";
import { keepRoom, money, teamMoney } from "@/lib/auction/rules";
import type { Player } from "@/lib/auction/types";
import { errorText } from "../../api";
import { TeamMark } from "../../ui";
import type { DeskCtx } from "../types";
import { ErrorLine, SheetHead, fieldCls, hintCls, labelCls, primaryBtn, quietBtn, typedAmount } from "./bits";

/**
 * Pre-select a player from the list for a team (an icon player, a captain),
 * before or outside the bidding: the team and
 * the price that comes off its purse. Nothing is offered that the server
 * would refuse (keepRoom, the database's own sums): a full squad can't be
 * picked, and a price can't be over what the team can spend while still
 * filling its minimum squad, its leading bid on the open lot counted.
 */
export function RetainSheet({ desk, player, onClose }: { desk: DeskCtx; player: Player; onClose: () => void }) {
  const { auction } = desk.live;
  const unit = auction.settings.unit;
  const uid = useId();
  const [team, setTeam] = useState<number | null>(null);
  const [price, setPrice] = useState(String(player.base));
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");

  const teams = auction.teams.map((t) => ({ t, m: teamMoney(t, auction.players, auction.settings), room: keepRoom(t, auction) }));
  const picked = teams.find((x) => x.t.id === team) ?? null;
  const read = typedAmount(price);
  const amount = read === null ? 0 : read;
  const badPrice = amount === "bad";
  const over = picked !== null && !badPrice && amount > picked.room.max;
  const locked = sending || desk.busy;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (locked) return;
    if (!picked) return setErr("Pick the team they are with.");
    if (badPrice) return setErr("That price doesn't look right. Type a whole number, or 0.");
    if (over) return;
    setErr("");
    setSending(true);
    const r = await desk.run({ op: "retain", id: player.id, team: picked.t.id, price: amount }, { quiet: true });
    setSending(false);
    if (r.ok) {
      desk.say(`${player.name} is pre-selected for ${picked.t.name}${amount > 0 ? ` at ${money(amount, unit)}` : ""}.`, "ok");
      return onClose();
    }
    setErr(
      r.error === "purse"
        ? `${picked.t.name} doesn't have that much left in its purse. Lower the price or pick another team.`
        : r.error === "squad"
          ? `${picked.t.name}'s squad is full (${auction.settings.maxSquad} players). Pick another team.`
          : r.error === "bad"
            ? `${player.name} can't be pre-selected right now. They may be on the block or already with a team.`
            : errorText(r.error, r.field),
    );
  };

  const title = `${uid}-title`;
  return (
    <Sheet labelledBy={title} onClose={onClose} locked={sending}>
      <SheetHead id={title} title={`Pre-select ${player.name} for a team`} sub="An icon player, a captain, anyone a team already has. They join that squad without going on the block, the price comes off its purse, and everyone watching sees them as pre-selected." onClose={onClose} locked={sending} />
      <form onSubmit={submit} noValidate className="space-y-5">
        <div>
          <p id={`${uid}-team`} className={labelCls}>
            Team
          </p>
          <div role="radiogroup" aria-labelledby={`${uid}-team`} className="space-y-2">
            {teams.map(({ t, m, room }) => {
              const full = room.full;
              const on = team === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={full}
                  onClick={() => {
                    setTeam(t.id);
                    setErr("");
                  }}
                  className={`flex min-h-[60px] w-full items-center gap-3 rounded-2xl border-2 px-3 py-2 text-left ${on ? "border-accent-500 bg-accent-50" : "border-primary-200 bg-white hover:border-primary-400"} ${full ? "opacity-55" : ""}`}
                >
                  <TeamMark code={auction.code} team={t} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-primary-900">{t.name}</span>
                    <span className="block text-[13px] text-primary-600">
                      {money(m.left, unit)} left · {m.squad} of {auction.settings.maxSquad} players{room.held > 0 ? ` · leads the lot at ${money(room.held, unit)}` : ""}
                      {full ? " · squad full" : ""}
                    </span>
                  </span>
                  <span className={`h-5 w-5 shrink-0 rounded-full border-2 ${on ? "border-accent-600 bg-accent-600 shadow-[inset_0_0_0_3px_white]" : "border-primary-300"}`} aria-hidden />
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor={`${uid}-price`} className={labelCls}>
            Price off the purse
          </label>
          <input id={`${uid}-price`} value={price} onChange={(e) => setPrice(e.target.value)} inputMode="numeric" maxLength={16} autoComplete="off" placeholder="0" aria-describedby={`${uid}-price-hint`} aria-invalid={badPrice || over} className={fieldCls} />
          <p id={`${uid}-price-hint`} className={`${hintCls} ${over || badPrice ? "!font-semibold !text-red-700" : ""}`}>
            {badPrice
              ? "Type a whole number, or 0."
              : over && picked
                ? picked.room.max < 0
                  ? `${picked.t.name} has nothing to spare: what it has left is needed to fill its squad.`
                  : `${picked.t.name} can spend ${money(picked.room.max, unit)} at most and still fill its squad.`
                : amount === 0
                  ? "0 leaves the purse as it is."
                  : picked
                    ? `${picked.t.name} will have ${money(picked.m.left - amount, unit)} left.`
                    : `${money(amount, unit)} comes off the team's purse. Type 0 to leave the purse as it is.`}
          </p>
        </div>

        <ErrorLine>{err}</ErrorLine>
        <div className="flex flex-col gap-2 min-[420px]:flex-row-reverse">
          <button type="submit" disabled={locked || over || badPrice} className={`${primaryBtn} min-[420px]:flex-1`}>
            {sending ? "Saving" : picked ? `Pre-select for ${picked.t.short ?? picked.t.name}` : "Pre-select for a team"}
          </button>
          <button type="button" disabled={sending} onClick={onClose} className={`${quietBtn} min-[420px]:flex-1`}>
            Cancel
          </button>
        </div>
      </form>
    </Sheet>
  );
}
