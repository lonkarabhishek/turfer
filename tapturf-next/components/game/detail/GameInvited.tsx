"use client";

import { useEffect, useRef, useState } from "react";
import { MailOpen } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { answerInvite, myInvite } from "@/lib/ready/client";
import { INVITE_COPY as C, answerText, type MyInvite } from "@/lib/ready/invites";

/**
 * "You're invited": the invited player's card on the game's page
 * (lib/ready/invites.ts). The page is opened from the invitation's alert,
 * whose link ends in #invited; only then is the caller's own invitation
 * read (one small read), so an ordinary view of a game costs nothing more.
 * "I'm in" makes them a player at once while a spot is free; "Can't make
 * it" ends it. onAnswered: the page keeps the words, and reads the game
 * and its lineup again when they are in.
 */
export function GameInvited({
  gameId,
  enabled,
  said,
  onAnswered,
}: {
  gameId: string;
  /** Signed in, not the host, not in the game, and the game can still be joined. */
  enabled: boolean;
  /** What the page was told after an answer: kept by the page, which may draw itself again once they are in. */
  said: string;
  onAnswered: (text: string, joined: boolean) => void;
}) {
  const { getToken } = useAuth();
  const token = useRef(getToken);
  useEffect(() => {
    token.current = getToken;
  });
  const [mine, setMine] = useState<{ gameId: string; invite: MyInvite } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!enabled || window.location.hash !== "#invited") return;
    let alive = true;
    void myInvite(() => token.current(), gameId).then((invite) => alive && invite && setMine({ gameId, invite }));
    return () => {
      alive = false;
    };
  }, [gameId, enabled]);

  const invite = mine && mine.gameId === gameId ? mine.invite : null;
  if (!invite && !said) return null;

  const answer = async (yes: boolean) => {
    if (busy) return;
    setBusy(true);
    const r = answerText(await answerInvite(() => token.current(), gameId, yes));
    setBusy(false);
    if (r.done) setMine(null);
    onAnswered(r.text, r.joined);
  };

  return (
    <section id="invited" aria-labelledby="invited-h" className="rounded-2xl border border-accent-500/40 bg-accent-50 p-4" style={{ scrollMarginTop: "4.5rem" }}>
      <h2 id="invited-h" className="flex items-center gap-2 text-[16px] font-bold text-primary-900">
        <MailOpen className="h-5 w-5 shrink-0 text-accent-700" aria-hidden />
        {C.cardTitle}
      </h2>
      {invite && (
        <>
          <p className="mt-1 text-[14px] leading-snug text-primary-800">{C.cardLine(invite.by)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void answer(true)} className="h-11 rounded-full bg-accent-600 px-5 text-[15px] font-semibold text-white hover:bg-accent-700 disabled:opacity-60">
              {C.yes}
            </button>
            <button type="button" disabled={busy} onClick={() => void answer(false)} className="h-11 rounded-full border border-primary-300 bg-white px-5 text-[15px] font-semibold text-primary-900 hover:bg-primary-50 disabled:opacity-60">
              {C.no}
            </button>
          </div>
        </>
      )}
      {said && (
        <p role="status" className="mt-2 text-[14px] text-primary-800">
          {said}
        </p>
      )}
    </section>
  );
}
