"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { careerOf, hasCareer, type Career, type StatRow } from "@/lib/stats/career";
import { keptMyImport, keptMyStats, loadMyStats, onMyStats } from "@/lib/stats/client";
import type { Imported } from "@/lib/stats/imported";

/**
 * The signed-in player's own cricket stats, from the read every view on
 * the page shares (lib/stats/client.ts). rows: undefined while it is not
 * known yet, null when stats are not available, else their matches (the
 * ones they took out among them). career: the totals, only when there is
 * a counted match.
 */
export function useMyStats(): { userId: string | null; rows: StatRow[] | null | undefined; career: Career | null; imported: Imported | null | undefined } {
  const { user, getToken } = useAuth();
  const userId = user?.id ?? null;
  const [, bump] = useState(0);

  useEffect(() => {
    if (!userId) return;
    const stop = onMyStats(() => bump((n) => n + 1));
    void loadMyStats(userId, getToken);
    return stop;
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = userId ? keptMyStats(userId) : undefined;
  const career = useMemo(() => {
    const c = rows ? careerOf(rows) : null;
    return hasCareer(c) ? c : null;
  }, [rows]);
  // Their self-declared CricHeroes numbers: the set, null for none, undefined while not known or not available.
  const imported = userId ? keptMyImport(userId) : undefined;
  return { userId, rows, career, imported };
}
