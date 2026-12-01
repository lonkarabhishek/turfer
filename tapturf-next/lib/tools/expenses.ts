// Relative imports only (none), so the tools' tests run this (lib/tools/expenses.test.ts).

/**
 * The Match Expense Splitter (/tools/match-expense-splitter; the site owner,
 * 1 Dec 2026: "Match expense splitter with shareable expense summaries"):
 * who played, what was paid for and by whom, and from that what each
 * player owes and a short list of payments that settles it. Everything is worked
 * out here, on the phone; nothing is sent anywhere. A split can be shared
 * as plain text, and as a link that carries the split in the part of the
 * address after the # (which a browser never sends to a server).
 *
 * Whole rupees only. Everyone shares every expense equally. When the total
 * does not divide evenly, everyone owes the same round amount and one of
 * the players who paid covers the few rupees left over, said plainly.
 */

export const LIMITS = { players: 30, expenses: 12, name: 20, what: 24, title: 40, amount: 200_000 } as const;

export type Expense = {
  /** What it was for: "Turf", "Balls". */
  what: string;
  /** Whole rupees. */
  amount: number;
  /** Who paid: an index into players. */
  by: number;
};
export type Split = { title: string; players: string[]; expenses: Expense[] };

export type Transfer = { from: number; to: number; amount: number };
export type Settled = {
  total: number;
  /** What each player owes for the match. */
  each: number;
  /** Rupees left after an even split, covered by `covers` (0 when it divides evenly). */
  extra: number;
  /** Who covers the extra rupees: one of the players who paid. Null when nothing is left over. */
  covers: number | null;
  /** What each player paid, by index. */
  paid: number[];
  /** Paid less what they owe: above zero gets money back, below zero pays. */
  balance: number[];
  /** The payments that settle it, biggest first. */
  transfers: Transfer[];
};

const oneLine = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
const isRupees = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= LIMITS.amount;

/** A name as shown: the one typed, or "Player 3". */
export const nameOf = (split: Pick<Split, "players">, i: number): string => oneLine(split.players[i] ?? "").slice(0, LIMITS.name) || `Player ${i + 1}`;

/** The expenses that count: an amount, and a payer who is one of the players. */
export const counted = (split: Split): Expense[] => split.expenses.filter((e) => isRupees(e.amount) && Number.isInteger(e.by) && e.by >= 0 && e.by < split.players.length);

/** The payments that clear these balances: the biggest debt to the biggest credit, on down. */
function payments(balance: number[]): Transfer[] {
  const gets = balance.map((b, i) => ({ i, left: b })).filter((x) => x.left > 0).sort((a, b) => b.left - a.left || a.i - b.i);
  const pays = balance.map((b, i) => ({ i, left: -b })).filter((x) => x.left > 0).sort((a, b) => b.left - a.left || a.i - b.i);
  const transfers: Transfer[] = [];
  let g = 0;
  for (const p of pays) {
    while (p.left > 0 && g < gets.length) {
      const amount = Math.min(p.left, gets[g].left);
      transfers.push({ from: p.i, to: gets[g].i, amount });
      p.left -= amount;
      gets[g].left -= amount;
      if (gets[g].left === 0) g++;
    }
  }
  return transfers;
}

/** What each owes and the payments that settle it. Null with fewer than 2 players or nothing paid. */
export function settle(split: Split): Settled | null {
  const n = split.players.length;
  const rows = counted(split);
  if (n < 2 || n > LIMITS.players || !rows.length) return null;
  const paid = Array.from({ length: n }, () => 0);
  for (const e of rows) paid[e.by] += e.amount;
  const total = paid.reduce((a, b) => a + b, 0);
  const each = Math.floor(total / n);
  const extra = total - each * n;
  // Someone who paid covers the rupees left over, so everyone else owes one round amount: whoever of them leaves the
  // shortest list of payments (no "pays ₹1" beside a "pays ₹299"), and of those the one who paid the most.
  const payers = paid.map((amount, i) => ({ i, amount })).filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount || a.i - b.i);
  let best: { top: number; balance: number[]; transfers: Transfer[] } | null = null;
  for (const { i: top } of extra ? payers : payers.slice(0, 1)) {
    const balance = paid.map((p, i) => p - each - (i === top ? extra : 0));
    const transfers = payments(balance);
    if (!best || transfers.length < best.transfers.length) best = { top, balance, transfers };
  }
  if (!best) return null;
  const { top, balance, transfers } = best;
  return { total, each, extra, covers: extra ? top : null, paid, balance, transfers };
}

