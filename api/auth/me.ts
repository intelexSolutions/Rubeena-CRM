import type { VercelRequest, VercelResponse } from "@vercel/node";
import { requireUser, HttpError } from "../_lib/auth.js";

// GET /api/auth/me  — validates the current session token, returns the user.
// Used on app load to confirm a stored session is still valid.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const user = requireUser(req.headers);
    return res.status(200).json({ user });
  } catch (err: any) {
    const status = err instanceof HttpError ? err.status : 500;
    return res.status(status).json({ error: err.message || "Unauthorized" });
  }
}
