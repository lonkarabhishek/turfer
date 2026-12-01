"use client";

import { useMemo, useState } from "react";
import { Check, Download } from "lucide-react";
import { gaEvent } from "@/lib/analytics/ga";
import { QR_COPY, QUIET, qrFileName, qrMatrix, qrPath, qrSide, shortLink, type QrMatrix } from "@/lib/qr/qr";

/**
 * The QR code of a link, drawn here on the phone (lib/qr/qr.ts): dark
 * squares on white whatever the page's colours, so any camera reads it,
 * with the link under it and a button that saves it as a picture to print
 * or post. Loaded only when someone asks for the code (QrToggle).
 */

/** The picture that is saved: the code large on white, the title and the link under it. */
function drawPng(m: QrMatrix, title: string, link: string): string | null {
  const W = 1080;
  const side = qrSide(m);
  const cell = Math.floor(900 / side);
  const qr = cell * side;
  const H = qr + 300;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, W, H);
  const x0 = Math.round((W - qr) / 2);
  const y0 = 60;
  g.fillStyle = "#111827";
  for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) if (m.dark[r * m.size + c]) g.fillRect(x0 + (c + QUIET) * cell, y0 + (r + QUIET) * cell, cell, cell);
  g.textAlign = "center";
  g.textBaseline = "middle";
  const fit = (text: string, weight: string, start: number, y: number, colour: string) => {
    let size = start;
    do {
      g.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      size -= 2;
    } while (g.measureText(text).width > W - 120 && size > 22);
    g.fillStyle = colour;
    g.fillText(text, W / 2, y, W - 80);
  };
  if (title) fit(title, "700", 52, y0 + qr + 70, "#111827");
  fit(link, "500", 36, y0 + qr + (title ? 140 : 100), "#4b5563");
  fit("Scan to open on TapTurf", "500", 30, y0 + qr + (title ? 200 : 160), "#6b7280");
  return canvas.toDataURL("image/png");
}

export default function QrPanel({ url, title, caption, from }: { url: string; title: string; caption: string; from: string }) {
  const m = useMemo(() => qrMatrix(url), [url]);
  const [saved, setSaved] = useState(false);
  if (!m) return <p className="text-[13px] text-red-700">{QR_COPY.failed}</p>;
  const side = qrSide(m);

  const save = () => {
    const href = drawPng(m, title, shortLink(url));
    if (!href) return;
    const a = document.createElement("a");
    a.href = href;
    a.download = qrFileName(title);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setSaved(true);
    gaEvent("qr_save", { from });
  };

  return (
    <div className="rounded-2xl border border-primary-200 bg-white p-4 text-center">
      <svg role="img" aria-label={`QR code for ${shortLink(url)}`} viewBox={`0 0 ${side} ${side}`} shapeRendering="crispEdges" className="mx-auto w-full max-w-[240px] h-auto rounded-lg bg-white">
        <rect width={side} height={side} fill="#ffffff" />
        <path d={qrPath(m)} fill="#111827" />
      </svg>
      <p className="mt-2 text-[14px] font-semibold text-primary-900">{caption}</p>
      <p className="text-[12px] text-primary-500 break-all">{shortLink(url)}</p>
      <button type="button" onClick={save} className="press-tight mt-3 inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-full border border-primary-200 bg-white text-[14px] font-semibold text-primary-800 hover:border-accent-400">
        {saved ? <Check className="w-4 h-4 text-accent-600" aria-hidden /> : <Download className="w-4 h-4" aria-hidden />} {QR_COPY.save}
      </button>
      <span className="sr-only" aria-live="polite">
        {saved ? QR_COPY.saved : ""}
      </span>
    </div>
  );
}
