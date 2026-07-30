import type { VercelRequest, VercelResponse } from "@vercel/node";
import { requireAdmin, listAllowedUsers, addAllowedUser, removeAllowedUser, HttpError } from "../_lib/auth.js";

// Admin-only management of the sign-in whitelist.
//   GET    /api/admin/users            -> list allowed users
//   POST   /api/admin/users            -> { email, isAdmin? } add/update
//   DELETE /api/admin/users?email=...  -> remove
export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const admin = requireAdmin(req.headers);

    if (req.method === "GET") {
      return res.status(200).json(await listAllowedUsers());
    }
    if (req.method === "POST") {
      const { email, isAdmin, isMaintainer } = req.body || {};
      const user = await addAllowedUser(email, !!isAdmin, !!isMaintainer, admin.email);
      return res.status(201).json(user);
    }
    if (req.method === "DELETE") {
      const email = Array.isArray(req.query.email) ? req.query.email[0] : req.query.email;
      if (!email) return res.status(400).json({ error: "Missing email" });
      await removeAllowedUser(email, admin.email);
      return res.status(200).json({ ok: true });
    }
    res.setHeader("Allow", "GET, POST, DELETE");
    return res.status(405).json({ error: "Method Not Allowed" });
  } catch (err: any) {
    const status = err instanceof HttpError ? err.status : 500;
    if (status >= 500) console.error("/api/admin/users error:", err);
    return res.status(status).json({ error: err.message || "Server error" });
  }
}
