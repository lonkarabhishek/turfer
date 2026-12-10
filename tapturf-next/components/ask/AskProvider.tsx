"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { getCityPref, type CityId } from "@/lib/city";
import { getUserLocation, type Coords } from "@/lib/utils/location";
import type { Turf } from "@/types/turf";
import type { Game } from "@/types/game";
import type { BlogAnswer } from "@/lib/ask/blogTypes";
import type { AskVisuals, CardPrices } from "@/lib/ask/visuals";
import type { AskView } from "@/lib/ask/tournamentData";
import { runTournamentAction, type TournamentAction } from "@/lib/ask/pageActor";

export type AskResponse = {
  /** On a tournament's page: a change the message asks for, which the organiser's own phone makes (lib/ask/pageActor.ts). */
  action?: TournamentAction;
  query: string;
  intent: "find_turf" | "find_game" | "compare" | "question" | "create_game" | "tool" | "other" | "blog" | "live" | "tournament" | "owner";
  summary: string;
  reply: string;
  followups: string[];
  source: "claude" | "keywords";
  /** 10: router v10 read it (its filters below); absent for v9. */
  router?: number;
  filters: {
    city: string | null;
    sport: string | null;
    areas: string[];
    maxPrice: number | null;
    time: string | null;
    when: string | null;
    skill: string | null;
    open24x7: boolean;
    wantsNearby: boolean;
    needs: string[];
    players: number | null;
    sort: string;
    // Router v10's (lib/ai/ask.ts AskFiltersV10); none on a v9 answer.
    claimed?: boolean;
    ownerPrices?: boolean;
    withPhotos?: boolean;
    playerReviews?: boolean;
    /** "now" or "HH:MM". */
    openAt?: string | null;
    freeToJoin?: boolean;
    turfBooked?: boolean;
    /** A free hours answer (lib/ask/freeHours.ts): the cards are turfs whose owners marked hours free. */
    freeHours?: boolean;
  };
  memo: Record<string, unknown>;
  needsLocation: boolean;
  freeLeft: number | null;
  relaxed: string[];
  total: number;
  failed?: boolean;
  turfs?: (Turf & { distanceKm?: number })[];
  /**
   * find_turf: headed rows over `turfs`, in order ("Closest" in Nashik 2,
   * "Dribble Den" in Bangalore 1), each read "<label> in <place>".
   * Missing: one row, as before.
   */
  rows?: { label: string; place?: string; count: number }[];
  games?: (Game & { distanceKm?: number })[];
  missing?: string[];
  /** The model's words about a comparison. rows: replies saved before 30 Oct, whose table it wrote; the table is now visuals.compare. */
  compare?: { verdict: string; rows?: { label: string; values: string[] }[]; best_for: string[]; caveats: string | null } | null;
  /** The pictures under the reply, picked from the reading and filled from our rows (lib/ask/cards.ts); drawn after visualsToDraw. */
  visuals?: AskVisuals;
  /** find_turf with a sport: the cards' prices where the sport's rule changes them (lib/ask/cards.ts cardPrices), read with cardPriceOf. */
  cardPrices?: CardPrices;
  /** A free hours answer: each card's free times its owner marked, by turf id (lib/availability/free.ts FreeCard), read with freeLine. */
  freeSlots?: Record<string, unknown>;
  /** link: under an answer about what people say, the venue's Google reviews ("Read Google reviews"). */
  answer?: { answer: string; covered: boolean; link?: { label: string; href: string } } | null;
  /** For create_game: the sentence to draft the wizard from. */
  draft?: string;
  /** For tool: the free cricket tool that fits, or the player auction (lib/ask/auctionHelp.ts). note: said after the tagline in place of "Free, no sign-in." */
  tool?: { slug: string; name: string; tagline: string; href: string; note?: string };
  /** For blog: the short version of the article on screen, or an answer about it, with its sources. */
  blog?: BlogAnswer;
  /** For owner: a turf owner's question (lib/ask/ownerHelp.ts): the steps under the reply, what is said after them, and the buttons (myTapturf, a turf's claim link, our email). */
  owner?: {
    kind: string;
    about: string;
    steps: string[];
    notes: string[];
    links: { label: string; href: string; primary?: boolean }[];
    /** The card offers "Send your turf's details" (components/ask/ListingForm.tsx): the name typed and the city asked about, and whether the form starts open. */
    send?: { name: string | null; city: string | null; open: boolean };
  };
  /** For live: the live score it was answered from (lib/ask/live.ts), and its last update in India's time ("7:41 pm"). */
  live?: { code: string; state: string; asOf: string | null };
  /** For tournament: the tournament it was answered from (lib/ask/tournament.ts), which of the usual questions it was read as ("other": the model phrased the facts), and whether it has a ball-by-ball scorecard. */
  tournament?: { code: string; state: string; kind: string; scored?: boolean };
  /** For tournament: tiles, bars and tables worked out from the scorecards for this answer (lib/ask/tournamentData.ts), drawn under the reply (AskViews). */
  views?: AskView[];
};

