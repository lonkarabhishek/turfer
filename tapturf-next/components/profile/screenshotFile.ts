import { SHOT_MAX_BYTES } from "@/lib/stats/importRoutes";

/**
 * A screenshot someone chose, made small enough to send and still easy
 * to read: its whole picture, its longer side at most 1600 px, JPEG,
 * under SHOT_MAX_BYTES (the quality steps down until it fits, then the
 * size). Done in the browser, so the original file is never sent. null
 * when it is not a picture the browser can read.
 */
export async function screenshotFile(file: Blob): Promise<{ media: "image/jpeg"; data: string; url: string } | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return null;
  }
  try {
    const { width: w, height: h } = bitmap;
    if (!w || !h) return null;
    for (const side of [1600, 1280, 1024]) {
      const scale = Math.min(1, side / Math.max(w, h));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const g = canvas.getContext("2d");
      if (!g) return null;
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.imageSmoothingQuality = "high";
      g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const q of [0.84, 0.74, 0.62]) {
        const url = canvas.toDataURL("image/jpeg", q);
        if (!url.startsWith("data:image/jpeg")) return null;
        const data = url.slice(url.indexOf(",") + 1);
        if (Math.floor((data.length * 3) / 4) <= SHOT_MAX_BYTES) return { media: "image/jpeg", data, url };
      }
    }
    return null;
  } finally {
    bitmap.close();
  }
}
