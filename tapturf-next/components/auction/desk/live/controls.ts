"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { bidCheck, bidChoices, money, setsOf, teamMoney, type TeamMoney } from "@/lib/auction/rules";
import { MAX_AMOUNT, type Auction, type AuctionError, type Lot, type Op, type Player, type Team, type Unit } from "@/lib/auction/types";
import { errorText, type Acted } from "../../api";
import { playerOf, teamOf } from "../../ui";
import type { DeskCtx } from "../types";

/**
 * Everything the auctioneer can do on the live tab, in one place, so a
 * button and its keyboard shortcut are the same call. Nothing here keeps
 * a copy of the auction: what is shown is worked out from the newest view
 * on every render, and every change is desk.run(op). What it does keep is
 * the desk's own: which amount is picked and which button is armed for
 * its second tap, and why the last tap was refused.
 */

/** How long a two-step button stays armed, and how soon after arming a second tap counts (a double tap must not confirm). */
export const ARM_MS = 3_200;
export const ARM_READY_MS = 350;
/** After a player comes up or goes down, the layout changes under the pointer: taps wait this long. */
const SETTLE_MS = 600;
const NOTE_MS = 7_000;
/** Which amount is picked: one of the three quick ones, or the typed one. */
export type Choice = number | "other";

/** What a team's button says and whether a tap records the bid. */
export type TeamState = { ok: boolean; lead: boolean; tag: string | null; why: string; m: TeamMoney };

/** expect: the event the button names (the bid, the lot's opening, the sale), sent with the undo so the server reverses that one or nothing. */
export type UndoInfo = { label: string; can: boolean; key: string | null; confirm: string; expect: number | null };

export type Controls = {
  auction: Auction;
  lot: Lot | null;
  player: Player | null;
  unit: Unit;
  /** A change is on its way (or the layout just changed): buttons wait. */
  wait: boolean;
  /** Why the last tap was refused, while a player is on the block (said in the line over the bid buttons). */
  note: string | null;
  /** The lot that an undo put back on the block (it comes back paused). */
  restored: boolean;

  choices: number[];
  pick: Choice;
  other: string;
  /** The amount a team's tap records, or null while "Other amount" does not hold one. */
  amount: number | null;
  amountWhy: string | null;
  choose: (i: Choice) => void;
  typeOther: (text: string) => void;
  teamState: (team: Team) => TeamState;

  /** The set the list is filtered to and a random draw is made from ("" for all). */
  set: string;
  /** The sets that still have a player to come, in list order. */
  sets: string[];
  setSet: (s: string) => void;

  /** Whether this two-step button is waiting for its second tap. */
  armed: (key: string | null) => boolean;
  /** The armed button's second tap counts now (a moment after the first, so a double tap never confirms). */
  armReady: boolean;
  soldKey: string | null;
  unsoldKey: string | null;
  finishKey: string;
  undoInfo: UndoInfo;

  bid: (team: Team) => void;
  pauseResume: () => void;
  extend: (seconds: number) => void;
  sold: () => void;
  unsold: () => void;
  undo: () => void;
  open: (player: number) => void;
  draw: () => void;
  back: () => void;
  finish: () => void;
  start: () => void;
  again: () => void;
};

/** The digits someone typed as a whole amount, or null. */
export function readAmount(text: string): number | null {
  const s = text.replace(/[,\s]/g, "");
  if (!/^\d{1,11}$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) && n >= 1 && n <= MAX_AMOUNT ? n : null;
}

/** What is missing before the auction can start, in words; null when it can. */
export function startMissing(a: Pick<Auction, "teams" | "players">): string | null {
  const teams = a.teams.length;
  const players = a.players.filter((p) => p.status === "upcoming").length;
  if (teams < 2 && players === 0) return "It needs at least 2 teams and a player to sell.";
  if (teams < 2) return teams === 0 ? "It needs at least 2 teams." : "It needs one more team: an auction takes at least 2.";
  if (players === 0) return "It needs at least one player to sell.";
  return null;
}