/** "₹1,800", India's grouping. */
export const rupees = (n: number): string => `₹${n.toLocaleString("en-IN")}`;

export const TOOL_PATH = "/tools/match-expense-splitter";
export const TOOL_URL = `https://www.tapturf.in${TOOL_PATH}`;

/** "8 players · ₹300 each". */
export const headline = (split: Split, s: Settled): string => `${rupees(s.total)} · ${split.players.length} players · ${rupees(s.each)} each`;

/** "Asha covers the last ₹2." when the total did not divide evenly. */
export const extraLine = (split: Split, s: Settled): string | null => (s.covers === null ? null : `${nameOf(split, s.covers)} covers the last ${rupees(s.extra)}.`);

/** Who paid what, biggest first: "Asha ₹1,800 (Turf)". */
export function paidLines(split: Split, s: Settled): string[] {
  const rows = counted(split);
  return s.paid
    .map((amount, i) => ({ i, amount }))
    .filter((x) => x.amount > 0)
    .sort((a, b) => b.amount - a.amount || a.i - b.i)
    .map(({ i, amount }) => {
      const whats = [...new Set(rows.filter((e) => e.by === i).map((e) => oneLine(e.what).slice(0, LIMITS.what)).filter(Boolean))];
      return `${nameOf(split, i)} ${rupees(amount)}${whats.length ? ` (${whats.join(", ")})` : ""}`;
    });
}

/** "Kiran pays Asha ₹300". */
export const transferLines = (split: Split, s: Settled): string[] => s.transfers.map((t) => `${nameOf(split, t.from)} pays ${nameOf(split, t.to)} ${rupees(t.amount)}`);

/**
 * The summary as plain text, for WhatsApp or any app: the total, who paid,
 * who pays whom, and the link that opens this split (or the tool).
 */
export function summaryText(split: Split, s: Settled, link: string = TOOL_URL): string {
  const title = oneLine(split.title).slice(0, LIMITS.title);
  const extra = extraLine(split, s);
  const settleUp = transferLines(split, s);
  return [
    `Match expenses${title ? `: ${title}` : ""}`,
    headline(split, s),
    ...(extra ? [extra] : []),
    "",
    "Paid by",
    ...paidLines(split, s).map((l) => `• ${l}`),
    "",
    ...(settleUp.length ? ["To settle", ...settleUp.map((l) => `• ${l}`)] : ["All settled: everyone paid their share."]),
    "",
    `Split on TapTurf: ${link}`,
  ].join("\n");
}

// ── A split in a link ───────────────────────────────────────────────────

type Wire = { t?: string; p: string[]; e: [string, number, number][] };

const toBase64Url = (s: string): string => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromBase64Url = (s: string): string | null => {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
};

/** A split with only what counts, trimmed to the limits: what a link carries and what the page keeps. */
export function tidy(split: Split): Split {
  const players = split.players.slice(0, LIMITS.players).map((p) => oneLine(String(p ?? "")).slice(0, LIMITS.name));
  return {
    title: oneLine(split.title ?? "").slice(0, LIMITS.title),
    players,
    expenses: counted({ ...split, players }).slice(0, LIMITS.expenses).map((e) => ({ what: oneLine(e.what ?? "").slice(0, LIMITS.what), amount: e.amount, by: e.by })),
  };
}

/** The part after "#s=": the split, small. */
export function encodeSplit(split: Split): string {
  const s = tidy(split);
  const wire: Wire = { ...(s.title ? { t: s.title } : {}), p: s.players, e: s.expenses.map((e) => [e.what, e.amount, e.by]) };
  return toBase64Url(JSON.stringify(wire));
}

/** A split from a link, or null for anything that is not one (never half read). */
export function decodeSplit(code: string): Split | null {
  if (typeof code !== "string" || !code || code.length > 6000) return null;
  const json = fromBase64Url(code);
  if (!json) return null;
  let w: unknown;
  try {
    w = JSON.parse(json);
  } catch {
    return null;
  }
  if (!w || typeof w !== "object" || Array.isArray(w)) return null;
  const o = w as Record<string, unknown>;
  if (o.t !== undefined && typeof o.t !== "string") return null;
  if (!Array.isArray(o.p) || o.p.length < 2 || o.p.length > LIMITS.players || !o.p.every((p) => typeof p === "string" && p.length <= LIMITS.name * 2)) return null;
  if (!Array.isArray(o.e) || !o.e.length || o.e.length > LIMITS.expenses) return null;
  const expenses: Expense[] = [];
  for (const row of o.e) {
    if (!Array.isArray(row) || row.length !== 3) return null;
    const [what, amount, by] = row as unknown[];
    if (typeof what !== "string" || what.length > LIMITS.what * 2 || !isRupees(amount) || typeof by !== "number" || !Number.isInteger(by) || by < 0 || by >= o.p.length) return null;
    expenses.push({ what, amount, by });
  }
  return tidy({ title: typeof o.t === "string" ? o.t : "", players: o.p as string[], expenses });
}

