"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ClipboardPaste, Download, FileSpreadsheet, ImageIcon, Upload } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import { money } from "@/lib/auction/rules";
import { PHOTO_FETCH_TOGETHER, PHOTO_LINK_HEADING, PHOTO_LINK_WORDS, photosSummary, type PhotoLinkWhy } from "@/lib/auction/photoLink";
import { SAMPLE_ROWS, SAMPLE_WIDTHS, SHEET_COLUMNS, notASheet, notSheetText, parseCsv, sheetPlayers, toCsv, type SheetRead } from "@/lib/auction/sheet";
import { MAX_IMPORT, MAX_PLAYERS, ROLE_SHORT } from "@/lib/auction/types";
import { readXlsx, writeXlsx, type Inflate } from "@/lib/auction/xlsx";
import { errorText, photoFromLink } from "../../api";
import { statsLine } from "../../ui";
import type { DeskCtx } from "../types";
import { ErrorLine, SheetHead, fieldCls, hintCls, primaryBtn, quietBtn } from "./bits";

/**
 * Players from a sheet: a CSV or Excel file (or rows pasted from one),
 * read here in the browser, shown before anything is added, then added
 * all at once or not at all. A row's photo link is fetched after that, a
 * few at a time (lib/auction/photoLink.ts): the players are on the list
 * whatever becomes of their photos.
 */

const FILE_MAX = 5_000_000;
const PREVIEW = 8;

class NoInflate extends Error {}
const MAX_INFLATED = 20 * 1024 * 1024;

/** Excel's compression, undone by the browser itself. */
const inflate: Inflate = async (data) => {
  if (typeof DecompressionStream === "undefined") throw new NoInflate();
  let stream: ReadableStream<Uint8Array>;
  try {
    stream = new Blob([data.slice()]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  } catch {
    throw new NoInflate();
  }
  // A sheet of 500 players is well under a megabyte unpacked: anything that swells past this is not one.
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_INFLATED) {
      void reader.cancel();
      throw new Error("sheet too big");
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4_000);
}

