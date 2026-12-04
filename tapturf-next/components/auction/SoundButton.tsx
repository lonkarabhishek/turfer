"use client";

import { Volume2, VolumeX } from "lucide-react";

/** The room's sound switch: off until tapped (a browser plays nothing before a tap). */
export function SoundButton({ on, toggle, className = "" }: { on: boolean; toggle: () => void; className?: string }) {
  return (
    <button type="button" onClick={toggle} aria-pressed={on} className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-[13px] font-semibold text-white/90 hover:bg-white/10 ${className}`}>
      {on ? <Volume2 className="h-4 w-4" aria-hidden /> : <VolumeX className="h-4 w-4" aria-hidden />}
      {on ? "Sound on" : "Sound off"}
    </button>
  );
}
