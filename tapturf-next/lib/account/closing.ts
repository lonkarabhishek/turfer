/**
 * What this browser knows about its signed-in account waiting to be
 * deleted (lib/account/close.ts): the date the server said, kept so the
 * "Keep my account" screen stays up from page to page for a phone sign-in,
 * whose later page loads ask the server nothing. Written whenever the
 * profile is read (lib/account/client.ts), cleared when the server says
 * nothing waits and when nobody is signed in. First-party, a date and
 * nothing else, never sent anywhere. With storage blocked it is held for
 * this page only.
 */

export const CLOSING_KEY = "tapturf_closing_v1";
const EVENT = "tapturf:closing";

let memory: string | null = null;
let blocked = false;

export function readClosing(): string | null {
  if (typeof window === "undefined") return null;
  if (blocked) return memory;
  try {
    return window.localStorage.getItem(CLOSING_KEY);
  } catch {
    blocked = true;
    return memory;
  }
}

/** due: the date the account is erased on; null: nothing waits. */
export function noteClosing(due: string | null): void {
  if (typeof window === "undefined") return;
  if (readClosing() === due) return;
  memory = due;
  try {
    if (due) window.localStorage.setItem(CLOSING_KEY, due);
    else window.localStorage.removeItem(CLOSING_KEY);
  } catch {
    blocked = true;
  }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeClosing(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