export function undoInfoOf(a: Auction): UndoInfo {
  const none: UndoInfo = { label: "Nothing to undo", can: false, key: null, confirm: "", expect: null };
  if (a.status !== "live") return none;
  if (a.lot) {
    // The feed is newest first: this lot's newest bid, or with no bid its opening. Not found (a very long feed): the server takes whatever is last.
    const lotNo = a.lot.no;
    const at = (k: "bid" | "open") => a.feed.find((f) => f.k === k && f.lot === lotNo)?.id ?? null;
    if (a.lot.bid !== null) return { label: "Undo last bid", can: true, key: null, confirm: "", expect: at("bid") };
    return { label: `Take ${playerOf(a, a.lot.player)?.name ?? "the player"} off the block`, can: true, key: null, confirm: "", expect: at("open") };
  }
  const last = a.last;
  if (!last) return none;
  const p = playerOf(a, last.player)?.name ?? "the player";
  if (last.k === "sold") {
    const t = teamOf(a, last.team)?.name ?? "the team";
    return { label: `Undo: ${p} sold to ${t}`, can: true, key: `undo:${last.id}`, confirm: `Confirm: undo ${p}'s sale to ${t}`, expect: last.id };
  }
  return { label: `Undo: ${p} unsold`, can: true, key: null, confirm: "", expect: last.id };
}

/** A button that needs two taps: the first arms it for about three seconds, the second (not a double tap) goes ahead. */
function useArm() {
  const [armed, setArmed] = useState<{ key: string; ready: boolean } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stop = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);
  const clear = useCallback(() => {
    stop();
    setArmed(null);
  }, [stop]);
  const arm = useCallback(
    (key: string) => {
      stop();
      setArmed({ key, ready: false });
      timers.current = [setTimeout(() => setArmed((a) => (a && a.key === key ? { key, ready: true } : a)), ARM_READY_MS), setTimeout(() => setArmed((a) => (a && a.key === key ? null : a)), ARM_MS)];
    },
    [stop],
  );
  useEffect(() => stop, [stop]);
  return { armed, arm, clear };
}

