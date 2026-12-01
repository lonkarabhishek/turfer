/**
 * A canvas as a PNG file, made at once (no waiting): iOS Safari only opens
 * the share sheet, or saves a file, from the tap itself, and waiting on
 * canvas.toBlob first can lose the tap. Used by the pictures drawn on the
 * phone (the Player of the Match card, tournament certificates).
 */
export function canvasPng(canvas: HTMLCanvasElement, name: string): File | null {
  try {
    const url = canvas.toDataURL("image/png");
    const bin = atob(url.slice(url.indexOf(",") + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], name, { type: "image/png" });
  } catch {
    return null;
  }
}

/** Whether this browser's share sheet takes this file. */
export function sharesFile(file: File): boolean {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  try {
    return typeof nav.share === "function" && typeof nav.canShare === "function" && nav.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/** Saves the file to the device's downloads. */
export function saveFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
