// Browser-side image compression — the "WhatsApp trick".
// A phone photo can be 5-12 MB. We resize it (max dimension) and re-encode
// as JPEG at reduced quality, shrinking it to a few hundred KB before it
// ever leaves the device. This keeps us safely under Vercel's 4.5 MB request
// limit and keeps the MySQL database small.

export interface CompressResult {
  dataUrl: string; // "data:image/jpeg;base64,...."  (for preview)
  mimeType: string; // always "image/jpeg"
  base64: string; // raw base64 payload (no data: prefix) for upload
  bytes: number; // approx size of the compressed image in bytes
}

interface CompressOptions {
  maxDim?: number; // longest edge in px
  quality?: number; // starting JPEG quality 0..1
  maxBytes?: number; // shrink further until under this size
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image for compression."));
    img.src = src;
  });
}

// Rough byte size of a base64 string (4 base64 chars ≈ 3 bytes).
function base64Bytes(base64: string): number {
  return Math.floor((base64.length * 3) / 4);
}

export async function compressImage(
  source: File | string,
  opts: CompressOptions = {}
): Promise<CompressResult> {
  const { maxDim = 1600, quality = 0.8, maxBytes = 2_500_000 } = opts;

  const srcUrl =
    typeof source === "string" ? source : await fileToDataUrl(source);
  const img = await loadImage(srcUrl);

  // Scale so the longest edge is at most maxDim (never upscale).
  let { width, height } = img;
  const scale = Math.min(1, maxDim / Math.max(width, height));
  width = Math.round(width * scale);
  height = Math.round(height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");
  ctx.drawImage(img, 0, 0, width, height);

  // Re-encode as JPEG, stepping quality down until under maxBytes.
  let q = quality;
  let dataUrl = canvas.toDataURL("image/jpeg", q);
  let base64 = dataUrl.split(",")[1] || "";
  while (base64Bytes(base64) > maxBytes && q > 0.3) {
    q -= 0.12;
    dataUrl = canvas.toDataURL("image/jpeg", q);
    base64 = dataUrl.split(",")[1] || "";
  }

  return {
    dataUrl,
    mimeType: "image/jpeg",
    base64,
    bytes: base64Bytes(base64),
  };
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
