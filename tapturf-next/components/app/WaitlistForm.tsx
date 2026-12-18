"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Smartphone } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { gaEvent } from "@/lib/analytics/ga";
import { SITE_URL } from "@/lib/seo/defaults";
import { APP_COPY, emailOk, joinPlatform, nameOk, referralUrl, referredWords, shareText, whatsappUrl, type JoinReply } from "@/lib/appWaitlist/waitlist";
import { FoundingBadge } from "./FoundingBadge";
import { checkAccountJoined, noteArrival, readMine, saveDevice, sendStep, useDevice, useHydrated } from "./useAppWaitlist";

/**
 * The waitlist on the app's page: the form, then the confirmation in its
 * place (lib/appWaitlist/waitlist.ts has every word and rule).
 *
 * Signed in: one tap ("Join with my TapTurf account"); the server reads
 * the account from the sign-in and nothing is typed, unless the account has
 * no confirmed email (a phone sign-in): then an email is asked for and must
 * be given, because it is where the launch email goes. It is kept as typed,
 * not checked by a code or a link, and the form says so under the field.
 * Signed out: a name and an email, and no account is asked for or made.
 *
 * The waitlist is Android's alone (the site owner, 19 Dec 2026: "take
 * waitlist for only android not apple / For apple just give them the
 * link"): no phone is asked, a join is for "android", and under the form
 * an iPhone is given the App Store's link (`ios`). Someone who joined for
 * iPhone before the app was out there sees that link on their
 * confirmation; an account that joined for iPhone alone can add Android.
 *
 * Someone who already joined on this device sees the confirmation at
 * once, with their own link and how many joined with it; an account that
 * is on the list with no address to send to is asked for one there. The first render
 * is the server's (the form), so nothing the device knows is drawn before
 * hydration.
 */

const INPUT = "w-full min-h-[52px] rounded-2xl border bg-white/5 px-4 text-[16px] text-white placeholder:text-white/35 outline-none transition-colors focus:border-accent-400 focus:bg-white/[0.07]";

const STORE_LINK = "flex min-h-[50px] items-center justify-center gap-2 rounded-full bg-white px-6 text-[15px] font-bold text-[#111113] transition-colors hover:bg-white/90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400";