/** `retry`: the error offers Try again (too slow, no connection, server error). `tries`: times Try again was pressed. */
export type Turn = { id: string; user: string; res: AskResponse | null; error?: string; retry?: boolean; tries?: number; at: number };
/** blog.questions: the article's own FAQ questions, offered as chips. blog.charts: it has tables or numbers worth a chart. */
export type PageContext = {
  turf?: { id: string; name: string } | null;
  city?: CityId | null;
  blog?: { slug: string; title: string; questions?: string[]; charts?: boolean } | null;
  /** A turf list (/turfs, /c/<city>/turfs): the pill offers, once, to answer turf questions. */
  listing?: boolean;
  /**
   * A live score page (/live/<code>): questions are about that match, and
   * asking takes a sign-in (no free answers here). chips: what to ask,
   * for the match as it stands (lib/ask/live.ts liveAskChips).
   */
  live?: { code: string; chips: string[] } | null;
  /**
   * A tournament's page (/tournament/<code>): questions are about that
   * tournament, answered from its table and scorecards, and asking takes
   * a sign-in as on a live score page. chips: what to ask, from what the
   * tournament has (lib/ask/tournamentKind.ts tournamentAskChips).
   */
  tournament?: { code: string; chips: string[] } | null;
};

type Ctx = {
  open: boolean;
  openPanel: (prefill?: string) => void;
  closePanel: () => void;
  turns: Turn[];
  busy: boolean;
  send: (text: string) => Promise<void>;
  /** Asks a failed turn's message again, in the same turn. */
  retry: (id: string) => void;
  reset: () => void;
  requestLocation: () => Promise<void>;
  locating: boolean;
  hasLocation: boolean;
  pageContext: PageContext;
  setPageContext: (c: PageContext) => void;
  draft: string;
  setDraft: (v: string) => void;
  signedIn: boolean;
  pending: string | null;
  freeLeft: number | null;
  signIn: () => void;
};

const AskCtx = createContext<Ctx | null>(null);
const STORE = "tapturf_ask_thread_v1";
const PENDING = "tapturf_ask_pending";
const ANON = "tapturf_ask_anon";

/** Browser id for the free-answer allowance; survives reloads. The tournament setup helper counts against the same allowance (components/tournament/TournamentAssist.tsx). */
export function anonId(): string {
  try {
    let v = localStorage.getItem(ANON);
    if (!v) {
      v = crypto.randomUUID();
      localStorage.setItem(ANON, v);
    }
    return v;
  } catch {
    return crypto.randomUUID();
  }
}
const MAX_TURNS = 30;
/** Past this the answer is not coming (the database is struggling): stop waiting and offer Try again. */
const TIMEOUT = 25_000;
/** On an article the answer can take a web search after reading it (the route allows 60s). */
const ARTICLE_TIMEOUT = 45_000;
const TOO_SLOW = "This is taking too long on our side. Try again in a moment.";
const OFFLINE = "Couldn't reach TapTurf just now. Check your connection and try again.";
const TROUBLE = "I'm having trouble right now. Try again in a moment.";

/** The last three answered turns, sent so follow-ups work. */
const historyOf = (turns: Turn[]) =>
  turns
    .filter((t) => t.res)
    .slice(-3)
    .map((t) => ({ user: t.user, reply: t.res!.reply, filters: t.res!.memo }));

/**
 * One conversation for the whole site. The thread survives navigation
 * (sessionStorage) so you can ask on the home page, open a turf, and
 * keep going. The server gets the last three turns and the page you
 * are on, so "does this one have parking" works.
 */
