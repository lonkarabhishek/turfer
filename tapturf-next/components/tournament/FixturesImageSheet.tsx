"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Share2 } from "lucide-react";
import { Sheet } from "@/components/tools/scorer/ui";
import { canvasPng, saveFile, sharesFile } from "@/components/ui/canvasFile";
import { trackTool } from "@/lib/analytics/tools";
import { FIXTURES_COPY, SHARE_ALL_MAX, fixturesImage, savedNote, severalNote, type FixturesImage, type FixturesInput } from "@/lib/tournament/fixturesImage";
import type { Resolved } from "@/lib/tournament/standings";
import { FIXTURES_H, FIXTURES_W, drawFixtures } from "./drawFixtures";

/**
 * "Share fixtures" on a tournament's page (the site owner, 6 Dec 2026;
 * every word is lib/tournament/fixturesImage.ts): the matches as a picture,
 * for anyone on the page, organiser or follower. The sheet shows the
 * picture, Share and Save image, and with more matches than one picture
 * holds, Previous and Next. Share hands the phone's share sheet every
 * picture at once where it takes several (up to SHARE_ALL_MAX), else the
 * one on screen; where files can't be shared at all it saves instead.
 * Drawn on the phone; nothing is uploaded.
 *
 * iOS Safari opens the share sheet, or saves a file, only from the tap
 * itself, so nothing is waited on in a tap: the files are made ahead, a
 * moment after the sheet opens, and one that is not ready yet is made
 * there and then (canvasPng does not wait).
 */

/** The button's word on the page that opens this sheet ("Share fixtures"), so the page needs one import. */
export { FIXTURES_COPY };
const C = FIXTURES_COPY;

/** Whether this browser's share sheet takes these files together. */
function sharesAll(files: File[]): boolean {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  try {
    return typeof nav.share === "function" && typeof nav.canShare === "function" && nav.canShare({ files });
  } catch {
    return false;
  }
}

export function FixturesImageSheet({ t, fixtures, tool, onClose }: { t: FixturesInput; fixtures: Resolved[]; tool: string; onClose: () => void }) {
  const image = useMemo(() => fixturesImage(t, fixtures), [t, fixtures]);
  const [at, setAt] = useState(0);
  const [note, setNote] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const scratch = useRef<HTMLCanvasElement | null>(null);
  // The files made so far, for the pictures as they are now: a result that comes in while the sheet is open starts them over.
  const kept = useRef<{ of: FixturesImage | null; files: (File | null)[] }>({ of: null, files: [] });
  // Sharing several at once was refused: after that, one at a time.
  const alone = useRef(false);
  const pages = image?.pages ?? [];
  const i = Math.min(at, Math.max(0, pages.length - 1));
  const page = pages[i] ?? null;

  useEffect(() => {
    if (canvas.current && page) drawFixtures(canvas.current, page);
  }, [page]);

  /** Picture n as a PNG file: the one made earlier, else made now, without waiting. */
  const fileOf = useCallback(
    (n: number): File | null => {
      const p = image?.pages[n];
      if (!image || !p) return null;
      if (kept.current.of !== image) kept.current = { of: image, files: [] };
      const had = kept.current.files[n];
      if (had) return had;
      const cv = (scratch.current ??= document.createElement("canvas"));
      const f = drawFixtures(cv, p) ? canvasPng(cv, p.fileName) : null;
      kept.current.files[n] = f;
      return f;
    },
    [image],
  );

  // Ahead of the tap: the picture on screen first, then the others Share would send with it, one at a time so the sheet stays smooth.
  useEffect(() => {
    if (!image) return;
    const count = image.pages.length;
    const todo = [i, ...(count <= SHARE_ALL_MAX ? image.pages.map((_, n) => n).filter((n) => n !== i) : [])];
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      const n = todo.shift();
      if (n === undefined) return;
      fileOf(n);
      timer = setTimeout(step, 40);
    };
    timer = setTimeout(step, 250);
    return () => clearTimeout(timer);
  }, [image, i, fileOf]);

  const go = (to: number) => {
    setAt(Math.max(0, Math.min(pages.length - 1, to)));
    setNote("");
  };

  const save = () => {
    const f = fileOf(i);
    if (!f || !page) return setNote(C.failed);
    trackTool("tool_cta_clicked", tool, { href: "fixtures", how: "download", pages: pages.length });
    saveFile(f);
    setNote(savedNote(page.marker));
  };

  const share = () => {
    const one = fileOf(i);
    if (!one || !page) return setNote(C.failed);
    if (!sharesFile(one)) return save();
    let files = [one];
    if (pages.length > 1 && pages.length <= SHARE_ALL_MAX && !alone.current) {
      const all = pages.map((_, n) => fileOf(n)).filter((f): f is File => f !== null);
      if (all.length === pages.length && sharesAll(all)) files = all;
    }
    trackTool("tool_cta_clicked", tool, { href: "fixtures", how: "share", pages: pages.length, sent: files.length });
    setNote("");
    navigator.share({ files }).catch((e: unknown) => {
      // Closed the share sheet: nothing to say. Several pictures refused together: one at a time from here on.
      if (files.length > 1 && !(e instanceof DOMException && e.name === "AbortError")) {
        alone.current = true;
        setNote(C.shareFailed);
      }
    });
  };

  const arrow = "press-tight inline-flex items-center justify-center w-11 h-11 rounded-full border border-primary-200 bg-white text-primary-800 hover:border-primary-400 disabled:opacity-35 disabled:hover:border-primary-200";

  return (
    <Sheet title={C.title} subtitle={C.subtitle} onClose={onClose}>
      <div className="pb-4 space-y-3">
        {page ? (
          <canvas ref={canvas} width={FIXTURES_W} height={FIXTURES_H} role="img" aria-label={page.alt} className="block mx-auto w-auto h-auto max-w-full max-h-[46vh] rounded-xl border border-primary-200 bg-primary-900" />
        ) : (
          <p className="py-6 text-center text-[14px] text-primary-600">{C.failed}</p>
        )}

        {pages.length > 1 && page && (
          <div className="flex items-center justify-center gap-3">
            <button type="button" onClick={() => go(i - 1)} disabled={i === 0} aria-label={C.previous} className={arrow}>
              <ChevronLeft className="w-5 h-5" aria-hidden />
            </button>
            <p aria-live="polite" className="min-w-[72px] text-center text-[14px] font-bold tabular-nums text-primary-900">
              {page.marker}
            </p>
            <button type="button" onClick={() => go(i + 1)} disabled={i === pages.length - 1} aria-label={C.next} className={arrow}>
              <ChevronRight className="w-5 h-5" aria-hidden />
            </button>
          </div>
        )}

        {page && (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={share} className="press-tight inline-flex items-center justify-center gap-2 h-12 rounded-full bg-accent-500 text-white text-[15px] font-bold hover:bg-accent-600">
              <Share2 className="w-4 h-4" aria-hidden /> {C.share}
            </button>
            <button type="button" onClick={save} className="press-tight inline-flex items-center justify-center gap-2 h-12 rounded-full border-2 border-primary-200 bg-white text-[15px] font-bold text-primary-800">
              <Download className="w-4 h-4" aria-hidden /> {C.save}
            </button>
          </div>
        )}
        <p role="status" className="min-h-4 text-center text-[13px] text-primary-500">
          {note || severalNote(pages.length)}
        </p>
      </div>
    </Sheet>
  );
}
