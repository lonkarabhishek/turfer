"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin/adminFetch";
import {
  APP_ADMIN_COPY as C,
  PLACE_LABEL,
  PLATFORM_LABEL,
  SEND_LABEL,
  SOURCE_LABEL,
  STEP_LABEL,
  conversion,
  dayWords,
  errorWords,
  foldLine,
  whenWords,
  type AdminError,
  type Kn,
  type Platform,
  type RowList,
  type RowsAnswer,
  type SendAnswer,
  type SetAnswer,
  type SetBody,
  type Totals,
  type TotalsAnswer,
} from "@/lib/appWaitlist/admin";
import { launchMail } from "@/lib/appWaitlist/mail";
import { useFoldReport } from "./Fold";

/**
 * "App waitlist" for the admin (the site owner, 11 Dec 2026;
 * 20270108_app_waitlist.sql; lib/appWaitlist/admin.ts has every word and
 * the parse): how many joined and when, which phones, accounts against
 * guests, where they came from, referrals, the funnel from page view to
 * join, the people themselves (searchable, with a CSV file), the launch
 * emails' status and the switches. Read once when the admin page loads
 * (one small read), so the fold says how many are on the list without
 * being opened; the people are read only when asked for.
 *
 * Launch emails go only from here: a platform needs its store link saved,
 * and Send needs the word typed. One press sends one batch.
 */

const pill = "press-tight inline-flex items-center justify-center min-h-11 px-4 rounded-full text-[13px] font-semibold cursor-pointer transition-colors disabled:opacity-50";
const dark = `${pill} bg-primary-600 text-white hover:bg-primary-700`;
const light = `${pill} bg-primary-100 text-primary-800 hover:bg-primary-200`;
const field = "min-h-11 w-full rounded-xl border border-primary-200 bg-white px-3 text-[14px] text-primary-900 outline-none focus:border-accent-500";
const H = "text-[13px] font-bold uppercase tracking-wide text-primary-500 mb-2";
const WINDOWS = [
  { key: "d7", label: "7 days" },
  { key: "d30", label: "30 days" },
  { key: "all", label: "All time" },
] as const;
type Win = (typeof WINDOWS)[number]["key"];

function Tile({ n, label }: { n: number | string; label: string }) {
  return (
    <div className="rounded-2xl border border-primary-200 bg-white px-4 py-3">
      <p className="text-[24px] font-bold leading-none text-primary-900 tabular">{typeof n === "number" ? n.toLocaleString("en-IN") : n}</p>
      <p className="mt-1.5 text-[12px] text-primary-500">{label}</p>
    </div>
  );
}

