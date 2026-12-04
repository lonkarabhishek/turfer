"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Camera, CheckCircle2, Loader2, UserPlus } from "lucide-react";
import { NOTE_MAX, PLAYER_MAX, ROLES, ROLE_LABEL, type Auction, type Role, type Stats } from "@/lib/auction/types";
import { errorText, register } from "./api";
import { smallImage } from "./imageFile";

/**
 * A player puts their own name in for an auction (/auction/<code>/register):
 * no sign-in, one screen on a phone. Name, role, a few numbers, a note and
 * a photo, all but the name optional. The organiser approves each name
 * before anyone else sees it. The photo is made small in the browser
 * (imageFile.ts), so the original never leaves the phone. Closed when the
 * organiser turned registration off, or the auction is over.
 */

const INPUT = "w-full h-12 px-3.5 rounded-xl bg-primary-50 border border-primary-200 text-[16px] text-primary-900 placeholder:text-primary-300 focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:bg-white transition-colors";
const LABEL = "block text-[13px] font-semibold text-primary-800 mb-1.5";
const NAME_HINT = "Just your name, no phone number or link";
const NUMBERS: { key: "matches" | "runs" | "wickets"; label: string }[] = [
  { key: "matches", label: "Matches" },
  { key: "runs", label: "Runs" },
  { key: "wickets", label: "Wickets" },
];

type Photo = { mime: string; data: string; url: string };
type Problem = { text: string; field?: "name" | "note" | "photo" };

/** A name the server would turn away: digits that look like a phone number, or a link (lib/auction/payload.ts readRegister). */
const looksWrong = (name: string) => /https?:|www\.|\.com|\.in\b/i.test(name) || /\d{5,}/.test(name.replace(/\s/g, ""));

