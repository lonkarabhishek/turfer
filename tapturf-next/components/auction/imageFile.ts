import { IMAGE_MAX_BYTES } from "@/lib/auction/types";

/**
 * A picture someone chose, made small enough to keep: cropped square from
 * its middle, at most 256 px a side, JPEG, under IMAGE_MAX_BYTES (the
 * quality steps down until it fits). Done in the browser, so the original
 * (and whatever a phone's camera wrote into it: place, time, device) is
 * never sent. null when it is not a picture the browser can read.
 * fit "contain" keeps the whole picture instead, on white, with its longer
 * side at most `side`: a logo is rarely square, and cropping one cuts its
 * words off (lib/logo/logo.ts).
 */
export async function smallImage(file: Blob, side = 256, fit: "cover" | "contain" = "cover"): Promise<{ mime: "image/jpeg"; data: string; url: string } | null> {
  let bitmap: ImageBitmap | HTMLImageElement;
  let revoke: string | null = null;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    // Some browsers can't make a bitmap of every type they can still show.
    try {
      revoke = URL.createObjectURL(file);
      bitmap = await new Promise<HTMLImageElement>((ok, no) => {
        const img = new Image();
        img.onload = () => ok(img);
        img.onerror = () => no(new Error("not a picture"));
        img.src = revoke as string;
      });
    } catch {
      if (revoke) URL.revokeObjectURL(revoke);
      return null;
    }
  }
  try {
    const w = "naturalWidth" in bitmap ? bitmap.naturalWidth : bitmap.width;
    const h = "naturalHeight" in bitmap ? bitmap.naturalHeight : bitmap.height;
    if (!w || !h) return null;
    const crop = Math.min(w, h);
    // Whole: a square as wide as the picture's longer side, never larger than `side`.
    const out = fit === "contain" ? Math.min(side, Math.max(w, h)) : Math.min(side, crop);
    const canvas = document.createElement("canvas");
    canvas.width = out;
    canvas.height = out;
    const g = canvas.getContext("2d");
    if (!g) return null;
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, out, out);
    g.imageSmoothingQuality = "high";
    if (fit === "contain") {
      // The whole picture, in the middle of the square.
      const scale = out / Math.max(w, h);
      const dw = Math.max(1, Math.round(w * scale));
      const dh = Math.max(1, Math.round(h * scale));
      g.drawImage(bitmap, 0, 0, w, h, Math.round((out - dw) / 2), Math.round((out - dh) / 2), dw, dh);
    } else {
      // A little above the middle: faces sit in the upper half of most photos.
      g.drawImage(bitmap, (w - crop) / 2, Math.max(0, (h - crop) * 0.35), crop, crop, 0, 0, out, out);
    }
    for (const q of [0.86, 0.78, 0.68, 0.56, 0.44]) {
      const url = canvas.toDataURL("image/jpeg", q);
      const data = url.slice(url.indexOf(",") + 1);
      if (!url.startsWith("data:image/jpeg")) return null;
      if (Math.floor((data.length * 3) / 4) <= IMAGE_MAX_BYTES) return { mime: "image/jpeg", data, url };
    }
    return null;
  } finally {
    if (revoke) URL.revokeObjectURL(revoke);
    if ("close" in bitmap) bitmap.close();
  }
}