export function WaitlistForm({ foundingOpen, ios }: { foundingOpen: boolean; ios: string }) {
  const { user, loading, getToken, signedInWith } = useAuth();
  const device = useDevice();
  const hydrated = useHydrated();
  const [asGuest, setAsGuest] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bad, setBad] = useState<{ name?: boolean; email?: boolean }>({});
  const [referred, setReferred] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [changing, setChanging] = useState(false);
  // The server said this account must type an address (a case the profile here does not show).
  const [needEmail, setNeedEmail] = useState(false);
  // On the list already, and its row has no address to send to (null: not known).
  const [emailMissing, setEmailMissing] = useState<boolean | null>(null);
  const [emailSaved, setEmailSaved] = useState(false);
  const started = useRef(false);
  const doneRef = useRef<HTMLDivElement>(null);
  const wasJoined = useRef(false);

  // Android's list alone; an account that joined for iPhone and adds Android keeps both.
  const platform = joinPlatform(device);
  const account = !!user && !asGuest;
  // An account with no confirmed address (a phone sign-in) types one. Changing the phone of a row that has one asks for none.
  const noProven = user?.emailProven === false || (user?.emailProven === undefined && signedInWith === "phone");
  const askEmail = account && (needEmail || (changing ? emailMissing === true : noProven));
  const userId = user?.id ?? null;

  // Where they came from, once; and one view of the page for the funnel.
  useEffect(() => {
    noteArrival();
    sendStep("view");
  }, []);

  // A signed-in account that joined on another phone: found once, then the confirmation shows here too.
  useEffect(() => {
    if (userId) checkAccountJoined(userId, getToken);
  }, [userId, getToken]);

  // How many joined with their link, read when the confirmation is on screen.
  const code = device.joined ? device.code : null;
  useEffect(() => {
    if (!code) return;
    let gone = false;
    void (async () => {
      const t = device.account ? await getToken().catch(() => null) : null;
      const token = t && "token" in t && typeof t.token === "string" ? t.token : null;
      const mine = await readMine(token, code);
      if (gone || !mine?.joined) return;
      setReferred(mine.referred ?? 0);
      if (typeof mine.email === "boolean") setEmailMissing(!mine.email);
    })();
    return () => {
      gone = true;
    };
  }, [code, device.account, getToken]);

  // The confirmation takes the form's place: bring it into view and give it the focus, once, when a join lands.
  useEffect(() => {
    if (device.joined && !wasJoined.current && busy === false && started.current) doneRef.current?.focus({ preventScroll: false });
    wasJoined.current = device.joined;
  }, [device.joined, busy]);

  const start = () => {
    if (started.current) return;
    started.current = true;
    sendStep("start");
  };

  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    start();
    setError(null);
    const n = name.replace(/\s+/g, " ").trim();
    const m = email.trim().toLowerCase();
    if (!account) {
      const wrong = { name: !nameOk(n), email: !emailOk(m) };
      setBad(wrong);
      if (wrong.name || wrong.email) {
        setError(wrong.name ? APP_COPY.errors.name : APP_COPY.errors.email);
        return;
      }
    } else if (askEmail && !emailOk(m)) {
      setBad({ email: true });
      setError(m ? APP_COPY.errors.email : APP_COPY.errors.emailNeeded);
      return;
    }
    setBusy(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (account) {
        const t = await getToken();
        if (!("token" in t) || typeof t.token !== "string") {
          setError(APP_COPY.errors.login);
          setAsGuest(true);
          return;
        }
        headers.Authorization = `Bearer ${t.token}`;
      }
      const arrival = noteArrival();
      const res = await fetch("/api/app-waitlist", { method: "POST", headers, body: JSON.stringify({ name: n, email: account && !askEmail ? "" : m, platform, website: trap, ref: arrival.ref, via: arrival.via, source: arrival.source, utm: arrival.utm }) });
      const reply = (res.status === 204 ? { ok: false, error: "unavailable" } : await res.json().catch(() => ({ ok: false, error: "unavailable" }))) as JoinReply;
      if (!reply.ok) {
        if (reply.error === "bad" && reply.fields?.length) {
          // An account the server wants an address from: the field shows, and says why.
          if (account && reply.fields.includes("email")) setNeedEmail(true);
          setBad({ name: reply.fields.includes("name"), email: reply.fields.includes("email") });
          setError(reply.fields.includes("name") ? APP_COPY.errors.name : m ? APP_COPY.errors.email : APP_COPY.errors.emailNeeded);
        } else if (reply.error === "login") {
          setError(APP_COPY.errors.login);
          setAsGuest(true);
        } else setError(reply.error === "busy" ? APP_COPY.errors.busy : APP_COPY.errors.unavailable);
        return;
      }
      saveDevice({ joined: true, code: reply.code, platform: reply.platform, account: reply.account, founding: reply.founding });
      setChanging(false);
      setBad({});
      if (account && askEmail) setEmailMissing(false);
      gaEvent("app_waitlist_joined", { platform: reply.platform, with_account: reply.account });
    } catch {
      setError(APP_COPY.errors.unavailable);
    } finally {
      setBusy(false);
    }
  }

  // An account already on the list gives the address its launch email goes to.
  async function saveEmail(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    const m = email.trim().toLowerCase();
    if (!emailOk(m)) {
      setBad({ email: true });
      setError(m ? APP_COPY.errors.email : APP_COPY.errors.emailNeeded);
      return;
    }
    setBusy(true);
    try {
      const t = await getToken();
      if (!("token" in t) || typeof t.token !== "string") {
        setError(APP_COPY.errors.login);
        return;
      }
      const res = await fetch("/api/app-waitlist", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${t.token}` }, body: JSON.stringify({ email: m, platform: device.platform ?? "both" }) });
      const reply = (res.status === 204 ? { ok: false, error: "unavailable" } : await res.json().catch(() => ({ ok: false, error: "unavailable" }))) as JoinReply;
      if (!reply.ok) {
        setError(reply.error === "bad" ? APP_COPY.errors.email : reply.error === "busy" ? APP_COPY.errors.busy : reply.error === "login" ? APP_COPY.errors.login : APP_COPY.errors.unavailable);
        return;
      }
      setBad({});
      setEmailMissing(false);
      setEmailSaved(true);
    } catch {
      setError(APP_COPY.errors.unavailable);
    } finally {
      setBusy(false);
    }
  }

  const storeLink = (place: string) => (
    <a href={ios} rel="noopener" onClick={() => gaEvent("app_store_open", { platform: "ios", place })} data-app-store="ios" className={STORE_LINK}>
      <Smartphone className="h-[18px] w-[18px]" aria-hidden />
      {APP_COPY.iosGet}
    </a>
  );

  // ── The confirmation ──
  if (hydrated && device.joined && device.code && !changing) {
    const url = referralUrl(SITE_URL, device.code);
    const text = shareText(url);
    const joined = referredWords(referred ?? 0);
    // Joined for iPhone (or both) before the app was out there: the wait is over, here is the link.
    const forIos = device.platform !== "android";
    const iosOnly = device.platform === "ios";
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        sendStep("copy");
        window.setTimeout(() => setCopied(false), 2500);
      } catch {
        /* the link is on screen to copy by hand */
      }
    };
    return (
      <div ref={doneRef} tabIndex={-1} data-app-done className="outline-none text-center" aria-live="polite">
        <div className="app-pop mx-auto w-fit relative">
          <span aria-hidden className="app-ring absolute inset-0 rounded-full" />
          <FoundingBadge size={132} title={device.founding ? APP_COPY.badge : undefined} className={device.founding || foundingOpen ? "" : "opacity-90"} />
        </div>
        <h2 className="mt-6 font-display text-[34px] leading-[1.05] sm:text-[44px] text-white">{APP_COPY.doneTitle}</h2>
        <p className="mt-3 text-[16px] leading-relaxed text-white/75 max-w-md mx-auto">{iosOnly ? APP_COPY.doneIosLine : APP_COPY.doneLine}</p>
        {device.founding && <p className="mt-3 text-[15px] font-semibold text-amber-200">{device.account ? APP_COPY.doneFounding : APP_COPY.doneFoundingGuest}</p>}

        {forIos && (
          <div className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-5" data-app-done-ios>
            <h3 className="text-[17px] font-bold text-white">{APP_COPY.doneIosTitle}</h3>
            <div className="mt-3">{storeLink("done")}</div>
          </div>
        )}

        {device.account && emailMissing === true && (
          <form onSubmit={saveEmail} noValidate data-app-add-email className="mt-8 rounded-3xl border border-amber-300/30 bg-amber-300/[0.06] p-5 text-left">
            <h3 className="text-[17px] font-bold text-white">{APP_COPY.addEmailTitle}</h3>
            <p className="mt-1 text-[14px] leading-relaxed text-white/65">{APP_COPY.addEmailLine}</p>
            <label htmlFor="app-add-email" className="mt-4 block text-[13px] font-semibold text-white/70 mb-2">
              {APP_COPY.emailLabel}
            </label>
            <input id="app-add-email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={bad.email || undefined} aria-describedby="app-add-email-hint" className={`${INPUT} ${bad.email ? "border-hot-400" : "border-white/15"}`} />
            <p id="app-add-email-hint" className="mt-2 text-[13px] leading-relaxed text-white/55">
              {APP_COPY.emailHint}
            </p>
            {error && (
              <p role="alert" className="mt-3 rounded-xl bg-hot-500/15 border border-hot-400/40 px-3.5 py-2.5 text-[14px] text-hot-400">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className="mt-4 flex w-full min-h-[50px] items-center justify-center rounded-full bg-accent-500 px-6 text-[15px] font-bold text-white transition-colors hover:bg-accent-400 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
              {busy ? APP_COPY.addEmailSaving : APP_COPY.addEmailSave}
            </button>
          </form>
        )}
        {emailSaved && (
          <p role="status" className="mt-6 text-[14px] font-semibold text-accent-300" data-app-email-saved>
            {APP_COPY.addEmailDone}
          </p>
        )}

        <div className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-5 text-left">
          <h3 className="text-[17px] font-bold text-white">{APP_COPY.shareTitle}</h3>
          <p className="mt-1 text-[14px] text-white/65">{APP_COPY.shareLine}</p>
          <p className="mt-4 select-all break-all rounded-2xl bg-black/40 border border-white/10 px-4 py-3 text-[14px] text-white/85 font-mono" data-app-link>
            {url.replace(/^https:\/\//, "")}
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <a
              href={whatsappUrl(text)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => sendStep("share", { method: "whatsapp" })}
              className="flex min-h-[50px] items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 text-[15px] font-bold text-[#062B14] transition-opacity hover:opacity-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden fill="currentColor">
                <path d="M12.04 2a9.9 9.9 0 0 0-8.43 15.1L2 22l5.05-1.58A9.9 9.9 0 1 0 12.04 2Zm0 1.8a8.1 8.1 0 1 1-4.13 15.07l-.3-.18-2.94.92.94-2.86-.2-.3A8.1 8.1 0 0 1 12.04 3.8Zm-3.5 4.1c-.2 0-.5.07-.76.36-.26.29-1 .98-1 2.38 0 1.4 1.03 2.76 1.17 2.95.14.2 2 3.14 4.92 4.28 2.43.95 2.92.76 3.45.71.53-.05 1.7-.69 1.94-1.36.24-.67.24-1.24.17-1.36-.07-.12-.26-.2-.55-.34-.29-.14-1.7-.84-1.96-.93-.26-.1-.45-.14-.64.14-.2.29-.74.93-.9 1.12-.17.2-.34.22-.62.07-.29-.14-1.22-.45-2.32-1.43-.86-.76-1.44-1.7-1.6-2-.17-.28-.02-.44.12-.58.13-.13.29-.34.43-.5.14-.17.2-.29.29-.48.1-.2.05-.36-.02-.5-.07-.15-.63-1.55-.88-2.12-.22-.52-.45-.45-.64-.46l-.6-.01Z" />
              </svg>
              {APP_COPY.whatsapp}
            </a>
            <button
              type="button"
              onClick={copy}
              className="flex min-h-[50px] items-center justify-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 text-[15px] font-semibold text-white transition-colors hover:bg-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400"
            >
              {copied ? <Check className="w-4 h-4" aria-hidden /> : <Copy className="w-4 h-4" aria-hidden />}
              <span aria-live="polite">{copied ? APP_COPY.copied : APP_COPY.copy}</span>
            </button>
          </div>
          {joined && (
            <p className="mt-4 text-[14px] font-semibold text-accent-300" data-app-referred>
              {joined}
            </p>
          )}
        </div>
        {device.account && iosOnly && (
          <button type="button" onClick={() => setChanging(true)} data-app-add-android className="mt-5 min-h-[44px] px-3 text-[14px] text-white/60 underline underline-offset-4 hover:text-white cursor-pointer">
            {APP_COPY.addAndroid}
          </button>
        )}
      </div>
    );
  }

  // ── The form ──
  const input = INPUT;
  const emailField = (
    <div>
      <label htmlFor="app-email" className="block text-[13px] font-semibold text-white/70 mb-2">
        {APP_COPY.emailLabel}
      </label>
      <input id="app-email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} value={email} onFocus={start} onChange={(e) => setEmail(e.target.value)} aria-invalid={bad.email || undefined} aria-describedby="app-email-hint" aria-required className={`${input} ${bad.email ? "border-hot-400" : "border-white/15"}`} />
      <p id="app-email-hint" className="mt-2 text-[13px] leading-relaxed text-white/55">
        {APP_COPY.emailHint}
      </p>
    </div>
  );
  return (
    <form onSubmit={join} noValidate data-app-form className="text-left">
      <h2 className="font-display text-[30px] leading-[1.08] sm:text-[40px] text-white text-center">{APP_COPY.formTitle}</h2>
      <p className="mt-2 text-center text-[15px] text-white/65">{APP_COPY.formLine}</p>

      <div className="mt-7 space-y-4">
        {/* The server's first render and a signed-out visitor: the two fields. A signed-in one: their name, one tap; with no confirmed email on the account, the email field too. */}
        {account && !loading ? (
          <>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3.5" data-app-account>
              <p className="text-[15px] text-white/85">{(askEmail ? APP_COPY.signedInEmail : APP_COPY.signedIn)(user?.name?.split(" ")[0] || "you")}</p>
              <button type="button" onClick={() => setAsGuest(true)} className="mt-1 min-h-[44px] text-[13px] text-white/55 underline underline-offset-4 hover:text-white cursor-pointer">
                {APP_COPY.notMe}
              </button>
            </div>
            {askEmail && emailField}
          </>
        ) : (
          <>
            <div>
              <label htmlFor="app-name" className="block text-[13px] font-semibold text-white/70 mb-2">
                {APP_COPY.nameLabel}
              </label>
              <input id="app-name" name="name" type="text" autoComplete="name" autoCapitalize="words" maxLength={60} value={name} onFocus={start} onChange={(e) => setName(e.target.value)} aria-invalid={bad.name || undefined} className={`${input} ${bad.name ? "border-hot-400" : "border-white/15"}`} />
            </div>
            {emailField}
            {/* Not for people: left empty by anyone who can see the form. */}
            <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>
                Website
                <input tabIndex={-1} autoComplete="off" name="website" value={trap} onChange={(e) => setTrap(e.target.value)} />
              </label>
            </div>
          </>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-hot-500/15 border border-hot-400/40 px-3.5 py-2.5 text-[14px] text-hot-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="mt-6 flex w-full min-h-[56px] items-center justify-center rounded-full bg-accent-500 px-6 text-[17px] font-bold text-white shadow-[0_10px_40px_-10px_rgba(34,197,94,0.7)] transition-colors hover:bg-accent-400 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        {busy ? APP_COPY.sending : account && !loading ? APP_COPY.submitAccount : APP_COPY.submit}
      </button>
      <p className="mt-4 text-[13px] leading-relaxed text-white/55">
        {account && !loading ? (askEmail ? APP_COPY.consentAccountEmail : APP_COPY.consentAccount) : APP_COPY.consent}{" "}
        <Link href="/privacy#app-waitlist" className="inline-block py-3 underline underline-offset-4 hover:text-white">
          {APP_COPY.privacy}
        </Link>
      </p>
      {changing ? (
        <button type="button" onClick={() => setChanging(false)} className="mt-2 min-h-[44px] text-[14px] text-white/60 underline underline-offset-4 cursor-pointer">
          Cancel
        </button>
      ) : (
        <div className="mt-5 border-t border-white/10 pt-5 text-center" data-app-ios>
          <p className="text-[14px] text-white/65">{APP_COPY.iosLine}</p>
          <div className="mt-3">{storeLink("form")}</div>
        </div>
      )}
    </form>
  );
}
