"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ownerToken, saveOwner, tokenFromHash } from "@/lib/auction/store";
import { myTeamLink, ownerTeam } from "../api";

/**
 * Which team this phone bids for. The organiser's link carries the team's
 * token after the # (so it never reaches a server log); on the first open
 * it is kept on the phone and taken out of the address, so a screenshot or
 * a forwarded address does not carry it, and a reload still works. The
 * server says which team the token is for; nothing here decides that.
 * With no link on this phone, or one that stopped working, a signed-in
 * owner the organiser tagged gets their team's link from the server
 * (myTeamLink, which checks the sign-in and the tag) and it is kept the
 * same way.
 */

export type OwnerLink =
  | { state: "checking" }
  /** No link was ever opened on this phone. */
  | { state: "none" }
  /** The link is not a team's (any more): the organiser may have made a new one. */
  | { state: "forbidden" }
  | { state: "gone" }
  /** TapTurf could not be reached; it is asked again by itself. */
  | { state: "unavailable" }
  | { state: "ok"; token: string; team: number };

const RETRY_MS = 4_000;

export function useOwnerLink(code: string): { link: OwnerLink; lost: () => void; recheck: () => void } {
  const [link, setLink] = useState<OwnerLink>({ state: "checking" });
  const [round, setRound] = useState(0);
  // The token in hand (storage may be blocked), and the one this phone had before a new link was opened.
  const held = useRef<string | null>(null);
  const before = useRef<string | null>(null);

  useEffect(() => {
    let off = false;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      if (off) return;
      const fromLink = tokenFromHash(window.location.hash);
      if (fromLink) {
        const had = held.current ?? ownerToken(code);
        if (had && had !== fromLink) before.current = had;
        const kept = saveOwner(code, fromLink);
        held.current = fromLink;
        // The same page without the token; the router's own state is kept. Where the phone can't keep it (storage blocked), the address is all there is, so it stays for a reload.
        if (kept) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      }
      let token = held.current ?? ownerToken(code);
      if (!token) {
        // Tagged as this team's owner by the organiser: the server hands the link to the signed-in owner.
        const mine = await myTeamLink(code);
        if (off) return;
        if (!mine) {
          setLink({ state: "none" });
          return;
        }
        saveOwner(code, mine.token);
        token = mine.token;
      }
      held.current = token;
      let got = await ownerTeam(code, token);
      let used = token;
      if (off) return;
      // An old link opened by mistake over a working one: the working one still stands.
      if ("error" in got && got.error === "forbidden" && before.current && before.current !== token) {
        const old = before.current;
        const again = await ownerTeam(code, old);
        if (off) return;
        if ("team" in again) {
          saveOwner(code, old);
          held.current = old;
          before.current = null;
          got = again;
          used = old;
        }
      }
      if ("team" in got) {
        setLink({ state: "ok", token: used, team: got.team });
        return;
      }
      if (got.error === "forbidden") {
        // A new link was made since: a tagged owner gets the new one from the server.
        const mine = await myTeamLink(code);
        if (off) return;
        if (mine && mine.token !== used) {
          saveOwner(code, mine.token);
          held.current = mine.token;
          setLink({ state: "ok", token: mine.token, team: mine.team });
          return;
        }
        setLink({ state: "forbidden" });
        return;
      }
      if (got.error === "gone") {
        setLink({ state: "gone" });
        return;
      }
      // Not reachable (or asked too fast): what is on screen stays if it was working, and it is asked again.
      setLink((was) => (was.state === "ok" ? was : { state: "unavailable" }));
      timer = setTimeout(check, RETRY_MS);
    };
    timer = setTimeout(check, 0);
    return () => {
      off = true;
      clearTimeout(timer);
    };
  }, [code, round]);

  // The link tapped again while the page is open (the address changes, the page does not load).
  useEffect(() => {
    const onHash = () => {
      if (tokenFromHash(window.location.hash)) setRound((n) => n + 1);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const lost = useCallback(() => setLink({ state: "forbidden" }), []);
  const recheck = useCallback(() => setRound((n) => n + 1), []);
  return { link, lost, recheck };
}