/** The link that opens this split. */
export const splitLink = (split: Split, base: string = TOOL_URL): string => `${base}#s=${encodeSplit(split)}`;

/** The split a page address carries (its part after the #), or null. */
export function splitFromHash(hash: string): Split | null {
  const m = /^#?s=([A-Za-z0-9_-]+)$/.exec(hash);
  return m ? decodeSplit(m[1]) : null;
}

/** Every word the tool says. Never a promise, and never the word for reserving a slot. */
export const EXPENSE_COPY = {
  title: "Match Expense Splitter",
  lead: "Add who played and what was paid. See what each player owes and who pays whom.",
  matchName: "Match name",
  matchHint: "Sunday football",
  players: "Players",
  playersHint: "Tap a name to change it.",
  addPlayer: "Add player",
  expenses: "Expenses",
  what: "What for",
  whatHint: "Turf",
  amount: "Amount",
  paidBy: "Paid by",
  addExpense: "Add expense",
  remove: "Remove",
  result: "The split",
  paid: "Paid by",
  settle: "To settle",
  settled: "All settled: everyone paid their share.",
  empty: "Add an amount to see the split.",
  share: "Share summary",
  whatsapp: "Share on WhatsApp",
  copy: "Copy summary",
  copied: "Summary copied",
  copyLink: "Copy link",
  linkCopied: "Link copied",
  reset: "Start over",
  opened: "This split was shared with you. Change anything and share it again.",
  kept: "Kept on this phone only. A shared link carries the names and amounts in the link itself.",
  quick: ["Turf", "Balls", "Water", "Bibs", "Umpire"],
} as const;

// ── What the page keeps on the phone ────────────────────────────────────

/** The split being typed, so a reload does not lose it. This browser only. */
export const DRAFT_KEY = "tapturf_expenses_v1";

/** A fresh split: six players, one empty expense paid by the first. */
export const freshSplit = (): Split => ({ title: "", players: Array.from({ length: 6 }, () => ""), expenses: [{ what: "Turf", amount: 0, by: 0 }] });

/**
 * What is kept: the split as typed (rows without an amount too, so the
 * form comes back as it was). Read back strictly; anything else is a fresh
 * split.
 */
export function readDraft(raw: string | null): Split | null {
  if (!raw || raw.length > 8000) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.title !== "string" || !Array.isArray(o.players) || o.players.length < 2 || o.players.length > LIMITS.players || !o.players.every((p) => typeof p === "string")) return null;
  if (!Array.isArray(o.expenses) || !o.expenses.length || o.expenses.length > LIMITS.expenses) return null;
  const expenses: Expense[] = [];
  for (const e of o.expenses as unknown[]) {
    if (!e || typeof e !== "object") return null;
    const r = e as Record<string, unknown>;
    if (typeof r.what !== "string" || typeof r.amount !== "number" || !Number.isInteger(r.amount) || r.amount < 0 || r.amount > LIMITS.amount || typeof r.by !== "number" || !Number.isInteger(r.by) || r.by < 0) return null;
    expenses.push({ what: oneLine(r.what).slice(0, LIMITS.what), amount: r.amount, by: Math.min(r.by, o.players.length - 1) });
  }
  return { title: oneLine(o.title).slice(0, LIMITS.title), players: (o.players as string[]).map((p) => oneLine(p).slice(0, LIMITS.name)), expenses };
}

/** A new number of players: names kept, and a payer who left becomes the first player. */
export function withPlayers(split: Split, n: number): Split {
  const count = Math.min(LIMITS.players, Math.max(2, Math.round(n)));
  const players = Array.from({ length: count }, (_, i) => split.players[i] ?? "");
  return { ...split, players, expenses: split.expenses.map((e) => (e.by < count ? e : { ...e, by: 0 })) };
}