const sampleExcel = () => download("tapturf-auction-players.xlsx", new Blob([writeXlsx([{ name: "Players", rows: SAMPLE_ROWS, widths: SAMPLE_WIDTHS }]).slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
const sampleCsv = () => download("tapturf-auction-players.csv", new Blob(["﻿", toCsv(SAMPLE_ROWS)], { type: "text/csv;charset=utf-8" }));

type Read = SheetRead & { from: string };
/** The photos being fetched after an import: how far along, and the ones that did not come. */
type Photos = { total: number; done: number; failed: { name: string; why: PhotoLinkWhy | "save" }[]; left: number; over: boolean };

export function ImportSheet({ desk, onClose }: { desk: DeskCtx; onClose: () => void }) {
  const { auction } = desk.live;
  const unit = auction.settings.unit;
  const uid = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [read, setRead] = useState<Read | null>(null);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [working, setWorking] = useState(false);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [allSkipped, setAllSkipped] = useState(false);
  const [photos, setPhotos] = useState<Photos | null>(null);
  const stop = useRef(false);
  const [stopping, setStopping] = useState(false);
  const doneBtn = useRef<HTMLButtonElement>(null);
  // Closing the page mid-way stops the fetching: nobody is there to be told how it went.
  useEffect(() => {
    stop.current = false;
    return () => {
      stop.current = true;
    };
  }, []);
  const photosOver = photos?.over ?? false;
  useEffect(() => {
    if (photosOver) doneBtn.current?.focus();
  }, [photosOver]);

  const waiting = (desk.manage?.pending ?? []).filter((w) => w.status === "pending");
  const have = () => new Set([...auction.players.map((p) => p.name.toLowerCase()), ...waiting.map((w) => w.name.toLowerCase())]);
  const room = Math.max(0, MAX_PLAYERS - auction.players.length - waiting.length);

  const take = (rows: string[][], from: string) => {
    if (rows.length === 0) return setErr("That sheet is empty.");
    setErr("");
    setAllSkipped(false);
    setRead({ ...sheetPlayers(rows, have()), from });
  };

  const chooseFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    setErr("");
    if (file.size > FILE_MAX) return setErr("That file is too big to read here. Keep the sheet to the players' rows and try again.");
    setWorking(true);
    try {
      const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      const zip = head[0] === 0x50 && head[1] === 0x4b;
      // A picture, a PDF or another file that isn't a sheet is refused before it is read (lib/auction/sheet.ts).
      const wrong = notASheet(head, file.name, file.type);
      if (wrong) {
        setErr(wrong);
      } else if (zip || /\.xlsx$/i.test(file.name)) {
        take(await readXlsx(new Uint8Array(await file.arrayBuffer()), inflate), file.name);
      } else if (/\.xls$/i.test(file.name) || (head[0] === 0xd0 && head[1] === 0xcf)) {
        setErr("Old .xls files can't be read here. Save the sheet as .xlsx or CSV and choose that.");
      } else {
        const text = await file.text();
        const notText = notSheetText(text);
        if (notText) setErr(notText);
        else take(parseCsv(text), file.name);
      }
    } catch (e) {
      setErr(e instanceof NoInflate ? "Excel files can't be read in this browser. Save the sheet as CSV and choose that." : "That file couldn't be read as a sheet. Save it as CSV and try again.");
    }
    setWorking(false);
  };

  const add = async () => {
    if (!read || read.players.length === 0 || sending || desk.busy) return;
    setErr("");
    setSending(true);
    const n = read.players.length;
    const r = await desk.run({ op: "players_add", players: read.players }, { quiet: true });
    if (r.ok) {
      const added = `${n} ${n === 1 ? "player" : "players"} added from the sheet.`;
      // A new player's id is only in the answer: the newest with that name (a sheet's names are on the list once).
      const idOf = (name: string) => r.view?.players.filter((p) => p.name === name).reduce((m, p) => Math.max(m, p.id), 0) ?? 0;
      const wanted = read.players.flatMap((p, i) => {
        const url = read.photos[i];
        const id = url ? idOf(p.name) : 0;
        return url && id ? [{ id, name: p.name, url }] : [];
      });
      if (wanted.length === 0) {
        setSending(false);
        desk.say(added, "ok");
        return onClose();
      }
      const state: Photos = { total: wanted.length, done: 0, failed: [], left: wanted.length, over: false };
      setPhotos({ ...state });
      let next = 0;
      const worker = async () => {
        while (!stop.current && next < wanted.length) {
          const w = wanted[next++];
          const got = await photoFromLink(desk.live.auction.code, desk.secret, w.id, w.url);
          if (got.ok) state.done++;
          else {
            state.failed.push({ name: w.name, why: got.why });
            if (got.stop) stop.current = true;
          }
          state.left--;
          setPhotos({ ...state, failed: [...state.failed] });
        }
      };
      await Promise.all(Array.from({ length: Math.min(PHOTO_FETCH_TOGETHER, wanted.length) }, worker));
      desk.reload();
      setSending(false);
      const sum = photosSummary(state.done, state.failed, state.left);
      if (sum.ok) {
        desk.say(`${added} ${sum.text}`, "ok");
        return onClose();
      }
      desk.say(`${added} ${state.done} of ${state.total} photos added.`, "error");
      return setPhotos({ ...state, failed: [...state.failed], over: true });
    }
    setSending(false);
    setErr(
      r.error === "bad" && r.field === "size"
        ? "That sheet is too big to send in one go, so nothing was added. Split it into two sheets and import each."
        : r.error === "bad"
        ? "A row in the sheet was refused, so nothing was added. Check the sheet and try again."
        : r.error === "limit"
          ? `That would take the list past ${MAX_PLAYERS} players, so nothing was added.`
          : r.error === "closed"
            ? "The auction is over, so nobody can be added now."
            : `${errorText(r.error, r.field)} Nothing was added.`,
    );
  };

  const title = `${uid}-title`;
  const count = read?.players.length ?? 0;
  const tooMany = count > room;
  const defaults = read?.players.slice(0, PREVIEW).some((p) => p.base === null) ?? false;
  const linked = read?.photos.filter(Boolean).length ?? 0;
  return (
    <Sheet labelledBy={title} onClose={onClose} locked={sending}>
      <SheetHead id={title} title={photos ? "Players' photos" : "Import a sheet"} sub={read ? undefined : "Add many players at once from a CSV or Excel file."} onClose={onClose} locked={sending} />

      {photos ? (
        <div className="space-y-4">
          <div className={`rounded-2xl px-4 py-3.5 ${photos.over ? "bg-amber-50" : "bg-accent-50"}`} role="status" aria-live="polite">
            <p className="text-[18px] font-bold leading-tight text-primary-900">{photos.over ? `${photos.done} of ${photos.total} photos added` : `Adding photos: ${photos.total - photos.left} of ${photos.total}`}</p>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white" aria-hidden>
              <div className="h-full rounded-full bg-accent-500 motion-safe:transition-[width] motion-safe:duration-300" style={{ width: `${Math.round(((photos.total - photos.left) / photos.total) * 100)}%` }} />
            </div>
            <p className="mt-2 text-[13px] leading-snug text-primary-600">{photos.over ? "The players are all on the list. A player without a photo can be given one by hand: open them on the list." : "The players are on the list already. Keep this open until their photos are in."}</p>
          </div>

          {photos.failed.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-[14px] font-semibold text-amber-950">
                {photos.failed.length} {photos.failed.length === 1 ? "photo was" : "photos were"} not added
              </p>
              <ul className="mt-1.5 max-h-56 space-y-1 overflow-y-auto text-[13px] leading-snug text-amber-900">
                {photos.failed.map((f, i) => (
                  <li key={i} className="break-words">
                    <span className="font-semibold">{f.name}:</span> {f.why === "save" ? "the photo could not be saved" : PHOTO_LINK_WORDS[f.why]}.
                  </li>
                ))}
              </ul>
            </div>
          )}
          {photos.over && photos.left > 0 && (
            <p className={`${hintCls} !mt-0`}>
              {photos.left} {photos.left === 1 ? "photo was" : "photos were"} not tried.
            </p>
          )}

          {photos.over ? (
            <button ref={doneBtn} type="button" onClick={onClose} className={`${primaryBtn} w-full`}>
              Done
            </button>
          ) : (
            <button
              type="button"
              disabled={stopping}
              onClick={() => {
                stop.current = true;
                setStopping(true);
              }}
              className={`${quietBtn} w-full`}
            >
              {stopping ? "Stopping" : "Stop adding photos"}
            </button>
          )}
        </div>
      ) : !read ? (
        <div className="space-y-4">
          <input ref={fileRef} id={`${uid}-file`} type="file" accept=".csv,.xlsx,.tsv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => void chooseFile(e.target.files?.[0])} />
          <label htmlFor={`${uid}-file`} className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-primary-300 bg-primary-50 px-4 py-7 text-center hover:border-accent-400 focus-within:border-accent-500">
            <Upload className="h-7 w-7 text-accent-600" aria-hidden />
            <span className="text-[16px] font-semibold text-primary-900">{working ? "Reading the sheet" : "Choose a file"}</span>
            <span className="text-[13px] text-primary-500">.csv or .xlsx, up to {MAX_IMPORT} players</span>
          </label>

          <p className="text-[13px] leading-snug text-primary-600">
            <span className="font-semibold text-primary-800">Columns it understands:</span> {SHEET_COLUMNS}. Only the name is needed, and the headings can be in any order.
          </p>
          <p className="flex items-start gap-2 text-[13px] leading-snug text-primary-600">
            <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" aria-hidden />
            <span>
              <span className="font-semibold text-primary-800">{PHOTO_LINK_HEADING}:</span> a web link to the player&apos;s picture (https://...), as a sign-up form gives for an uploaded photo. Each picture is fetched once after the players are added and kept as their photo.
            </span>
          </p>

          <div className="rounded-2xl border border-primary-200 p-3.5">
            <p className="flex items-center gap-2 text-[14px] font-semibold text-primary-900">
              <FileSpreadsheet className="h-4 w-4 text-accent-600" aria-hidden /> Start from a sample
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button type="button" onClick={sampleExcel} className={`${quietBtn} !min-h-[44px] px-4 text-[14px]`}>
                <Download className="h-4 w-4" aria-hidden /> Download a sample (Excel)
              </button>
              <button type="button" onClick={sampleCsv} className={`${quietBtn} !min-h-[44px] px-4 text-[14px]`} aria-label="Download a sample (CSV)">
                <Download className="h-4 w-4" aria-hidden /> CSV
              </button>
            </div>
          </div>

          {pasting ? (
            <div>
              <label htmlFor={`${uid}-paste`} className="mb-1.5 block text-[13px] font-semibold text-primary-800">
                Paste rows copied from a spreadsheet
              </label>
              <textarea id={`${uid}-paste`} value={pasted} onChange={(e) => setPasted(e.target.value)} rows={5} spellCheck={false} autoCapitalize="off" placeholder={"Name\tRole\tBase price\tSet"} className={`${fieldCls} h-auto resize-y py-2.5 font-mono text-[16px] leading-snug`} />
              <button type="button" disabled={!pasted.trim()} onClick={() => { const no = notSheetText(pasted); if (no) setErr(no); else take(parseCsv(pasted), "the rows you pasted"); }} className={`${primaryBtn} mt-2 w-full`}>
                Read these rows
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setPasting(true)} className="inline-flex min-h-[44px] items-center gap-2 text-[14px] font-semibold text-accent-700 hover:underline">
              <ClipboardPaste className="h-4 w-4" aria-hidden /> Or paste rows copied from a spreadsheet
            </button>
          )}
          <ErrorLine>{err}</ErrorLine>
        </div>
      ) : (
        <div className="space-y-4">
          <div className={`rounded-2xl px-4 py-3.5 ${count > 0 && !tooMany ? "bg-accent-50" : "bg-amber-50"}`} role="status">
            <p className="text-[18px] font-bold leading-tight text-primary-900">{count === 0 ? "No players to add" : tooMany ? `${count} players are too many for the list` : `${count} ${count === 1 ? "player" : "players"} will be added`}</p>
            <p className="mt-1 break-words text-[13px] leading-snug text-primary-600">
              From {read.from}. {read.headed ? "The first row was read as headings." : "No headings were found, so the columns were read as Name, Role, Base price, Set."}
            </p>
            {linked > 0 && !tooMany && (
              <p className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-snug text-primary-700" data-photo-links>
                <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" aria-hidden />
                <span>
                  {linked === count ? (count === 1 ? "It has a photo link" : "All have a photo link") : `${linked} ${linked === 1 ? "has" : "have"} a photo link`}: the {linked === 1 ? "photo is" : "photos are"} fetched right after the {count === 1 ? "player is" : "players are"} added.
                </span>
              </p>
            )}
            {tooMany && (
              <p className="mt-1.5 text-[13px] font-semibold leading-snug text-amber-900">
                The list has room for {room} more ({MAX_PLAYERS} in all). Take some rows out of the sheet and choose it again.
              </p>
            )}
          </div>

          {count > 0 && (
            <div className="overflow-hidden rounded-2xl border border-primary-200">
              <div className="overflow-x-auto">
                <table className="w-full min-w-0 border-collapse text-left text-[13px]">
                  <caption className="sr-only">The first players in the sheet</caption>
                  <thead>
                    <tr className="bg-primary-50 text-[11px] font-bold uppercase tracking-wide text-primary-500">
                      <th scope="col" className="px-3 py-2 font-bold">
                        Player
                      </th>
                      <th scope="col" className="px-2 py-2 font-bold">
                        Set
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-bold">
                        Base
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-primary-100">
                    {read.players.slice(0, PREVIEW).map((p, i) => (
                      <tr key={i} className="align-top">
                        <td className="px-3 py-2">
                          <span className="block break-words font-semibold text-primary-900">
                            {p.name}
                            {p.role && <span className="ml-1.5 text-[11px] font-bold text-primary-500">{ROLE_SHORT[p.role]}</span>}
                            {read.photos[i] && (
                              <span className="ml-1.5 inline-flex items-center gap-0.5 align-middle text-[11px] font-bold text-accent-700">
                                <ImageIcon className="h-3 w-3" aria-hidden /> Photo
                              </span>
                            )}
                          </span>
                          {(statsLine(p) || p.stats.note) && <span className="block break-words text-[12px] text-primary-500">{[statsLine(p), p.stats.note].filter(Boolean).join(" · ")}</span>}
                        </td>
                        <td className="break-words px-2 py-2 text-primary-700">{p.set ?? ""}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-primary-700">{p.base === null ? <span className="text-primary-400">{money(auction.settings.basePrice, unit)}</span> : money(p.base, unit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {(count > PREVIEW || defaults) && (
                <p className="border-t border-primary-100 bg-primary-50 px-3 py-2 text-[12px] text-primary-500">
                  {count > PREVIEW ? `and ${count - PREVIEW} more. ` : ""}
                  {defaults ? "A grey base price is the auction's own: the sheet gave none." : ""}
                </p>
              )}
            </div>
          )}

          {read.skipped.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-[14px] font-semibold text-amber-950">
                {read.skipped.length} {read.skipped.length === 1 ? "row was" : "rows were"} left out
              </p>
              <ul className="mt-1.5 space-y-1 text-[13px] leading-snug text-amber-900">
                {(allSkipped ? read.skipped : read.skipped.slice(0, 6)).map((s) => (
                  <li key={s.row} className="break-words">
                    <span className="font-semibold tabular-nums">Row {s.row}:</span> {s.why}
                  </li>
                ))}
              </ul>
              {read.skipped.length > 6 && !allSkipped && (
                <button type="button" onClick={() => setAllSkipped(true)} className="mt-1 inline-flex min-h-[44px] items-center text-[13px] font-semibold text-amber-950 underline">
                  Show all {read.skipped.length}
                </button>
              )}
            </div>
          )}

          {read.badPhotos.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3" data-bad-photo-links>
              <p className="text-[14px] font-semibold text-amber-950">
                {read.badPhotos.length} photo {read.badPhotos.length === 1 ? "link" : "links"} can&apos;t be used
              </p>
              <p className="mt-1 break-words text-[13px] leading-snug text-amber-900">
                {read.badPhotos.length === 1 ? "This player is" : "These players are"} added without a photo, since the cell is not a web link (https://...):{" "}
                {read.badPhotos
                  .slice(0, 6)
                  .map((b) => `${b.name} (row ${b.row})`)
                  .join(", ")}
                {read.badPhotos.length > 6 ? ` and ${read.badPhotos.length - 6} more` : ""}.
              </p>
            </div>
          )}

          {read.over > 0 && (
            <p className={`${hintCls} !mt-0`}>
              {read.over} more {read.over === 1 ? "row was" : "rows were"} past the limit of {MAX_IMPORT} players in one sheet and {read.over === 1 ? "was" : "were"} not read. Import the rest as a second sheet.
            </p>
          )}

          <ErrorLine>{err}</ErrorLine>
          <div className="flex flex-col gap-2 min-[420px]:flex-row-reverse">
            <button type="button" disabled={count === 0 || tooMany || sending || desk.busy} onClick={() => void add()} className={`${primaryBtn} min-[420px]:flex-1`}>
              {sending ? "Adding" : count === 0 ? "Nothing to add" : `Add ${count} ${count === 1 ? "player" : "players"}`}
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={() => {
                setRead(null);
                setErr("");
              }}
              className={`${quietBtn} min-[420px]:flex-1`}
            >
              Another sheet
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
