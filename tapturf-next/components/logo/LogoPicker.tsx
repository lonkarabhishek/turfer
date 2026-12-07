"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { smallImage } from "@/components/auction/imageFile";
import { LOGO_COPY, LOGO_SIDE, asLogoError, logoErrorText, readLogoV, type LogoError, type LogoKind } from "@/lib/logo/logo";
import { EventLogo } from "./EventLogo";

type Answer = { ok: true; v: number } | { error: LogoError };

async function send(kind: LogoKind, code: string, method: "POST" | "DELETE", body: object): Promise<Answer> {
  try {
    const r = await fetch(`/api/${kind}/${code}/logo`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = (await r.json().catch(() => null)) as { ok?: unknown; v?: unknown; error?: unknown } | null;
    if (r.ok && j?.ok === true) return { ok: true, v: readLogoV(j.v) };
    return { error: asLogoError(j?.error) };
  } catch {
    return { error: "unavailable" };
  }
}

/**
 * The organiser's way to add, change or take off the logo of an auction
 * or a tournament (lib/logo/logo.ts). The picture is made small in this
 * browser first (smallImage, whole: never cropped), so the file itself,
 * and whatever a camera wrote into it, is never sent. A change is kept as
 * soon as it is picked: there is no Save. secret: this browser's secret
 * for the auction or tournament; onChange: the new version (0 once it is
 * taken off), so the page can show it at once.
 */
export function LogoPicker({ kind, code, name, v, secret, onChange, disabled }: { kind: LogoKind; code: string; name: string; v: number; secret: string | null; onChange: (v: number) => void; disabled?: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const has = v > 0;
  const off = disabled || busy || !secret;

  const pick = async (f: File | undefined) => {
    if (!f || !secret) return;
    setBusy(true);
    setNote(null);
    const img = await smallImage(f, LOGO_SIDE, "contain");
    if (!img) {
      setBusy(false);
      return setNote({ text: logoErrorText("picture"), error: true });
    }
    const done = await send(kind, code, "POST", { secret, mime: img.mime, data: img.data });
    setBusy(false);
    if ("error" in done) return setNote({ text: logoErrorText(done.error), error: true });
    onChange(done.v);
    setNote({ text: has ? LOGO_COPY.changed : LOGO_COPY.added, error: false });
  };
  const remove = async () => {
    if (!secret) return;
    setBusy(true);
    setNote(null);
    const done = await send(kind, code, "DELETE", { secret });
    setBusy(false);
    if ("error" in done) return setNote({ text: logoErrorText(done.error), error: true });
    onChange(0);
    setNote({ text: LOGO_COPY.removed, error: false });
  };

  const button = "press-tight inline-flex items-center gap-1.5 min-h-11 px-4 rounded-full border border-primary-200 bg-white text-[14px] font-semibold text-primary-900 hover:border-accent-500 disabled:opacity-50";
  return (
    <div>
      <div className="flex items-center gap-3">
        {has ? (
          <EventLogo kind={kind} code={code} v={v} name={name} size={64} className="ring-1 ring-primary-200" />
        ) : (
          <span aria-hidden className="inline-flex w-16 h-16 shrink-0 items-center justify-center rounded-xl border border-dashed border-primary-300 bg-primary-50 text-primary-400">
            <ImagePlus className="w-6 h-6" />
          </span>
        )}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => (void pick(e.target.files?.[0]), (e.target.value = ""))} />
          <button type="button" onClick={() => file.current?.click()} disabled={off} className={button}>
            {busy ? <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden /> : <ImagePlus className="w-4 h-4" aria-hidden />}
            {has ? LOGO_COPY.change : LOGO_COPY.add}
          </button>
          {has && (
            <button type="button" onClick={() => void remove()} disabled={off} className={`${button} hover:border-red-400 hover:text-red-700`}>
              <Trash2 className="w-4 h-4" aria-hidden /> {LOGO_COPY.remove}
            </button>
          )}
        </div>
      </div>
      <p className="mt-2 text-[12px] leading-snug text-primary-500">
        {LOGO_COPY.hint} {LOGO_COPY.shown(kind)}
      </p>
      <p role="status" aria-live="polite" className={`mt-1 min-h-[18px] text-[13px] ${note?.error ? "text-red-600" : "text-accent-700"}`}>
        {busy ? LOGO_COPY.sending : (note?.text ?? "")}
      </p>
    </div>
  );
}
