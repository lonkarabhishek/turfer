"use client";

import { useEffect, useState } from "react";

/**
 * The admin's "Accounts being deleted" card (GET and POST /api/admin/account-closures;
 * supabase/migrations/20270111_account_close.sql). People delete their own account on /delete-account or in
 * the app: it waits 7 days, then the database erases it by itself. This card is only for looking: who waits
 * (a name while the account still exists), what was erased lately, anything held because erasing failed, and
 * the few things the database cannot finish itself, with a button to say they are done:
 *   - a phone sign-in record at Firebase (Firebase console, Authentication, find the user by the id shown);
 *   - a profile photo in the old storage bucket (its address is shown);
 *   - a Google sign-in that also opens another profile row (nothing to do unless they ask).
 */
type Row = {
  id: string;
  state: "waiting" | "held" | "erased" | "kept";
  asked: string | null;
  due: string | null;
  erased: string | null;
  via: string | null;
  shell: boolean | null;
  todo: { fb?: string; photo?: string; google?: boolean } | null;
  tries: number;
  error: string | null;
  name: string | null;
};
type Data = { waiting: number; held: number; kept: number; erased: number; rows: Row[] };

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

export function AccountClosures() {
  const [data, setData] = useState<Data | null>(null);
  const [note, setNote] = useState("Loading");
  const [busy, setBusy] = useState<string | null>(null);

  // Read on opening, and again after each "Done" (tick).
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let off = false;
    (async () => {
      let next: { data: Data } | { note: string };
      try {
        const res = await fetch("/api/admin/account-closures", { cache: "no-store" });
        const b = (await res.json()) as { ok: boolean; error?: string; data?: Data };
        next = b.ok && b.data ? { data: b.data } : { note: b.error === "not_set_up" ? "Not available yet: the database file for it has not been applied." : "Couldn't load. Try again." };
      } catch {
        next = { note: "Couldn't load. Try again." };
      }
      if (off) return;
      if ("data" in next) {
        setData(next.data);
        setNote("");
      } else setNote(next.note);
    })();
    return () => {
      off = true;
    };
  }, [tick]);

  const done = async (id: string) => {
    setBusy(id);
    try {
      await fetch("/api/admin/account-closures", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    } catch {
      /* the reload below shows what is true */
    }
    setBusy(null);
    setTick((n) => n + 1);
  };

  if (!data) return <p className="text-[13px] text-primary-500">{note}</p>;
  const left = (r: Row) => !!r.todo && (!!r.todo.fb || !!r.todo.photo || !!r.todo.google);

  return (
    <div>
      <p className="text-[14px] font-medium text-primary-900">
        {data.waiting} waiting · {data.erased} erased · {data.kept} kept after all{data.held > 0 ? ` · ${data.held} held (erasing failed)` : ""}
      </p>
      {data.rows.length === 0 ? (
        <p className="mt-2 text-[13px] text-primary-500">Nobody has asked yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-primary-100 rounded-xl border border-primary-100">
          {data.rows.map((r) => (
            <li key={r.id} className="p-3 text-[13px] text-primary-700">
              <p className="font-medium text-primary-900">
                {r.state === "waiting" ? `Waiting: ${r.name ?? "an account"}` : r.state === "held" ? `Held: ${r.name ?? "an account"}` : "Erased"}
                {r.via ? ` · asked in the ${r.via === "app" ? "app" : "website"}` : ""}
              </p>
              <p>
                Asked {day(r.asked)}
                {r.state === "erased" ? ` · erased ${day(r.erased)}${r.shell ? " · games other people played in were kept, with no name on them" : ""}` : ` · due ${day(r.due)}`}
              </p>
              {r.state === "held" && <p className="text-hot-600">Erasing failed {r.tries} times: {r.error}</p>}
              {r.state === "erased" && left(r) && (
                <div className="mt-2 rounded-lg bg-amber-50 p-2 text-amber-900">
                  <p className="font-medium">Left to do by hand</p>
                  {r.todo?.fb && <p>Remove the phone sign-in at Firebase (Authentication, user id {r.todo.fb}).</p>}
                  {r.todo?.photo && <p className="break-all">Remove the old profile photo from storage: {r.todo.photo}</p>}
                  {r.todo?.google && <p>Its Google sign-in also opens another profile, so it was left in place.</p>}
                  <button type="button" onClick={() => done(r.id)} disabled={busy === r.id} className="mt-2 inline-flex min-h-9 items-center rounded-lg bg-primary-900 px-3 text-[13px] font-semibold text-white disabled:opacity-60">
                    {busy === r.id ? "Saving" : "Done"}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
