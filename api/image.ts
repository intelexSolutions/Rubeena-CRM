import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getImage } from "./_lib/handlers.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const id = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
    if (!id) return res.status(400).json({ error: "Missing id" });

    const img = await getImage(id);
    if (!img) return res.status(404).json({ error: "Image not found" });

    res.setHeader("Content-Type", img.mimeType);
    // Images are immutable once stored, so cache aggressively.
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    return res.status(200).send(img.buffer);
  } catch (err: any) {
    console.error("/api/image error:", err);
    return res.status(500).json({ error: err.message || "Server error" });
  }
}
