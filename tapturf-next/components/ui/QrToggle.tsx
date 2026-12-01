"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { QrCode } from "lucide-react";
import { gaEvent } from "@/lib/analytics/ga";
import { QR_COPY } from "@/lib/qr/qr";

/**
 * "Show QR code" for a link (a live score, a tournament): a button, and
 * under it the code once asked for. The code and the library that makes it
 * are fetched on the first tap only (QrPanel), so a share sheet costs
 * nothing more until then.
 */

const QrPanel = dynamic(() => import("./QrPanel"), {
  ssr: false,
  loading: () => (
    <p role="status" className="py-6 text-center text-[13px] text-primary-500">
      {QR_COPY.loading}
    </p>
  ),
});

export function QrToggle({ url, title, caption, from, className = "" }: { /** The link, or how to work it out on the tap (a page rendered on the server has no address of its own yet). */ url: string | (() => string); title: string; caption: string; from: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState("");
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          if (!open) {
            gaEvent("qr_show", { from });
            setLink(typeof url === "function" ? url() : url);
          }
          setOpen((v) => !v);
        }}
        className="press-tight w-full inline-flex items-center justify-center gap-2 h-12 rounded-full border-2 border-primary-200 bg-white text-[15px] font-bold text-primary-800"
      >
        <QrCode className="w-4 h-4" aria-hidden /> {open ? QR_COPY.hide : QR_COPY.show}
      </button>
      {open && (
        <div className="mt-2">
          <QrPanel url={link} title={title} caption={caption} from={from} />
        </div>
      )}
    </div>
  );
}
