"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { Sheet } from "@/components/tools/scorer/ui";
import { trackTool } from "@/lib/analytics/tools";
import { CERT_COPY as C, PLAYER_MAX, certificateOf } from "@/lib/tournament/certificate";
import { CERT_H, CERT_W, drawCertificate } from "./drawCertificate";

/**
 * "Certificates" on a finished tournament's page (the site owner, 1 Dec
 * 2026; every word is lib/tournament/certificate.ts): pick a team, type a
 * player's name or leave it for the team's own, see the certificate, then
 * download it or share it. The team that won gets "Champions", every other
 * a certificate of participation. Drawn on the phone as a picture the
 * shape of an A4 sheet; nothing is uploaded.
 */

type TeamChoice = { id: number; name: string; champion: boolean };

export function CertificateSheet({
  code,
  name,
  teams,
  format,
  venue,
  when,
  organiser,
  tool,
  onClose,
}: {
  code: string;
  name: string;
  teams: TeamChoice[];
  format: string | null;
  venue: string | null;
  when: string | null;
  organiser: string | null;
  tool: string;
  onClose: () => void;
}) {
  const [teamId, setTeamId] = useState<number>(() => (teams.find((t) => t.champion) ?? teams[0]).id);
  const [player, setPlayer] = useState("");
  const [note, setNote] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const team = teams.find((t) => t.id === teamId) ?? teams[0];
  const cert = useMemo(() => certificateOf({ code, tournament: name, team: team.name, champion: team.champion, player, format, venue, when, organiser }), [code, name, team, player, format, venue, when, organiser]);
  const nav = typeof navigator !== "undefined" ? (navigator as Navigator & { canShare?: (d: ShareData) => boolean }) : null;

  useEffect(() => {
    if (canvas.current && cert) drawCertificate(canvas.current, cert);
  }, [cert]);

  const blob = (): Promise<Blob | null> =>
    new Promise((resolve) => {
      const cv = canvas.current;
      if (!cv || !cert || !drawCertificate(cv, cert)) return resolve(null);
      try {
        cv.toBlob((b) => resolve(b), "image/png");
      } catch {
        resolve(null);
      }
    });

  const download = async () => {
    const b = await blob();
    if (!b || !cert) return setNote(C.failed);
    trackTool("tool_cta_clicked", tool, { href: "certificate", how: "download", kind: cert.kind });
    const url = URL.createObjectURL(b);
    const a = document.createElement("a");
    a.href = url;
    a.download = cert.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setNote(C.saved);
  };

  const share = async () => {
    const b = await blob();
    if (!b || !cert) return setNote(C.failed);
    const file = new File([b], cert.fileName, { type: "image/png" });
    if (!nav || typeof nav.share !== "function" || typeof nav.canShare !== "function" || !nav.canShare({ files: [file] })) return download();
    trackTool("tool_cta_clicked", tool, { href: "certificate", how: "share", kind: cert.kind });
    try {
      await nav.share({ files: [file], text: `${cert.name}: ${cert.line}` });
    } catch {
      /* closed the share sheet */
    }
  };

  return (
    <Sheet title={C.title} subtitle={C.subtitle} onClose={onClose} wide>
      <div className="px-4 pt-3 pb-4 space-y-3.5">
        <fieldset>
          <legend className="block text-[13px] font-semibold text-primary-800 mb-1.5">{C.team}</legend>
          <div role="radiogroup" aria-label={C.team} className="flex flex-wrap gap-1.5">
            {teams.map((t) => {
              const on = t.id === team.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    setTeamId(t.id);
                    setNote("");
                  }}
                  className={`press-tight min-h-11 max-w-full px-3.5 rounded-full border text-[14px] font-semibold truncate transition-colors ${on ? "border-accent-500 bg-accent-50 text-accent-800" : "border-primary-300 bg-white text-primary-700 hover:border-primary-400"}`}
                >
                  {t.name}
                  {t.champion ? ` · ${C.champions}` : ""}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div>
          <label htmlFor="cert-player" className="block text-[13px] font-semibold text-primary-800 mb-1.5">
            {C.player}
          </label>
          <input
            id="cert-player"
            type="text"
            value={player}
            onChange={(e) => {
              setPlayer(e.target.value.slice(0, PLAYER_MAX));
              setNote("");
            }}
            maxLength={PLAYER_MAX}
            autoComplete="off"
            className="w-full h-12 px-3.5 rounded-xl bg-primary-50 border border-primary-200 text-[16px] text-primary-900 placeholder:text-primary-300 focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:bg-white transition-colors"
          />
          <p className="mt-1 text-[12px] text-primary-500">{C.playerHint}</p>
        </div>

        <canvas ref={canvas} width={CERT_W} height={CERT_H} role="img" aria-label={cert ? `${cert.heading}. ${cert.lead} ${cert.name}, ${cert.line}.` : C.title} className="w-full h-auto rounded-xl border border-primary-200 bg-white" />

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => void download()} className="press-tight inline-flex items-center justify-center gap-2 h-12 rounded-full bg-accent-500 text-white text-[15px] font-bold hover:bg-accent-600">
            <Download className="w-4 h-4" aria-hidden /> {C.download}
          </button>
          <button type="button" onClick={() => void share()} className="press-tight inline-flex items-center justify-center gap-2 h-12 rounded-full border-2 border-primary-200 bg-white text-[15px] font-bold text-primary-800">
            <Share2 className="w-4 h-4" aria-hidden /> {C.share}
          </button>
        </div>
        <p role="status" className="min-h-4 text-center text-[13px] text-primary-500">
          {note}
        </p>
      </div>
    </Sheet>
  );
}
