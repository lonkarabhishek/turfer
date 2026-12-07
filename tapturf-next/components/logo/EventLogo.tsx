"use client";

import { useState, type CSSProperties } from "react";
import { LOGO_COPY, logoUrl, type LogoKind } from "@/lib/logo/logo";

/**
 * An auction's or a tournament's logo (lib/logo/logo.ts), at the version
 * the page's own read gave it. Nothing at all with no logo (v under 1) or
 * when the picture can't be loaded, so a name stands alone exactly as it
 * did before logos. The box is its size from the first frame (width and
 * height are set), so nothing beside it moves when the picture arrives.
 * Shown whole on white: a logo is whatever shape its organiser's file was.
 * sizeClass: its size in classes instead, where it changes with the screen
 * ("h-14 w-14 sm:h-[72px] sm:w-[72px]"); `size` is then only the picture's
 * own width and height as the browser is told them.
 */
export function EventLogo({ kind, code, v, name, size = 48, sizeClass, className = "" }: { kind: LogoKind; code: string; v: number | null | undefined; name: string; size?: number; sizeClass?: string; className?: string }) {
  const [broken, setBroken] = useState(0);
  const version = v ?? 0;
  if (version < 1 || broken === version) return null;
  const box: CSSProperties | undefined = sizeClass ? undefined : { width: size, height: size };
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={logoUrl(kind, code, version)}
      alt={LOGO_COPY.alt(name)}
      width={size}
      height={size}
      decoding="async"
      onError={() => setBroken(version)}
      className={`shrink-0 rounded-xl bg-white object-contain ${sizeClass ?? ""} ${className}`}
      style={box}
    />
  );
}
