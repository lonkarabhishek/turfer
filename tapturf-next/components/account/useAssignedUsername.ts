"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { errorOf, suggestUsername } from "@/lib/account/client";
import { SETTLED_KEY, settleValue, settled } from "@/lib/account/assigned";
import { USERNAME_RE } from "@/lib/account/tag";

/**
 * The username TapTurf gave the signed-in person, while they have not
 * kept it, changed it or hidden it (lib/account/assigned.ts). Read from
 * the server once per account and page load, shared by everything that
 * shows it (the Me card, the Profile section, the sheet that used to
 * ask), and kept in memory only.
 *
 * known: the answer is in (or there is nothing to ask). assigned: the
 * name, or null: they chose one already, none was given, or the database
 * is from before 20261128_usernames_assigned.sql. live: the name is their
 * public username already (given since 20261219_usernames_public.sql);
 * otherwise it waits privately until they keep it.
 *
 * Someone who has a username is asked about once per device, not once
 * per page load: when the server says the username is their own (picked,
 * kept or changed), that is noted on the device (SETTLED_KEY: the account
 * and that username, nothing else) and not asked again.
 */

type Entry = { known: boolean; assigned: string | null; live: boolean };
const UNKNOWN: Entry = { known: false, assigned: null, live: false };
const NONE: Entry = { known: true, assigned: null, live: false };
const store = new Map<string, Entry>();
const asking = new Set<string>();
const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** What the server said for this account: a given name (live: public already), or none. */
export function setAssigned(userId: string, assigned: string | null, live = false) {
  const next = assigned && USERNAME_RE.test(assigned) ? assigned : null;
  const had = store.get(userId);
  if (had?.known && had.assigned === next && had.live === (next !== null && live)) return;
  store.set(userId, next ? { known: true, assigned: next, live } : NONE);
  for (const fn of listeners) fn();
}

function isSettled(userId: string, username: string): boolean {
  try {
    return settled(localStorage.getItem(SETTLED_KEY), userId, username);
  } catch {
    return false;
  }
}

/** This account's username is its person's own (picked, kept, changed or hidden): nothing more to ask or show here. */
export function settleUsername(userId: string, username: string | null | undefined) {
  setAssigned(userId, null);
  if (!username) return;
  try {
    localStorage.setItem(SETTLED_KEY, settleValue(localStorage.getItem(SETTLED_KEY), userId, username));
  } catch {
    /* storage blocked: asked again on the next page load */
  }
}

export function useAssignedUsername(): Entry {
  const { user, getToken, refreshUser } = useAuth();
  const userId = user?.id ?? null;
  const username = user?.username ?? null;
  const entry = useSyncExternalStore(
    subscribe,
    () => (userId ? (store.get(userId) ?? UNKNOWN) : NONE),
    () => UNKNOWN,
  );

  useEffect(() => {
    if (!userId || store.has(userId) || asking.has(userId)) return;
    // A username this device already knows is their own: nothing to ask.
    if (username && isSettled(userId, username)) return setAssigned(userId, null);
    // Asked whenever this device knows of no username for them (the profile kept on a phone is checked with the
    // server only once a day, and the answer says a username they chose elsewhere just as well), and once for a
    // username it has not yet heard is their own: it may be the one TapTurf gave, public, which the card says.
    asking.add(userId);
    void (async () => {
      try {
        const tok = await getToken();
        if (!("token" in tok)) return setAssigned(userId, null);
        const a = await suggestUsername(tok.token);
        const b = a.body as { username?: string | null; assigned?: boolean; live?: boolean };
        if (errorOf(a)) return setAssigned(userId, null);
        if (b.assigned === true && typeof b.username === "string") {
          setAssigned(userId, b.username, b.live === true);
          // Public already, and this device does not have it as their username yet: bring the profile.
          if (b.live === true && !username) void refreshUser();
          return;
        }
        if (username && b.username === username) settleUsername(userId, username);
        else setAssigned(userId, null);
      } finally {
        asking.delete(userId);
      }
    })();
  }, [userId, username, getToken, refreshUser]);

  if (!userId) return NONE;
  // They have a username: only the given one, public and untouched, is still something to show a card for.
  if (username) return entry.known && entry.live && entry.assigned === username ? entry : NONE;
  return entry;
}

/** "Change" on the Me card: the Profile section, once it is drawn, puts the cursor in its username box. */
let editAsked = false;
export function askUsernameEdit() {
  editAsked = true;
}
export function takeUsernameEdit(): boolean {
  const was = editAsked;
  editAsked = false;
  return was;
}
