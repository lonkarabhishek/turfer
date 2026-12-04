"use client";

import { useState } from "react";
import { FileDown, FileSpreadsheet } from "lucide-react";
import { fileBase, reportSheets } from "@/lib/auction/report";
import { toCsv } from "@/lib/auction/sheet";
import type { Auction } from "@/lib/auction/types";
import { writeXlsx } from "@/lib/auction/xlsx";
import type { HistoryStore } from "./useHistory";

/**
 * The auction's reports as files: one Excel workbook with every sheet, or
 * any one sheet as a CSV file. Built in the browser from the same rows
 * (lib/auction/report.ts) the page is drawn from, so they agree with it.
 * The history is read only when a download asks for it; if it can't be
 * read the workbook still comes, without that sheet, and says so.
 */

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const CSV = "text/csv;charset=utf-8";
const CSV_SHEETS = ["Summary", "Squads", "Players", "Top buys", "Unsold", "History"] as const;
type CsvSheet = (typeof CSV_SHEETS)[number];

/** Hands the browser a file to save, then lets go of it. */
function saveAs(parts: BlobPart[], type: string, name: string): void {
  const url = URL.createObjectURL(new Blob(parts, { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export function Downloads({ auction, history, className = "" }: { auction: Auction; history: HistoryStore; className?: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; warn: boolean } | null>(null);
  const base = fileBase(auction.name);

  const workbook = async () => {
    if (busy) return;
    setBusy("xlsx");
    setNote(null);
    const trail = await history.load();
    try {
      const name = `${base}.xlsx`;
      saveAs([new Uint8Array(writeXlsx(reportSheets(auction, trail)))], XLSX, name);
      setNote(trail ? { text: `Saved ${name}`, warn: false } : { text: `Saved ${name} without the History sheet: the history couldn't be read just now.`, warn: true });
    } catch {
      setNote({ text: "The workbook couldn't be made. Try again.", warn: true });
    }
    setBusy(null);
  };

  const csv = async (sheet: CsvSheet) => {
    if (busy) return;
    setNote(null);
    let trail = null;
    if (sheet === "History") {
      setBusy(sheet);
      trail = await history.load();
      setBusy(null);
      if (!trail) return setNote({ text: "The history couldn't be read just now. Try again.", warn: true });
    }
    try {
      const rows = reportSheets(auction, trail).find((s) => s.name === sheet)?.rows;
      if (!rows) throw new Error("no sheet");
      const name = `${base}-${slug(sheet)}.csv`;
      // The mark at the start tells Excel the file is UTF-8, so names in any script read right.
      saveAs(["﻿", toCsv(rows)], CSV, name);
      setNote({ text: `Saved ${name}`, warn: false });
    } catch {
      setNote({ text: "That file couldn't be made. Try again.", warn: true });
    }
  };

  return (
    <section aria-labelledby="au-downloads-title" className={`auction-panel p-4 ${className}`}>
      <h2 id="au-downloads-title" className="text-[17px] font-extrabold leading-tight">
        Download the reports
      </h2>
      <p className="mt-1 text-[13px]" style={{ color: "var(--au-dim)" }}>
        Every squad, every player and what they went for, {auction.status === "done" ? "ready" : "as it stands now,"} for Excel or Google Sheets.
      </p>
      <button type="button" onClick={workbook} disabled={busy !== null} className="auction-gold-fill mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-4 text-[15px] font-bold disabled:opacity-70">
        <FileSpreadsheet className="h-[18px] w-[18px]" aria-hidden />
        {busy === "xlsx" ? "Getting it ready..." : "Excel workbook"}
      </button>
      <p className="auction-label mt-4">One sheet as a CSV file</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {CSV_SHEETS.map((s) => (
          <button key={s} type="button" onClick={() => csv(s)} disabled={busy !== null} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 text-[13px] font-semibold text-white/90 hover:bg-white/10 disabled:opacity-60">
            <FileDown className="h-4 w-4 text-white/60" aria-hidden />
            {busy === s ? "Reading..." : s}
          </button>
        ))}
      </div>
      <p role="status" className={`mt-2 min-h-[1.25rem] break-words text-[13px] ${note?.warn ? "text-amber-300" : "text-white/70"}`}>
        {note?.text ?? ""}
      </p>
    </section>
  );
}