export function useControls(desk: DeskCtx): Controls {
  const { live, run, busy } = desk;
  const { auction, serverNow } = live;
  const lot = auction.lot;
  const unit = auction.settings.unit;
  const player = lot ? playerOf(auction, lot.player) : null;

  /*
   * Why something was refused. With a player on the block it is said in the line over the bid buttons, beside
   * what was tapped (the desk's own message would sit on top of the hammer); otherwise on the desk's message line.
   */
  const { say: deskSay } = desk;
  const lotNo = lot?.no ?? null;
  const [noted, setNoted] = useState<{ text: string; lot: number } | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** `at`: the lot it is about (null for nobody on the block); the lot on screen unless an answer says otherwise. */
  const say = useCallback(
    (text: string | null, at: number | null = lotNo) => {
      if (noteTimer.current) clearTimeout(noteTimer.current);
      if (text === null || at === null) setNoted(null);
      else {
        setNoted({ text, lot: at });
        noteTimer.current = setTimeout(() => setNoted(null), NOTE_MS);
      }
      if (text !== null && at === null) deskSay(text, "error");
    },
    [lotNo, deskSay],
  );
  useEffect(
    () => () => {
      if (noteTimer.current) clearTimeout(noteTimer.current);
    },
    [],
  );
  const note = noted && noted.lot === lotNo ? noted.text : null;

  /* When a player comes up or goes down the buttons under the pointer change: taps wait a moment. */
  const mode = `${auction.status}:${lot ? "lot" : "none"}`;
  const [settle, setSettle] = useState({ mode, on: false });
  if (settle.mode !== mode) setSettle({ mode, on: true });
  useEffect(() => {
    if (!settle.on) return;
    const t = setTimeout(() => setSettle((s) => ({ ...s, on: false })), SETTLE_MS);
    return () => clearTimeout(t);
  }, [settle.on, settle.mode]);

  const flying = useRef(false);
  const wait = busy || settle.on;
  /** One change. Says a refusal in the desk's own words (or the ones given for this answer). */
  const send = useCallback(
    async (op: Op, words?: Partial<Record<AuctionError, string>>): Promise<Acted | null> => {
      if (wait || flying.current) return null;
      flying.current = true;
      try {
        // Quiet, so the refusal can be said in this tab's own words where it has better ones.
        const r = await run(op, { quiet: true });
        if (r.ok) say(null);
        // A refusal can come with a view in which the lot is gone (the clock closed it): then the line over the bid buttons is gone too.
        else if (r.error !== "forbidden") say(words?.[r.error] ?? errorText(r.error, r.field), r.view ? (r.view.lot?.no ?? null) : lotNo);
        return r;
      } finally {
        flying.current = false;
      }
    },
    [run, say, wait, lotNo],
  );

  /* The amount a tap records: the next valid bid unless another is picked, and the next valid bid again whenever the lot's bid changes. */
  const bidKey = lot ? `${lot.no}:${lot.bid ?? "-"}` : "";
  const [picked, setPicked] = useState<{ key: string; i: Choice; other: string }>({ key: bidKey, i: 0, other: "" });
  // Forgotten for good when the bid changes (an undo back to the same bid must not bring an old typed amount back).
  if (picked.key !== bidKey) setPicked({ key: bidKey, i: 0, other: "" });
  const cur = picked.key === bidKey ? picked : { key: bidKey, i: 0 as Choice, other: "" };
  const choices = useMemo(() => (lot ? bidChoices(auction, lot) : []), [auction, lot]);
  const floor = choices[0] ?? 0;
  const typed = readAmount(cur.other);
  const amount = !lot ? null : cur.i === "other" ? (typed !== null && typed >= floor ? typed : null) : (choices[cur.i] ?? floor);
  const amountWhy = !lot || cur.i !== "other" || amount !== null ? null : cur.other.trim() === "" ? `Type an amount of at least ${money(floor, unit)}.` : `The amount must be at least ${money(floor, unit)}, the next valid bid.`;
  // Picking or typing an amount also clears the last refusal: it was about the amount before.
  const choose = useCallback(
    (i: Choice) => {
      say(null);
      setPicked((p) => ({ key: bidKey, i, other: p.key === bidKey ? p.other : "" }));
    },
    [bidKey, say],
  );
  const typeOther = useCallback(
    (text: string) => {
      say(null);
      setPicked({ key: bidKey, i: "other", other: text.replace(/[^\d,\s]/g, "").slice(0, 14) });
    },
    [bidKey, say],
  );

  const teamState = useCallback(
    (team: Team): TeamState => {
      const m = teamMoney(team, auction.players, auction.settings);
      if (!lot) return { ok: false, lead: false, tag: null, why: "Nobody is on the block.", m };
      if (lot.team === team.id) return { ok: false, lead: true, tag: "Leading", why: `${team.name} already has the highest bid.`, m };
      const why = bidCheck(auction, team, amount ?? floor, serverNow());
      switch (why) {
        case "ok":
          return amount === null ? { ok: false, lead: false, tag: "Set an amount", why: "Type the amount first.", m } : { ok: true, lead: false, tag: null, why: "", m };
        case "paused":
          return { ok: false, lead: false, tag: "Paused", why: "The auction is paused. Resume to take bids.", m };
        case "squad":
          return { ok: false, lead: false, tag: "Squad full", why: `${team.name}'s squad is full.`, m };
        case "purse":
          return { ok: false, lead: false, tag: "Can't afford", why: `${team.name} can't afford ${money(amount ?? floor, unit)}: the most it can bid is ${money(m.maxBid, unit)}.`, m };
        case "closed":
          return { ok: false, lead: false, tag: "Time is up", why: "Bidding on this player has closed.", m };
        default:
          return { ok: false, lead: false, tag: "Amount too low", why: `The amount must be at least ${money(floor, unit)}.`, m };
      }
    },
    [auction, lot, amount, floor, serverNow, unit],
  );

  /* The set picked for the list and the draw; a set whose last player has gone is no longer one. */
  const [setChosen, setSet] = useState("");
  const sets = useMemo(() => setsOf(auction.players.filter((p) => p.status === "upcoming")).filter((s) => s !== ""), [auction.players]);
  const set = setChosen && sets.includes(setChosen) ? setChosen : "";
  const { armed: armedNow, arm, clear } = useArm();
  const armed = useCallback((key: string | null) => key !== null && armedNow?.key === key, [armedNow]);
  /** First tap arms and answers false; a second tap while armed answers true. */
  const twoStep = useCallback(
    (key: string): boolean => {
      if (armedNow?.key === key) {
        if (!armedNow.ready) return false;
        clear();
        return true;
      }
      arm(key);
      return false;
    },
    [armedNow, arm, clear],
  );

  const soldKey = lot && lot.team !== null && lot.bid !== null ? `sold:${lot.no}:${lot.bid}:${lot.team}` : null;
  const unsoldKey = lot && lot.team === null ? `unsold:${lot.no}:${lot.player}` : null;
  const finishKey = "finish";
  const undoInfo = useMemo(() => undoInfoOf(auction), [auction]);

  /* After an undo puts a sold or unsold player back, the lot waits paused: say so until it is resumed. */
  const [restoredLot, setRestoredLot] = useState<number | null>(null);
  const restored = !!lot && auction.paused && restoredLot === lot.no;

  const ALREADY = "That was already done. The desk is up to date now.";

  const bid = useCallback(
    (team: Team) => {
      if (!lot || wait) return;
      const s = teamState(team);
      if (!s.ok || amount === null) return say(s.why);
      void send({ op: "bid", player: lot.player, team: team.id, amount });
    },
    [lot, wait, teamState, amount, say, send],
  );
  const pauseResume = useCallback(() => {
    if (auction.status !== "live") return;
    const resume = auction.paused;
    void send({ op: resume ? "resume" : "pause" }, { bad: ALREADY }).then((r) => {
      if (r?.ok && resume) setRestoredLot(null);
    });
  }, [auction.status, auction.paused, send]);
  const extend = useCallback(
    (seconds: number) => {
      if (!lot) return;
      void send({ op: "extend", seconds }, { bad: "There is no clock to add time to." });
    },
    [lot, send],
  );
  const sold = useCallback(() => {
    if (!lot || wait) return;
    if (!soldKey) return say("Sold needs a highest bid. With no bid, the player goes unsold.");
    if (twoStep(soldKey)) void send({ op: "sold", player: lot.player }, { none: "Sold needs a highest bid. With no bid, the player goes unsold." });
  }, [lot, wait, soldKey, say, twoStep, send]);
  const unsold = useCallback(() => {
    if (!lot || wait) return;
    if (!unsoldKey) return say("There is a bid on this player. Sell, or undo the bid first.");
    if (twoStep(unsoldKey)) void send({ op: "unsold", player: lot.player }, { leader: "There is a bid on this player. Sell, or undo the bid first." });
  }, [lot, wait, unsoldKey, say, twoStep, send]);
  const undo = useCallback(() => {
    if (wait || auction.status !== "live") return;
    if (!undoInfo.can) return say("There is nothing to undo.");
    if (undoInfo.key && !twoStep(undoInfo.key)) return;
    const hadLot = !!lot;
    // The undo names what the button said. If a phone's bid landed or the clock moved on first, nothing is reversed and the desk shows what is last now.
    const words = { none: "There is nothing to undo.", closed: "The auction is not running, so there is nothing to undo.", moved: "Something changed just before that tap, so nothing was undone. Check what the button says now." };
    void send(undoInfo.expect !== null ? { op: "undo", expect: undoInfo.expect } : { op: "undo" }, words).then((r) => {
      if (r?.ok && !hadLot && r.view?.lot && r.view.paused) setRestoredLot(r.view.lot.no);
    });
  }, [wait, auction.status, undoInfo, say, twoStep, lot, send]);
  const open = useCallback((id: number) => void send({ op: "open", player: id }, { bad: "That player is no longer waiting. The list is up to date now.", busy: "Someone is on the block already. Finish with them first." }), [send]);
  const draw = useCallback(() => {
    if (auction.status !== "live" || lot) return;
    void send({ op: "draw", set: set || null }, { none: set ? `No players left to come in ${set}.` : "No players left to come. Put unsold players back on the list, or finish.", busy: "Someone is on the block already. Finish with them first." });
  }, [auction.status, lot, set, send]);
  const back = useCallback(() => void send({ op: "back" }, { none: "There are no unsold players to put back." }), [send]);
  const finish = useCallback(() => {
    if (wait) return;
    if (lot) return say("Finish with the player on the block first.");
    if (twoStep(finishKey)) void send({ op: "finish" }, { bad: ALREADY });
  }, [wait, lot, say, twoStep, send]);
  const start = useCallback(() => {
    const missing = startMissing(auction);
    void send({ op: "start" }, { none: missing ?? "It needs at least 2 teams and a player to sell.", bad: ALREADY });
  }, [auction, send]);
  const again = useCallback(() => void send({ op: "again" }, { bad: ALREADY }), [send]);

  return {
    auction,
    lot,
    player,
    unit,
    wait,
    note,
    restored,
    choices,
    pick: cur.i,
    other: cur.other,
    amount,
    amountWhy,
    choose,
    typeOther,
    teamState,
    set,
    sets,
    setSet,
    armed,
    armReady: armedNow?.ready ?? false,
    soldKey,
    unsoldKey,
    finishKey,
    undoInfo,
    bid,
    pauseResume,
    extend,
    sold,
    unsold,
    undo,
    open,
    draw,
    back,
    finish,
    start,
    again,
  };
}
