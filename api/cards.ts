import type { VercelRequest, VercelResponse } from "@vercel/node";
import { listCards, createCard, deleteCard } from "./_lib/handlers.js";
import { requireUser, requireDeletePermission, HttpError } from "./_lib/auth.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === "GET") {
      return res.status(200).json(await listCards());
    }
    if (req.method === "POST") {
      requireUser(req.headers); // must be signed in to upload
      const card = await createCard(req.body || {});
      return res.status(201).json(card);
    }
    if (req.method === "DELETE") {
      requireDeletePermission(req.headers); // admins or maintainers may delete items
      const id = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
      if (!id) return res.status(400).json({ error: "Missing id" });
      const ok = await deleteCard(id);
      return res.status(ok ? 200 : 404).json({ ok });
    }
    res.setHeader("Allow", "GET, POST, DELETE");
    return res.status(405).json({ error: "Method Not Allowed" });
  } catch (err: any) {
    const status = err instanceof HttpError ? err.status : 500;
    if (status >= 500) console.error("/api/cards error:", err);
    return res.status(status).json({ error: err.message || "Server error" });
  }
}
