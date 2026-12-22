"use client";

import { useState } from "react";
import { BarChart3, Share2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";

/**
 * Share a player's stats, and their profile, from their public profile page (the site owner, 22 Dec 2026: "we should be
 * able to share stats for other players too", "stats sharing isnt on web yet? Make it available for web too pls").
 * "Share stats" shares the picture GET /api/og/stats/<username> draws (lib/og/statsCard.tsx: only what this page shows)
 * through the phone's share sheet as a file, else downloads it. "Share profile" shares this page's link; the profile's own
 * player has "Share my profile" (ShareProfile) instead, so it is left out for them. Every profile on /u is public.
 */
export function ShareStats({ username, name }: { username: string; name: string }) {
  const { user } = useAuth();
  const mine = !!user?.username && user.username === username;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const shareStats = async () => {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch(`/api/og/stats/${encodeURIComponent(username)}`);
      if (!res.ok) throw new Error("no picture");
      const blob = await res.blob();
      const file = new File([blob], `tapturf-${username}-stats.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: mine ? "My TapTurf stats" : `${name} on TapTurf` });
        } catch {
          // They closed the share sheet.
        }
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      setNote("Saved the picture. Share it from your downloads.");
    } catch {
      setNote("Couldn't make the picture. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };
  const shareProfile = async () => {
    const url = `${window.location.origin}/u/${username}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "TapTurf", text: `${name} on TapTurf`, url });
        return;
      }
    } catch {
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${name} on TapTurf: ${url}`)}`, "_blank", "noopener");
  };
  const btn = "inline-flex items-center justify-center gap-2 min-h-[44px] rounded-full border border-primary-200 bg-white px-5 text-[14px] font-semibold text-primary-800 hover:border-accent-500 transition-colors focus-neon disabled:opacity-60";
  return (
    <div className="mt-3 flex flex-col items-center gap-1" data-share-stats="">
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => void shareStats()} disabled={busy} className={btn}>
          <BarChart3 className="h-4 w-4 text-accent-600" aria-hidden />
          {busy ? "Making the picture…" : mine ? "Share my stats" : "Share stats"}
        </button>
        {!mine && (
          <button type="button" onClick={() => void shareProfile()} className={btn}>
            <Share2 className="h-4 w-4 text-accent-600" aria-hidden />
            Share profile
          </button>
        )}
      </div>
      {note && (
        <p role="status" className="text-[13px] text-primary-500">
          {note}
        </p>
      )}
    </div>
  );
}
