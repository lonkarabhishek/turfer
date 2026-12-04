"use client";

import { useCallback, useRef, useState } from "react";
import type { HistoryItem } from "@/lib/auction/types";
import { readHistory } from "../api";

/**
 * The auction's whole trail, read only when someone asks for it (History
 * opened, a report downloaded) and kept for the auction as it then stood:
 * asked again after the auction has moved on, it is read again. One read
 * serves the list and the reports, so they agree.
 */
export type HistoryStore = {
  /** Oldest first; null until it has been read. */
  items: HistoryItem[] | null;
  /** The auction's rev the items were read at. */
  rev: number | null;
  state: "idle" | "loading" | "ready" | "failed";
  /** The trail as the auction stands now, or null when it could not be read. */
  load: () => Promise<HistoryItem[] | null>;
};

export function useHistory(code: string, rev: number): HistoryStore {
  const [got, setGot] = useState<{ rev: number; items: HistoryItem[] } | null>(null);
  const [state, setState] = useState<HistoryStore["state"]>("idle");
  const have = useRef<{ rev: number; items: HistoryItem[] } | null>(null);
  const asking = useRef<{ rev: number; job: Promise<HistoryItem[] | null> } | null>(null);

  const load = useCallback((): Promise<HistoryItem[] | null> => {
    if (have.current && have.current.rev === rev) return Promise.resolve(have.current.items);
    if (asking.current && asking.current.rev === rev) return asking.current.job;
    setState("loading");
    const job = readHistory(code).then((items) => {
      if (asking.current?.job === job) asking.current = null;
      if (items) {
        if (!have.current || have.current.rev <= rev) {
          have.current = { rev, items };
          setGot(have.current);
        }
        setState("ready");
      } else {
        setState(have.current ? "ready" : "failed");
      }
      return items;
    });
    asking.current = { rev, job };
    return job;
  }, [code, rev]);

  return { items: got?.items ?? null, rev: got?.rev ?? null, state, load };
}
