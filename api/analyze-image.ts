import type { VercelRequest, VercelResponse } from "@vercel/node";
import { analyzeImage } from "./_lib/handlers.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).json({ error: "Method Not Allowed" });
    }
    const { mimeType, base64Data } = req.body || {};
    if (!mimeType || !base64Data) {
      return res.status(400).json({ error: "Missing mimeType or base64Data." });
    }
    return res.status(200).json(await analyzeImage(mimeType, base64Data));
  } catch (err: any) {
    console.error("/api/analyze-image error:", err);
    return res.status(500).json({ error: err.message || "Failed to analyze image." });
  }
}
