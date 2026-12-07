"use client";

import { useMemo } from "react";
import { qrMatrix, qrPath, qrSide } from "@/lib/qr/qr";
import { squadOf, teamMoney } from "@/lib/auction/rules";
import { OWNER_ROW, playingOwner } from "@/lib/auction/tags";
import type { Auction, Player, Team } from "@/lib/auction/types";
import { MedalPhoto, usePlayerCards } from "./PlayerCard";
import { Amount, RoleBadge, TeamMark, statsLine, teamOf } from "./ui";

/**
 * One player in a list: photo, name, role, and what became of them. On the dark stage. Inside <PlayerCards> a
 * tap opens the player's card, and a player tagged with a public TapTurf profile wears its best medal on the photo.
 */
export function PlayerRow({ auction, player, right, onPick }: { auction: Auction; player: Player; right?: React.ReactNode; onPick?: (p: Player) => void }) {
  const team = teamOf(auction, player.team);
  const stats = statsLine(player);
  const cards = usePlayerCards();
  const pick = onPick ?? (cards ? (p: Player) => cards.show(p.id) : undefined);
  const body = (
    <>
      <MedalPhoto code={auction.code} player={player} size={40} />
      <div className="min-w-0 flex-1 text-left">
        <p className="flex items-center gap-2 text-[15px] font-bold leading-tight">
          <span className="truncate">{player.name}</span>
          <RoleBadge role={player.role} />
        </p>
        <p className="truncate text-[12px]" style={{ color: "var(--au-dim)" }}>
          {[player.set, stats].filter(Boolean).join(" · ") || (player.stats.note ?? "")}
        </p>
      </div>
      <div className="shrink-0 text-right text-[13px]">
        {right ??
          (player.status === "sold" && team ? (
            <>
              <p className="font-extrabold">
                <Amount value={player.price} unit={auction.settings.unit} />
              </p>
              <p className="max-w-[9rem] truncate text-[11px] font-semibold" style={{ color: team.color }}>
                {player.retained ? "Pre-selected · " : ""}
                {team.name}
              </p>
            </>
          ) : player.status === "unsold" ? (
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white/60">Unsold</span>
          ) : auction.lot?.player === player.id ? (
            <span className="auction-gold-fill rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider">On the block</span>
          ) : (
            <>
              <p className="font-semibold text-white/80">
                <Amount value={player.base} unit={auction.settings.unit} />
              </p>
              <p className="text-[11px]" style={{ color: "var(--au-dim)" }}>
                base
              </p>
            </>
          ))}
      </div>
    </>
  );
  const cls = "flex w-full items-center gap-3 rounded-2xl px-2.5 py-2";
  return pick ? (
    <button type="button" onClick={() => pick(player)} className={`${cls} hover:bg-white/5 active:scale-[0.99]`}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** A team's squad: its money in one line, then its players, pre-selected ones first. */
export function SquadList({ auction, team, className = "" }: { auction: Auction; team: Team; className?: string }) {
  const squad = squadOf(auction, team.id);
  const m = teamMoney(team, auction.players, auction.settings);
  const unit = auction.settings.unit;
  // An owner who also plays leads the squad (lib/auction/tags.ts); known inside <PlayerCards>, which reads who plays.
  const cards = usePlayerCards();
  const po = playingOwner(team.owner, cards?.ownerPlays.includes(team.id) ?? false, squad);
  const ownerRow = po && po.player === null ? po : null;
  return (
    <div className={className}>
      <div className="flex items-center gap-3">
        <TeamMark code={auction.code} team={team} size={44} />
        <div className="min-w-0">
          <p className="truncate text-lg font-extrabold leading-tight">{team.name}</p>
          <p className="text-[12px]" style={{ color: "var(--au-dim)" }}>
            {m.squad}/{auction.settings.maxSquad} players · spent <Amount value={m.spent} unit={unit} /> · <Amount value={m.left} unit={unit} className="font-semibold text-white/90" /> left
          </p>
        </div>
      </div>
      {squad.length === 0 && !ownerRow ? (
        <p className="mt-3 text-sm" style={{ color: "var(--au-dim)" }}>
          No players yet.
        </p>
      ) : (
        <ol className="mt-2 divide-y divide-white/5">
          {ownerRow && (
            <li data-owner-row="" className="flex items-center gap-3 px-2.5 py-2">
              <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[15px] font-extrabold text-white ring-1 ring-white/20" style={{ background: team.color }}>
                {ownerRow.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold leading-tight">{ownerRow.name}</p>
                <p className="mt-0.5 text-[12px]" style={{ color: "var(--au-dim)" }}>
                  {OWNER_ROW.plays}
                </p>
              </div>
            </li>
          )}
          {squad.map((p) => (
            <li key={p.id}>
              <PlayerRow
                auction={auction}
                player={p}
                right={
                  <>
                    <p className="font-extrabold">
                      <Amount value={p.price} unit={unit} />
                    </p>
                    {p.retained && (
                      <p className="text-[11px]" style={{ color: "var(--au-dim)" }}>
                        pre-selected
                      </p>
                    )}
                    {po?.player === p.id && (
                      <p data-owner-row="" className="text-[11px]" style={{ color: "var(--au-dim)" }}>
                        {OWNER_ROW.tag}
                      </p>
                    )}
                  </>
                }
              />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** A link's QR code, drawn here: dark on white whatever is around it, so any camera reads it. */
export function QrCode({ url, size = 120, className = "" }: { url: string; size?: number | string; className?: string }) {
  const m = useMemo(() => qrMatrix(url), [url]);
  if (!m) return null;
  const side = qrSide(m);
  return (
    <svg viewBox={`0 0 ${side} ${side}`} role="img" aria-label="QR code" className={`rounded-lg bg-white ${className}`} style={{ width: size, height: "auto", aspectRatio: "1 / 1" }} shapeRendering="crispEdges">
      <rect width={side} height={side} fill="#fff" />
      <path d={qrPath(m)} fill="#0b0f1a" />
    </svg>
  );
}