export function AskProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [draft, setDraft] = useState("");
  const [pageContext, setPageContext] = useState<PageContext>({});
  const { user, login } = useAuth();
  // A message typed while signed out waits here and goes once they're in.
  const [pending, setPending] = useState<string | null>(null);
  /** Free answers left today while signed out; null until the first reply or when signed in. */
  const [freeLeft, setFreeLeft] = useState<number | null>(null);
  const locRef = useRef<Coords | null>(null);
  const [hasLocation, setHasLocation] = useState(false);
  const hydrated = useRef(false);
  // Tapping a turf or game inside the chat navigates; the sheet closes
  // so the new page is not hidden behind it. The thread is kept.
  const pathname = usePathname();
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    const t = setTimeout(() => setOpen(false), 0);
    return () => clearTimeout(t);
  }, [pathname]);

  // Restore the thread once on the client.
  useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
    try {
      const raw = sessionStorage.getItem(STORE);
      if (raw) {
        const saved = JSON.parse(raw) as Turn[];
        if (Array.isArray(saved)) setTurns(saved.filter((t) => t.res).slice(-MAX_TURNS));
      }
      // Google sign-in is a full page round trip; the message they typed
      // before it comes back with them.
      const p = sessionStorage.getItem(PENDING);
      if (p) {
        setPending(p);
        setOpen(true);
      }
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    try {
      if (pending) sessionStorage.setItem(PENDING, pending);
      else sessionStorage.removeItem(PENDING);
    } catch {
      /* ignore */
    }
  }, [pending]);
  useEffect(() => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(turns.filter((t) => t.res).slice(-MAX_TURNS)));
    } catch {
      /* ignore */
    }
  }, [turns]);

  /** Fetches the answer for turn `id` and fills it in, or leaves an error on it. */
  const ask = useCallback(
    async (id: string, q: string, history: ReturnType<typeof historyOf>, loc?: Coords | null) => {
      setBusy(true);
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), pageContext.blog ? ARTICLE_TIMEOUT : TIMEOUT);
      // Worth a Try again: too slow, no connection, or the server failing.
      let retry = false;
      try {
        const params = new URLSearchParams({ q });
        if (user) params.set("uid", user.id);
        else params.set("aid", anonId());
        const city = pageContext.city ?? getCityPref();
        if (city) params.set("city", city);
        const at = loc ?? locRef.current;
        if (at) {
          params.set("lat", at.lat.toFixed(4));
          params.set("lng", at.lng.toFixed(4));
        }
        if (history.length) params.set("h", JSON.stringify(history));
        // live only on a live score page and tournament only on a tournament's, so every other page sends what it always did.
        const live = pageContext.live?.code ?? null;
        const tournament = pageContext.tournament?.code ?? null;
        if (pageContext.turf || pageContext.city || pageContext.blog || live || tournament)
          params.set(
            "ctx",
            JSON.stringify({
              turf: pageContext.turf?.name ?? null,
              turfId: pageContext.turf?.id ?? null,
              city: pageContext.city ?? null,
              blog: pageContext.blog?.slug ?? null,
              ...(live ? { live } : {}),
              ...(tournament ? { tournament } : {}),
            }),
          );
        let r: Response;
        try {
          r = await fetch(`/api/ask?${params}`, { signal: ctl.signal });
        } catch {
          retry = true;
          throw new Error(OFFLINE);
        }
        if (r.status === 429) throw new Error("That's a lot of questions in a row. Give it a few minutes.");
        if (r.status === 401) {
          // Free answers used up: keep the message and show the sign-in card. On a live score page
          // (live: true) the sign-in is that page's rule only, and the free answers elsewhere stay.
          const liveRule = ((await r.json().catch(() => null)) as { live?: unknown } | null)?.live === true;
          if (!liveRule) setFreeLeft(0);
          setPending(q);
          setTurns((prev) => prev.filter((t) => t.id !== id));
          return;
        }
        if (!r.ok) {
          retry = true;
          throw new Error(TROUBLE);
        }
        const data = (await r.json()) as AskResponse;
        if (!user) setFreeLeft(data.freeLeft);
        // The search broke on our side (the reply is only its opening line): same as a 500.
        if (data.failed) {
          retry = true;
          throw new Error(TROUBLE);
        }
        // On a tournament's page the answer may carry a change to make (lib/ask/pageActor.ts): when this phone runs
        // that tournament its page makes it, and what it did is the answer.
        if (data.action) {
          const done = await runTournamentAction(data.action);
          if (done) data.reply = done;
        }
        setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, res: data } : t)));
      } catch (e) {
        const slow = ctl.signal.aborted;
        const msg = slow ? TOO_SLOW : (e as Error).message || "Something went wrong.";
        setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, error: msg, retry: slow || retry } : t)));
      } finally {
        clearTimeout(timer);
        setBusy(false);
      }
    },
    [pageContext, user],
  );

  // On a live score page, and on a tournament's, asking takes a sign-in: no free answers there (the server says the same).
  const onLive = !!pageContext.live || !!pageContext.tournament;
  const send = useCallback(
    async (text: string, loc?: Coords | null) => {
      const q = text.trim();
      if (q.length < 1 || busy) return;
      if (!user && (freeLeft === 0 || onLive)) {
        // Out of free answers, or on a live page: park the message, show the sign-in card.
        setPending(q);
        setDraft("");
        return;
      }
      setDraft("");
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setTurns((prev) => [...prev, { id, user: q, res: null, at: Date.now() }].slice(-MAX_TURNS));
      await ask(id, q, historyOf(turns), loc);
    },
    [busy, turns, user, freeLeft, onLive, ask],
  );

  // Try again: the same message in the same turn, so no second bubble.
  const retry = useCallback(
    (id: string) => {
      const turn = turns.find((t) => t.id === id);
      // Out of free answers (or signed out on a live page): the server would refuse it, so the sign-in card takes over.
      if (busy || !turn?.error || (!user && (freeLeft === 0 || onLive))) return;
      setTurns((prev) => prev.map((t) => (t.id === id ? { id, user: t.user, res: null, tries: (t.tries ?? 0) + 1, at: Date.now() } : t)));
      void ask(id, turn.user, historyOf(turns.filter((t) => t.id !== id)));
    },
    [busy, turns, user, freeLeft, onLive, ask],
  );

  // Signed in: the allowance no longer applies.
  useEffect(() => {
    if (user) setFreeLeft(null);
  }, [user]);

  // Signed in with a message waiting: send it now.
  useEffect(() => {
    if (user && pending && !busy) {
      const q = pending;
      setPending(null);
      void send(q);
    }
  }, [user, pending, busy, send]);

  const requestLocation = useCallback(async () => {
    setLocating(true);
    try {
      const me = await getUserLocation();
      locRef.current = me;
      setHasLocation(true);
      const last = [...turns].reverse().find((t) => t.res?.needsLocation);
      if (last) {
        setTurns((prev) => prev.filter((t) => t.id !== last.id));
        await send(last.user, me);
      }
    } catch {
      setTurns((prev) => [...prev, { id: `${Date.now()}-loc`, user: "Use my location", res: null, error: "Couldn't get your location. Name an area instead.", at: Date.now() }]);
    } finally {
      setLocating(false);
    }
  }, [turns, send]);

  const openPanel = useCallback(
    (prefill?: string) => {
      setOpen(true);
      if (prefill && prefill.trim()) void send(prefill);
    },
    [send],
  );
  const closePanel = useCallback(() => setOpen(false), []);
  const reset = useCallback(() => {
    setTurns([]);
    setDraft("");
    try {
      sessionStorage.removeItem(STORE);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo<Ctx>(
    () => ({ open, openPanel, closePanel, turns, busy, send: (t) => send(t), retry, reset, requestLocation, locating, hasLocation, pageContext, setPageContext, draft, setDraft, signedIn: !!user, pending, freeLeft, signIn: login }),
    [open, openPanel, closePanel, turns, busy, send, retry, reset, requestLocation, locating, hasLocation, pageContext, draft, user, pending, freeLeft, login],
  );
  return <AskCtx.Provider value={value}>{children}</AskCtx.Provider>;
}

export function useAsk(): Ctx {
  const v = useContext(AskCtx);
  if (!v) throw new Error("useAsk outside AskProvider");
  return v;
}