function Shares({ title, rows, labels }: { title: string; rows: Kn[]; labels: Record<string, string> }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div>
      <h4 className={H}>{title}</h4>
      {rows.length === 0 ? (
        <p className="text-[13px] text-primary-500">Nothing yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.k} className="grid grid-cols-[1fr_auto] items-center gap-3 text-[13px] text-primary-800">
              <span className="relative block min-w-0 overflow-hidden rounded-md bg-primary-50 px-2 py-1.5">
                <span aria-hidden className="absolute inset-y-0 left-0 rounded-md bg-accent-100" style={{ width: `${Math.max(2, (r.n / max) * 100)}%` }} />
                <span className="relative truncate block">{labels[r.k] ?? r.k}</span>
              </span>
              <span className="tabular font-semibold">{r.n}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AppWaitlist() {
  const report = useFoldReport();
  const [totals, setTotals] = useState<Totals | null>(null);
  const [error, setError] = useState<AdminError | null>(null);
  const [win, setWin] = useState<Win>("d30");
  const [people, setPeople] = useState<RowList | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [urls, setUrls] = useState<{ ios: string; android: string } | null>(null);
  const [word, setWord] = useState<{ ios: string; android: string }>({ ios: "", android: "" });
  const [nums, setNums] = useState<{ counter: string; cap: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await adminFetch("/api/admin/app-waitlist", { cache: "no-store" });
      const j = (await res.json().catch(() => null)) as TotalsAnswer | null;
      if (j?.ok) {
        setTotals(j.totals);
        setError(null);
        setUrls((u) => u ?? { ios: j.totals.settings.iosUrl ?? "", android: j.totals.settings.androidUrl ?? "" });
        setNums((n) => n ?? { counter: String(j.totals.settings.counterMin), cap: String(j.totals.settings.sendDailyMax) });
      } else setError(j?.error ?? "unavailable");
    } catch {
      setError("unavailable");
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (totals) report?.({ line: foldLine(totals), waiting: 0 });
  }, [totals, report]);

  // The people themselves, the newest 50, as soon as there is anyone: no button to press first.
  const anyone = (totals?.total ?? 0) > 0;
  useEffect(() => {
    if (!anyone) return;
    const t = setTimeout(() => void loadPeople("", 0), 0);
    return () => clearTimeout(t);
    // Once, when the totals first say someone is on the list.
  }, [anyone]);

  const loadPeople = async (query: string, offset: number) => {
    setBusy("people");
    try {
      const res = await fetch(`/api/admin/app-waitlist/rows?q=${encodeURIComponent(query)}&offset=${offset}`, { cache: "no-store" });
      const j = (await res.json().catch(() => null)) as RowsAnswer | null;
      if (j?.ok) setPeople((p) => (offset > 0 && p ? { total: j.list.total, rows: [...p.rows, ...j.list.rows] } : j.list));
      else setNote(errorWords(j?.error ?? "unavailable"));
    } catch {
      setNote(errorWords("unavailable"));
    } finally {
      setBusy(null);
    }
  };

  const save = async (body: SetBody, said: string) => {
    setBusy(body.name);
    setNote(null);
    try {
      const res = await fetch("/api/admin/app-waitlist/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = (await res.json().catch(() => null)) as SetAnswer | null;
      setNote(j?.ok ? said : errorWords(j?.ok === false ? j.error : "unavailable"));
      if (j?.ok) await load();
    } catch {
      setNote(errorWords("unavailable"));
    } finally {
      setBusy(null);
    }
  };

  const send = async (platform: Platform, retry: boolean) => {
    setBusy(`send-${platform}`);
    setNote(null);
    try {
      const res = await fetch("/api/admin/app-waitlist/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ platform, retry, confirm: word[platform] }) });
      const j = (await res.json().catch(() => null)) as SendAnswer | null;
      if (j?.ok) setNote(j.capped ? "Today's cap is reached. Nothing more goes until tomorrow, or raise the cap." : `${j.sent} sent${j.failed ? `, ${j.failed} failed` : ""}. Press Send again for the next batch.`);
      else setNote(errorWords(j?.ok === false ? j.error : "unavailable"));
      setWord((w) => ({ ...w, [platform]: "" }));
      await load();
    } catch {
      setNote(errorWords("unavailable"));
    } finally {
      setBusy(null);
    }
  };

  if (error) return <p className="text-[14px] text-primary-600">{errorWords(error)}</p>;
  if (!totals || !urls || !nums) return <p className="text-[14px] text-primary-500">Reading the waitlist…</p>;

  const t = totals;
  const f = t.funnel[win];
  const joined = win === "d7" ? t.d7 : win === "d30" ? t.d30 : t.total;
  const rate = conversion(joined, f.view ?? 0);
  const maxDay = Math.max(1, ...t.days.map((d) => d.n));

  return (
    <div className="space-y-8" data-app-admin>
      {note && (
        <p role="status" className="rounded-xl bg-primary-100 px-3.5 py-2.5 text-[14px] text-primary-800">
          {note}
        </p>
      )}

      {/* ── How many ── */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Tile n={t.total} label="On the list" />
        <Tile n={t.today} label="Today" />
        <Tile n={t.d7} label="Last 7 days" />
        <Tile n={t.d30} label="Last 30 days" />
        <Tile n={t.accounts} label="With a TapTurf account" />
        <Tile n={t.guests} label="New, by email" />
        <Tile n={t.referred} label="Came by a referral link" />
        <Tile n={t.founding} label="Founding Players" />
      </div>

      {/* ── Day by day ── */}
      <div>
        <h4 className={H}>Sign-ups a day, last 30 days (India)</h4>
        <div className="flex h-28 items-end gap-[3px] rounded-2xl border border-primary-200 bg-white px-3 pb-2 pt-3" role="img" aria-label={`Sign-ups a day over the last 30 days, ${t.d30} in all`}>
          {t.days.map((d) => (
            <span key={d.day} title={`${dayWords(d.day)}: ${d.n} joined, ${d.accounts} with an account`} className="flex-1 rounded-t-[3px] bg-accent-500/85 hover:bg-accent-600" style={{ height: `${d.n === 0 ? 2 : Math.max(6, (d.n / maxDay) * 100)}%`, opacity: d.n === 0 ? 0.25 : 1 }} />
          ))}
        </div>
        <details className="mt-2 text-[13px] text-primary-600">
          <summary className="cursor-pointer min-h-11 flex items-center">See the numbers</summary>
          <table className="mt-1 w-full max-w-sm text-left tabular">
            <thead>
              <tr className="text-primary-500">
                <th className="py-1 font-medium">Day</th>
                <th className="py-1 font-medium">Joined</th>
                <th className="py-1 font-medium">With an account</th>
              </tr>
            </thead>
            <tbody>
              {[...t.days].reverse().filter((d) => d.n > 0).map((d) => (
                <tr key={d.day} className="border-t border-primary-100">
                  <td className="py-1">{dayWords(d.day)}</td>
                  <td className="py-1">{d.n}</td>
                  <td className="py-1">{d.accounts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </div>

      {/* ── Phones, and where they came from ── */}
      <div className="grid gap-6 md:grid-cols-2">
        <Shares title="Which phone" rows={[{ k: "ios", n: t.platforms.ios }, { k: "android", n: t.platforms.android }, { k: "both", n: t.platforms.both }]} labels={PLATFORM_LABEL} />
        <Shares title="Came from" rows={t.sources} labels={SOURCE_LABEL} />
        <Shares title="Which link on TapTurf" rows={t.placements} labels={PLACE_LABEL} />
        <div>
          <h4 className={H}>UTM tags</h4>
          {t.utm.length === 0 ? (
            <p className="text-[13px] text-primary-500">No tagged links yet. Add ?utm_source=, utm_medium= and utm_campaign= to a link to /app to see it here.</p>
          ) : (
            <ul className="space-y-1 text-[13px] text-primary-800">
              {t.utm.map((u, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="truncate">{[u.source, u.medium, u.campaign].map((x) => x ?? "none").join(" / ")}</span>
                  <span className="tabular font-semibold">{u.n}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* ── Referrals ── */}
      <div>
        <h4 className={H}>Referrals</h4>
        <p className="text-[13px] text-primary-600">
          {t.referred} of {t.total} joined with someone&rsquo;s link.
        </p>
        {t.referrers.length > 0 && (
          <ol className="mt-2 space-y-1 text-[13px] text-primary-800">
            {t.referrers.map((r) => (
              <li key={r.code} className="flex justify-between gap-3">
                <span className="truncate">
                  {r.name ?? "No name"} <span className="text-primary-400">· {r.code}</span>
                </span>
                <span className="tabular font-semibold">{r.n}</span>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* ── Funnel ── */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className={`${H} mb-0`}>From page view to join</h4>
          <div className="flex gap-1.5" role="group" aria-label="Period">
            {WINDOWS.map((w) => (
              <button key={w.key} type="button" aria-pressed={win === w.key} onClick={() => setWin(w.key)} className={win === w.key ? dark : light}>
                {w.label}
              </button>
            ))}
          </div>
        </div>
        <ol className="mt-3 space-y-1.5 text-[14px] text-primary-800">
          {(["view", "cta", "start"] as const).map((s) => (
            <li key={s} className="flex justify-between gap-3 rounded-xl bg-primary-50 px-3 py-2">
              <span>{STEP_LABEL[s]}</span>
              <span className="tabular font-semibold">{(f[s] ?? 0).toLocaleString("en-IN")}</span>
            </li>
          ))}
          <li className="flex justify-between gap-3 rounded-xl bg-accent-100 px-3 py-2 font-semibold text-accent-900">
            <span>Joined</span>
            <span className="tabular">{joined.toLocaleString("en-IN")}</span>
          </li>
        </ol>
        <p className="mt-2 text-[13px] text-primary-600">
          {rate ? `Conversion: ${rate} of page views became a sign-up.` : "Conversion is said from 20 page views."} Page views are counts, not people: the same person opening the page twice is two.
        </p>
        <p className="mt-1 text-[13px] text-primary-500">
          After joining: {f.share ?? 0} WhatsApp shares, {f.copy ?? 0} links copied. Announcement: {f.announce_click ?? 0} taps, {f.announce_close ?? 0} closed.
        </p>
      </div>

      {/* ── The people ── */}
      <div>
        <h4 className={H}>Everyone on the list</h4>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void loadPeople(q, 0);
          }}
        >
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email, username or code" aria-label="Search the waitlist" className={`${field} max-w-xs`} />
          <button type="submit" disabled={busy === "people"} className={dark}>
            Search
          </button>
          <a href="/api/admin/app-waitlist/export" className={light} download>
            Download CSV
          </a>
        </form>
        {people && (
          <>
            <p className="mt-3 text-[13px] text-primary-500">
              {people.total} {people.total === 1 ? "person" : "people"}
              {q ? ` matching “${q}”` : ""}, newest first.
            </p>
            <ul className="mt-2 divide-y divide-primary-100 rounded-2xl border border-primary-200 bg-white">
              {people.rows.map((r) => (
                <li key={r.id} className="px-3.5 py-3 text-[13px]">
                  <p className="font-semibold text-primary-900 break-words">
                    {r.name ?? "No name"}
                    {r.username ? <span className="font-normal text-primary-500"> · @{r.username}</span> : null}
                  </p>
                  <p className="text-primary-700 break-all">
                    {r.email ?? "No email on the account"}
                    {r.typed && <span className="ml-1.5 whitespace-nowrap text-[12px] text-primary-500">(typed, not confirmed)</span>}
                  </p>
                  <p className="mt-1 text-primary-500">
                    {whenWords(r.at)} · {PLATFORM_LABEL[r.platform] ?? r.platform} · {r.account ? "TapTurf account" : "New, by email"}
                    {r.founding ? " · Founding Player" : ""}
                    {r.stopped ? " · stopped emails" : ""}
                  </p>
                  <p className="text-primary-500">
                    {SOURCE_LABEL[r.source ?? "unknown"] ?? r.source} · {PLACE_LABEL[r.via ?? "page"] ?? r.via}
                    {r.utmSource || r.utmCampaign ? ` · utm ${[r.utmSource, r.utmMedium, r.utmCampaign].filter(Boolean).join(" / ")}` : ""}
                    {r.ref ? ` · referred by ${r.ref}` : ""}
                    {r.referred ? ` · referred ${r.referred}` : ""}
                    {r.ios ? ` · iPhone email: ${SEND_LABEL[r.ios] ?? r.ios}` : ""}
                    {r.android ? ` · Android email: ${SEND_LABEL[r.android] ?? r.android}` : ""}
                  </p>
                </li>
              ))}
            </ul>
            {people.rows.length < people.total && (
              <button type="button" disabled={busy === "people"} onClick={() => void loadPeople(q, people.rows.length)} className={`${light} mt-3`}>
                Show more
              </button>
            )}
          </>
        )}
      </div>

      {/* ── Launch emails ── */}
      <div>
        <h4 className={H}>Launch emails</h4>
        <p className="text-[13px] text-primary-600">
          Nothing is sent until you press Send. Each person gets one email per platform they asked for, and accounts also get a notice in the app. {t.sentToday} sent today of {t.settings.sendDailyMax} allowed a day; {t.stopped} asked for no emails.
        </p>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          {(["ios", "android"] as const).map((p) => {
            const s = t.sends[p];
            const saved = p === "ios" ? t.settings.iosUrl : t.settings.androidUrl;
            const sample = launchMail({ platform: p, to: "", name: "Asha", storeUrl: saved ?? (p === "ios" ? "https://apps.apple.com/..." : "https://play.google.com/store/apps/details?id=..."), site: "https://www.tapturf.in", token: "0".repeat(64) });
            return (
              <div key={p} className="rounded-2xl border border-primary-200 bg-white p-4" data-app-send={p}>
                <p className="text-[15px] font-bold text-primary-900">{PLATFORM_LABEL[p]}</p>
                <p className="mt-1 text-[13px] text-primary-600">
                  {s.wants} want it · {s.waiting} still to email · {s.sent} sent · {s.failed} failed · {s.skipped} with no address to use
                  {s.last ? ` · last sent ${whenWords(s.last)}` : ""}
                </p>
                <label className="mt-3 block text-[12px] font-semibold text-primary-600" htmlFor={`app-url-${p}`}>
                  {p === "ios" ? "App Store link (apps.apple.com)" : "Google Play link (play.google.com/store/apps/details?id=...)"}
                </label>
                <div className="mt-1 flex gap-2">
                  <input id={`app-url-${p}`} value={urls[p]} onChange={(e) => setUrls({ ...urls, [p]: e.target.value })} placeholder="Empty until the app is out" className={field} inputMode="url" />
                  <button type="button" disabled={busy !== null} onClick={() => void save({ name: p === "ios" ? "ios_url" : "android_url", value: urls[p].trim() || null }, urls[p].trim() ? "Link saved. The page now shows it in place of Coming soon." : "Link cleared. The page says Coming soon again.")} className={light}>
                    Save
                  </button>
                </div>
                <details className="mt-3 text-[13px] text-primary-600">
                  <summary className="cursor-pointer min-h-11 flex items-center">See the email</summary>
                  <p className="font-semibold text-primary-900">{sample.subject}</p>
                  <pre className="mt-1 whitespace-pre-wrap break-words font-sans text-primary-700">{sample.text}</pre>
                </details>
                {saved ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input value={word[p]} onChange={(e) => setWord({ ...word, [p]: e.target.value })} placeholder={`Type ${C.sendWord}`} aria-label={`Type ${C.sendWord} to send ${PLATFORM_LABEL[p]} launch emails`} className={`${field} max-w-[9rem]`} autoCapitalize="characters" />
                    <button type="button" disabled={busy !== null || word[p] !== C.sendWord || s.waiting === 0} onClick={() => void send(p, false)} className={dark}>
                      {busy === `send-${p}` ? "Sending…" : `Send to the next ${Math.min(20, s.waiting)}`}
                    </button>
                    {s.failed > 0 && (
                      <button type="button" disabled={busy !== null || word[p] !== C.sendWord} onClick={() => void send(p, true)} className={light}>
                        Try the {s.failed} failed again
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="mt-3 text-[13px] text-primary-500">Save the store link to be able to send.</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Switches ── */}
      <div>
        <h4 className={H}>Settings</h4>
        <div className="space-y-4 rounded-2xl border border-primary-200 bg-white p-4 text-[14px] text-primary-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              <span className="font-semibold">Announcement across TapTurf</span>
              <br />
              <span className="text-[13px] text-primary-500">The one line on the home page, auctions, the toss, scorecards, tournaments and profiles. {t.settings.announce ? "On now." : "Off now."}</span>
            </p>
            <button type="button" disabled={busy !== null} onClick={() => void save({ name: "announce", value: !t.settings.announce }, t.settings.announce ? "Announcement off. Pages stop showing it within about ten minutes." : "Announcement on. Pages start showing it within about ten minutes.")} className={t.settings.announce ? light : dark} aria-pressed={t.settings.announce}>
              {t.settings.announce ? "Turn off" : "Turn on"}
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block flex-1 min-w-[14rem]" htmlFor="app-counter">
              <span className="font-semibold">Show the waitlist&rsquo;s size from</span>
              <br />
              <span className="text-[13px] text-primary-500">Under this many, the page says no number. Now {t.total} on the list.</span>
              <input id="app-counter" value={nums.counter} onChange={(e) => setNums({ ...nums, counter: e.target.value.replace(/\D/g, "").slice(0, 7) })} inputMode="numeric" className={`${field} mt-1 max-w-[9rem]`} />
            </label>
            <button type="button" disabled={busy !== null || !Number(nums.counter)} onClick={() => void save({ name: "counter_min", value: Number(nums.counter) }, "Threshold saved.")} className={light}>
              Save
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block flex-1 min-w-[14rem]" htmlFor="app-cap">
              <span className="font-semibold">Launch emails a day, at most</span>
              <br />
              <span className="text-[13px] text-primary-500">Up to 90. Leave room for TapTurf&rsquo;s other emails within the email plan&rsquo;s daily limit. 0 stops sending.</span>
              <input id="app-cap" value={nums.cap} onChange={(e) => setNums({ ...nums, cap: e.target.value.replace(/\D/g, "").slice(0, 2) })} inputMode="numeric" className={`${field} mt-1 max-w-[9rem]`} />
            </label>
            <button type="button" disabled={busy !== null || nums.cap === "" || Number(nums.cap) > 90} onClick={() => void save({ name: "send_daily_max", value: Number(nums.cap) }, "Daily cap saved.")} className={light}>
              Save
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              <span className="font-semibold">Founding Players</span>
              <br />
              <span className="text-[13px] text-primary-500">
                {t.settings.foundingUntil ? `Closed for anyone joining after ${whenWords(t.settings.foundingUntil)}. People who joined before keep the badge.` : "Open: everyone who joins now is a Founding Player. Close it on the day the app launches."}
              </span>
            </p>
            {t.settings.foundingUntil ? (
              <button type="button" disabled={busy !== null} onClick={() => void save({ name: "founding_until", value: null }, "Founding Players are open again.")} className={light}>
                Open again
              </button>
            ) : (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  if (window.confirm("Close Founding Players now? People who join after this moment won't get the badge. You can open it again.")) void save({ name: "founding_until", value: new Date().toISOString() }, "Founding Players closed as of now.");
                }}
                className={light}
              >
                Close now
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
