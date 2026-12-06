"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { forgetMeHome, meHomeOf, subscribeMeHome, wantMeHome, type MeHomeEntry } from "@/lib/me/homeStore";

/**
 * What is on for the signed-in person (GET /api/me/home; lib/me/home.ts),
 * shared by the signed-in home and the Me tab through one copy in this
 * tab's memory (lib/me/homeStore.ts). Null until the first answer is in,
 * for a signed-out visitor, and always in the server render and the
 * hydration pass. `shown` false reads nothing (a tab that is not open).
 */
export function useMeHome(shown = true): MeHomeEntry | null {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const get = useCallback(() => meHomeOf(userId), [userId]);
  const entry = useSyncExternalStore(subscribeMeHome, get, () => null);

  useEffect(() => {
    if (!userId) {
      forgetMeHome();
      return;
    }
    if (!shown) return;
    wantMeHome(userId);
    // Back on the page after a while: what changed meanwhile is read.
    const again = () => {
      if (document.visibilityState === "visible") wantMeHome(userId);
    };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [userId, shown]);

  return entry;
}
