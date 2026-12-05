"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { Camera, ChevronRight, ImageOff, Pencil, Shield, Trash2, Undo2 } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import { money } from "@/lib/auction/rules";
import type { Player } from "@/lib/auction/types";
import { errorText } from "../../api";
import { smallImage } from "../../imageFile";
import { PlayerPhoto, statsLine, teamOf } from "../../ui";
import type { DeskCtx } from "../types";
import { ErrorLine, PlayerStatus, RolePill, dangerBtn, primaryBtn, quietBtn } from "./bits";

/**
 * One player, opened from the list: who they are and what can be done
 * with them now. Only what the server would take is offered: nobody on
 * the block or sold is removed or kept, and only a sold or kept player is
 * released.
 */

function Action({ icon, label, sub, onClick, disabled, danger = false }: { icon: ReactNode; label: string; sub?: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <li>
      <button type="button" onClick={onClick} disabled={disabled} className={`flex min-h-[56px] w-full items-center gap-3 px-3.5 py-2 text-left hover:bg-primary-50 disabled:opacity-50 ${danger ? "text-red-700" : "text-primary-900"}`}>
        <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${danger ? "bg-red-50" : "bg-primary-100"}`} aria-hidden>
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-tight">{label}</span>
          {sub && <span className={`mt-0.5 block text-[13px] leading-snug ${danger ? "text-red-600/80" : "text-primary-500"}`}>{sub}</span>}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-primary-300" aria-hidden />
      </button>
    </li>
  );
}

export function PlayerMenu({ desk, player, onClose, onEdit, onRetain }: { desk: DeskCtx; player: Player; onClose: () => void; onEdit: () => void; onRetain: () => void }) {
  const { auction } = desk.live;
  const unit = auction.settings.unit;
  // The linked TapTurf username is the organiser's own read, never part of what followers are served.
  const username = desk.manage?.usernames[String(player.id)] ?? null;
  const uid = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<"menu" | "remove" | "release">("menu");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");

  const onBlock = auction.lot?.player === player.id;
  const sold = player.status === "sold";
  const team = teamOf(auction, player.team);
  const locked = sending || desk.busy;
  const stats = statsLine(player);

  const send = async (op: Parameters<DeskCtx["run"]>[0], done: string, close: boolean, why?: (e: string) => string | null) => {
    if (locked) return;
    setErr("");
    setSending(true);
    const r = await desk.run(op, { quiet: true });
    setSending(false);
    if (!r.ok) {
      setStep("menu");
      return setErr(why?.(r.error) ?? errorText(r.error, r.field));
    }
    desk.say(done, "ok");
    if (close) onClose();
  };

  const choosePhoto = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file || locked) return;
    setErr("");
    setSending(true);
    const small = await smallImage(file);
    setSending(false);
    if (!small) return setErr(errorText("bad", "photo"));
    await send({ op: "photo", kind: "p", id: player.id, mime: small.mime, data: small.data }, `${player.name}'s photo is saved.`, false, (e) => (e === "bad" ? errorText("bad", "photo") : null));
  };

  const title = `${uid}-title`;
  return (
    <Sheet labelledBy={title} onClose={onClose} locked={sending}>
      <div className="flex items-start gap-3.5">
        <PlayerPhoto code={auction.code} player={player} size={64} />
        <div className="min-w-0 flex-1">
          <h2 id={title} className="break-words text-[20px] font-bold leading-tight text-primary-900">
            {player.name}
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-primary-600">
            <RolePill role={player.role} long />
            {player.set && <span>{player.set}</span>}
            <span>Base {money(player.base, unit)}</span>
          </p>
        </div>
        <button type="button" onClick={onClose} disabled={sending} aria-label="Close" className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-500 hover:bg-primary-100 disabled:opacity-40">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <div className="mt-3 rounded-2xl bg-primary-50 px-3.5 py-2.5">
        <PlayerStatus auction={auction} player={player} />
        {(stats || player.stats.note || username) && (
          <p className="mt-1 break-words text-[13px] leading-snug text-primary-600">{[stats, player.stats.note, username ? `@${username} on TapTurf` : ""].filter(Boolean).join(" · ")}</p>
        )}
      </div>

      {step === "menu" ? (
        <>
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void choosePhoto(e.target.files?.[0])} />
          <ul className="mt-3 divide-y divide-primary-100 overflow-hidden rounded-2xl border border-primary-200">
            <Action icon={<Pencil className="h-4 w-4" />} label="Edit details" sub={onBlock || sold ? "Everything but the base price" : undefined} onClick={onEdit} disabled={locked} />
            <Action icon={<Camera className="h-4 w-4" />} label={player.photo > 0 ? "Change photo" : "Add a photo"} onClick={() => fileRef.current?.click()} disabled={locked} />
            {player.photo > 0 && <Action icon={<ImageOff className="h-4 w-4" />} label="Remove photo" onClick={() => void send({ op: "photo_clear", kind: "p", id: player.id }, `${player.name}'s photo is removed.`, false)} disabled={locked} />}
            {!sold && !onBlock && <Action icon={<Shield className="h-4 w-4" />} label="Pre-select for a team" sub="An icon player, a captain: straight into that squad, never on the block" onClick={onRetain} disabled={locked} />}
            {sold && <Action icon={<Undo2 className="h-4 w-4" />} label={team ? `Release from ${team.name}` : "Release"} sub="Back on the list, money back in the purse" onClick={() => setStep("release")} disabled={locked} />}
            {!sold && !onBlock && <Action icon={<Trash2 className="h-4 w-4" />} label="Remove from the list" onClick={() => setStep("remove")} disabled={locked} danger />}
          </ul>
          {(onBlock || sold) && (
            <p className="mt-2.5 text-[13px] leading-snug text-primary-500">
              {onBlock ? "They are on the block now, so they can't be pre-selected or removed until the hammer falls." : `A player with a team can't be removed. Release them first if ${player.retained ? "pre-selecting them" : "the sale"} was a mistake.`}
            </p>
          )}
          <div className="mt-3">
            <ErrorLine>{err}</ErrorLine>
          </div>
        </>
      ) : step === "remove" ? (
        <div className="mt-4" role="group" aria-label={`Remove ${player.name}`}>
          <p className="text-[17px] font-bold leading-snug text-primary-900">Remove {player.name}?</p>
          <p className="mt-1 text-[14px] leading-snug text-primary-600">They are taken off the list. You can add them again later.</p>
          <div className="mt-4 flex flex-col gap-2 min-[420px]:flex-row-reverse">
            <button type="button" disabled={locked} onClick={() => void send({ op: "player_remove", id: player.id }, `${player.name} was taken off the list.`, true, (e) => (e === "bad" ? `${player.name} can't be removed now. They may already be with a team.` : null))} className={`${dangerBtn} min-[420px]:flex-1`}>
              {sending ? "Removing" : "Remove"}
            </button>
            <button type="button" disabled={sending} onClick={() => setStep("menu")} className={`${quietBtn} min-[420px]:flex-1`}>
              Keep on the list
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4" role="group" aria-label={`Release ${player.name}`}>
          <p className="text-[17px] font-bold leading-snug text-primary-900">
            Release {player.name}
            {team ? ` from ${team.name}` : ""}?
          </p>
          <p className="mt-1 text-[14px] leading-snug text-primary-600">
            They go back on the list as to come{player.price ? `, and ${money(player.price, unit)} goes back into ${team ? "its" : "the team's"} purse` : ""}.
          </p>
          <div className="mt-4 flex flex-col gap-2 min-[420px]:flex-row-reverse">
            <button type="button" disabled={locked} onClick={() => void send({ op: "release", id: player.id }, `${player.name} is back on the list.`, true, (e) => (e === "bad" ? `${player.name} isn't with a team any more.` : null))} className={`${primaryBtn} min-[420px]:flex-1`}>
              {sending ? "Releasing" : "Release"}
            </button>
            <button type="button" disabled={sending} onClick={() => setStep("menu")} className={`${quietBtn} min-[420px]:flex-1`}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
