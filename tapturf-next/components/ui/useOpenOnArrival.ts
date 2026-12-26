"use client";

import { useEffect, useRef } from "react";

/**
 * Runs `open` once, right after the page's first render in the browser, when `when` is true: for a page opened to
 * show one of its sheets at once (/video/auction/<code>, /video/tournament/<code>: the phone app's highlights links,
 * the site owner, 24 Dec 2026). Never during the server render, so the server's HTML and the first render agree.
 */
export function useOpenOnArrival(when: boolean, open: () => void): void {
  const done = useRef(false);
  const fn = useRef(open);
  useEffect(() => {
    fn.current = open;
  });
  useEffect(() => {
    if (!when || done.current) return;
    // A frame later, so it reads as the page opening the sheet rather than a flash; marked done only once it has run
    // (React's development mode runs an effect, cleans it up and runs it again).
    const id = requestAnimationFrame(() => {
      done.current = true;
      fn.current();
    });
    return () => cancelAnimationFrame(id);
  }, [when]);
}
