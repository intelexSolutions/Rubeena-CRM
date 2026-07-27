import type { VercelRequest, VercelResponse } from "@vercel/node";
import { loginWithGoogle, HttpError } from "../_lib/auth.js";

// POST /api/auth/google  { credential: "<google id token>" }
// Returns { token, user } on success, or 403 if the account isn't whitelisted.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).json({ error: "Method Not Allowed" });
    }
    const { credential } = req.body || {};
    const result = await loginWithGoogle(credential);
    return res.status(200).json(result);
  } catch (err: any) {
    const status = err instanceof HttpError ? err.status : 500;
    if (status >= 500) console.error("/api/auth/google error:", err);
    return res.status(status).json({ error: err.message || "Login failed." });
  }
}
