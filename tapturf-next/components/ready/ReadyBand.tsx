"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Users } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { cityInfo } from "@/lib/city";
import { readyCounts, readyMine, readyOff } from "@/lib/ready/client";
import { READY_COPY as C, countWords, indiaDay, readyLine, sportChips, type CityCount, type Ready, type ReadyMineResponse } from "@/lib/ready/ready";

/** The query key that says "open the form" after a sign-in. */
const WANT = "ready";

const ReadySheet = dynamic(() => import("./ReadySheet").then((m) => m.ReadySheet), { ssr: false });

/**
 * Ready to Play on the Games page (lib/ready/ready.ts): how many players
 * are ready in this city (or, with no city, across India), and the
 * player's own switch. The server draws the heading, one line and the
 * button; the numbers come from GET /api/ready/counts once the page is up
 * (one shared copy, a minute old at most) and take the place of that line,
 * in a block whose height is kept, so nothing under it moves. Never a
 * number that is not the real one: with nobody ready it says so.
 */
export function ReadyBand({ cityId, cityLabel }: { cityId: string | null; cityLabel: string | null }) {
  const { user, login, getToken } = useAuth();
  const token = useRef(getToken);
  useEffect(() => {
    token.current = getToken;
  });
  const [seen, setSeen] = useState<{ cities: CityCount[]; today: string } | null>(null);
  const [mine, setMine] = useState<ReadyMineResponse | null>(null);
  /** The India day the form was opened on; null while it is closed. */
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const userId = user?.id ?? null;

  useEffect(() => {
    let alive = true;
    void readyCounts().then((r) => alive && r && r.on && setSeen({ cities: r.cities, today: indiaDay(Date.now()) }));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      if (!userId) {
        setMine(null);
        return;
      }
      void readyMine(() => token.current()).then((r) => {
        if (!alive) return;
        setMine(r);
        // They tapped the button signed out and are back from the sign-in (the address carries ?ready=1): the form opens, and the address is put back.
        const url = new URL(window.location.href);
        if (url.searchParams.get(WANT) === "1") {
          url.searchParams.delete(WANT);
          window.history.replaceState(window.history.state, "", url);
          setOpen(indiaDay(Date.now()));
        }
      });
    }, 0);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [userId]);

  const here = cityId ? (seen?.cities.find((c) => c.city === cityId) ?? null) : null;
  const total = seen ? seen.cities.reduce((n, c) => n + c.n, 0) : 0;
  const ready: Ready | null = mine?.ready ?? null;
  const today = seen?.today ?? null;

  const headline = !seen ? C.pitch : cityId ? countWords(here?.n ?? 0, cityLabel) : countWords(total, null, seen.cities.length);
  const detail = !seen
    ? ""
    : cityId
      ? here
        ? sportChips(here)
            .map((s) => `${s.label} ${s.n}`)
            .join(" · ")
        : ready
          ? ""
          : C.first
      : seen.cities
          .slice(0, 4)
          .map((c) => `${cityInfo(c.city).label} ${c.n}`)
          .join(" · ");

  const start = () => {
    setNote("");
    if (!user) {
      // The sign-in comes back to this address: ?ready=1 says the form was asked for (nothing is kept on the device for it).
      const url = new URL(window.location.href);
      url.searchParams.set(WANT, "1");
      window.history.replaceState(window.history.state, "", url);
      login();
      return;
    }
    setOpen(indiaDay(Date.now()));
  };

  const turnOff = async () => {
    if (busy) return;
    setBusy(true);
    const ok = await readyOff(() => token.current());
    setBusy(false);
    if (ok) {
      setMine((m) => (m ? { ...m, ready: null } : m));
      setNote(C.offDone);
    } else setNote(C.failed);
  };

  return (
    <section aria-labelledby="ready-h" className="mb-5 rounded-2xl border border-primary-200 bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 id="ready-h" className="flex items-center gap-2 text-[16px] font-bold text-primary-900">
            <Users className="h-4 w-4 text-accent-600" aria-hidden />
            {C.title}
          </h2>
          <div className="mt-1 min-h-[2.75rem]" data-nosnippet>
            <p className="text-[15px] leading-snug text-primary-800">{headline}</p>
            {detail && <p className="mt-0.5 text-[13px] leading-snug text-primary-500">{detail}</p>}
          </div>
        </div>
        {ready && today ? (
          <div className="shrink-0 sm:max-w-[22rem] sm:text-right">
            <p className="text-[14px] font-semibold text-accent-700">{C.mine}</p>
            <p className="text-[13px] leading-snug text-primary-600 break-words">{readyLine(ready, today, cityInfo(ready.city).label)}</p>
            <div className="mt-2 flex gap-2 sm:justify-end">
              <button type="button" onClick={start} className="press-tight inline-flex h-11 items-center rounded-full border border-primary-300 bg-white px-4 text-[14px] font-semibold text-primary-900 hover:bg-primary-50 focus-neon">
                {C.change}
              </button>
              <button type="button" onClick={() => void turnOff()} disabled={busy} className="press-tight inline-flex h-11 items-center rounded-full px-4 text-[14px] font-semibold text-primary-700 hover:bg-primary-100 disabled:opacity-60 focus-neon">
                {C.off}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={start} className="press-tight inline-flex h-12 shrink-0 items-center justify-center rounded-full bg-primary-900 px-5 text-[15px] font-semibold text-white hover:bg-primary-800 focus-neon">
            {C.cta}
          </button>
        )}
      </div>
      {note && (
        <p role="status" className="mt-2 text-[13px] text-primary-600">
          {note}
        </p>
      )}
      {open && (
        <ReadySheet
          cityId={cityId}
          today={open}
          start={ready ?? mine?.last ?? null}
          onClose={() => setOpen(null)}
          onSaved={(r) => {
            setMine({ ready: r, last: r, on: true });
            setOpen(null);
            setNote(C.saved);
          }}
        />
      )}
    </section>
  );
}