export function RegisterForm({ initial, serverNow }: { initial: Auction; serverNow: number }) {
  void serverNow;
  const { code } = initial;
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role | null>(null);
  const [nums, setNums] = useState({ matches: "", runs: "", wickets: "" });
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  /** Sent: whose name went in. */
  const [sent, setSent] = useState<string | null>(null);
  /** The organiser closed registration while this page was open. */
  const [shut, setShut] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const problemRef = useRef<HTMLParagraphElement>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (problem) problemRef.current?.focus();
  }, [problem]);
  useEffect(() => {
    if (sent) sentRef.current?.focus();
  }, [sent]);

  const page = `/auction/${code}`;
  const closed = shut || !initial.settings.registration || initial.status === "done";

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    setReading(true);
    const small = await smallImage(file);
    setReading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (!small) return setProblem({ text: errorText("bad", "photo"), field: "photo" });
    setPhoto(small);
  };

  const reset = () => {
    setName("");
    setRole(null);
    setNums({ matches: "", runs: "", wickets: "" });
    setNote("");
    setPhoto(null);
    setProblem(null);
    setSent(null);
  };

  const submit = async () => {
    if (busy) return;
    const clean = name.replace(/\s+/g, " ").trim();
    if (!clean) return setProblem({ text: "Type your name first.", field: "name" });
    if (looksWrong(clean)) return setProblem({ text: `${NAME_HINT}.`, field: "name" });
    const stats: Stats = {};
    for (const { key } of NUMBERS) if (nums[key] !== "") stats[key] = Number(nums[key]);
    const said = note.replace(/\s+/g, " ").trim();
    if (said) stats.note = said;
    setProblem(null);
    setBusy(true);
    const res = await register(code, { name: clean, role, stats, ...(photo ? { photo: { mime: photo.mime, data: photo.data } } : {}) });
    setBusy(false);
    if ("ok" in res) return setSent(clean);
    if (res.error === "closed") return setShut(true);
    if (res.error === "limit") return setProblem({ text: "That's the limit from this network for today, or the list is full. Ask the organiser to add you." });
    if (res.error === "bad" && res.field === "name") return setProblem({ text: `${NAME_HINT}.`, field: "name" });
    if (res.error === "bad" && res.field === "note") return setProblem({ text: "Keep the note to cricket: no phone number or link.", field: "note" });
    if (res.error === "bad" && res.field === "photo") return setProblem({ text: errorText("bad", "photo"), field: "photo" });
    setProblem({ text: errorText(res.error, res.field) });
  };

  const shell = "mx-auto w-full max-w-md px-4 pb-28 pt-5 sm:px-6 md:pb-12 md:pt-10";
  const kicker = <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent-600">Player auction</p>;

  if (closed) {
    return (
      <article className={shell}>
        {kicker}
        <h1 className="mt-1 break-words font-display text-[26px] leading-[1.1] tracking-tight text-primary-900 sm:text-3xl">Registration is closed for {initial.name}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-primary-600">{initial.status === "done" ? "This auction is over, so no new names are being taken." : "The organiser isn't taking new names on this link right now. Ask them to add you."}</p>
        <Link href={page} prefetch={false} className="press-tight mt-5 inline-flex min-h-[48px] items-center justify-center rounded-full bg-primary-600 px-6 text-[15px] font-semibold text-white hover:bg-primary-900">
          See the auction
        </Link>
      </article>
    );
  }

  if (sent) {
    return (
      <article className={shell}>
        <div role="status" className="rounded-3xl border border-primary-200 bg-white p-6 text-center shadow-soft">
          <CheckCircle2 className="mx-auto h-12 w-12 text-accent-500" aria-hidden />
          <h1 ref={sentRef} tabIndex={-1} className="mt-3 font-display text-[24px] leading-tight tracking-tight text-primary-900 focus:outline-none">
            You&apos;re in the list for approval
          </h1>
          <p className="mt-2 break-words text-[15px] leading-relaxed text-primary-600">
            <span className="font-semibold text-primary-900">{sent}</span> has gone to the organiser of {initial.name}. Once they say yes, the name shows on the auction&apos;s pages.
          </p>
          <Link href={page} prefetch={false} className="press-tight mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-primary-600 px-6 text-[15px] font-semibold text-white hover:bg-primary-900">
            See the auction
          </Link>
          <button type="button" onClick={reset} className="press-tight mt-2 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-primary-200 px-6 text-[15px] font-semibold text-primary-800 hover:border-accent-400">
            <UserPlus className="h-4 w-4" aria-hidden /> Register another player
          </button>
        </div>
      </article>
    );
  }

  const nameOff = problem?.field === "name";
  return (
    <article className={shell}>
      <header className="mb-4">
        {kicker}
        <h1 className="mt-1 break-words font-display text-[26px] leading-[1.1] tracking-tight text-primary-900 sm:text-3xl">Put your name in for {initial.name}</h1>
        <p className="mt-1.5 text-[14px] leading-snug text-primary-600">The organiser approves each name before it shows, then teams bid for you on auction day.</p>
      </header>

      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div>
          <label htmlFor="rg-name" className={LABEL}>
            Your name
          </label>
          <input id="rg-name" type="text" value={name} onChange={(e) => setName(e.target.value.slice(0, PLAYER_MAX))} maxLength={PLAYER_MAX} autoComplete="name" autoCapitalize="words" enterKeyHint="next" placeholder="Rohan Patil" aria-invalid={nameOff || undefined} aria-describedby="rg-name-hint" className={`${INPUT} ${nameOff ? "!border-red-400" : ""}`} />
          <p id="rg-name-hint" className={`mt-1 text-[12px] ${nameOff ? "font-medium text-red-700" : "text-primary-500"}`}>
            {NAME_HINT}.
          </p>
        </div>

        <div>
          <p id="rg-role" className={LABEL}>
            What you play as
          </p>
          <div role="radiogroup" aria-labelledby="rg-role" className="grid grid-cols-2 gap-2">
            {ROLES.map((r) => (
              <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => setRole(r)} className={`press-tight min-h-[48px] rounded-xl border-2 px-2 text-[15px] font-semibold leading-tight ${role === r ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800 hover:border-accent-400"}`}>
                {ROLE_LABEL[r]}
              </button>
            ))}
            <button type="button" role="radio" aria-checked={role === null} onClick={() => setRole(null)} className={`press-tight col-span-2 min-h-[44px] rounded-xl border-2 px-2 text-[14px] font-semibold ${role === null ? "border-primary-900 bg-primary-100 text-primary-900" : "border-primary-200 bg-white text-primary-600 hover:border-accent-400"}`}>
              Not sure
            </button>
          </div>
        </div>

        <fieldset>
          <legend className={LABEL}>
            Your numbers <span className="font-normal text-primary-500">(optional)</span>
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {NUMBERS.map(({ key, label }) => (
              <label key={key} className="block">
                <span className="mb-1 block text-[12px] font-medium text-primary-500">{label}</span>
                <input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={nums[key]} onChange={(e) => setNums({ ...nums, [key]: e.target.value.replace(/[^0-9]/g, "").slice(0, 5) })} className={`${INPUT} tabular-nums`} />
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="rg-note" className={LABEL}>
            Anything the captains should know <span className="font-normal text-primary-500">(optional)</span>
          </label>
          <input id="rg-note" type="text" value={note} onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))} maxLength={NOTE_MAX} autoComplete="off" placeholder="Opening bat, left-arm spin..." aria-invalid={problem?.field === "note" || undefined} className={`${INPUT} ${problem?.field === "note" ? "!border-red-400" : ""}`} />
        </div>

        <div className="flex items-center gap-3">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo.url} alt="Your photo" width={64} height={64} className="h-16 w-16 shrink-0 rounded-2xl border border-primary-200 object-cover" />
          ) : (
            <span aria-hidden className="inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-dashed border-primary-300 bg-primary-50 text-primary-400">
              {reading ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" /> : <Camera className="h-5 w-5" />}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-primary-800">
              Photo <span className="font-normal text-primary-500">(optional)</span>
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
              <input ref={fileRef} id="rg-photo" type="file" accept="image/*" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
              <label htmlFor="rg-photo" className="press-tight inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-primary-200 px-4 text-[14px] font-semibold text-primary-800 hover:border-accent-400 has-[:focus-visible]:ring-2">
                {photo ? "Change photo" : "Add a photo"}
              </label>
              {photo && (
                <button type="button" onClick={() => setPhoto(null)} className="inline-flex min-h-[44px] items-center text-[14px] font-semibold text-primary-600 underline decoration-primary-300 underline-offset-4 hover:text-red-700">
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>

        <div>
          {problem && (
            <p ref={problemRef} tabIndex={-1} role="alert" className="mb-3 rounded-2xl bg-red-50 px-4 py-3 text-[14px] font-medium leading-snug text-red-800 focus:outline-none focus:ring-2 focus:ring-red-300">
              {problem.text}
            </p>
          )}
          <p className="mb-3 text-[12px] leading-snug text-primary-500">Your name, role, numbers and photo are shown on this auction&apos;s pages once the organiser approves. Don&apos;t add a phone number.</p>
          <button type="submit" disabled={busy || reading} className="press-tight inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-primary-600 px-5 text-[16px] font-semibold text-white hover:bg-primary-900 disabled:opacity-50">
            {busy && <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden />}
            {busy ? "Sending" : "Put my name in"}
          </button>
        </div>
      </form>
    </article>
  );
}
