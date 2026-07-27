import type { VercelRequest, VercelResponse } from "@vercel/node";

// Temporary diagnostic. Loads each module in isolation and reports which one
// throws at import time (the cause of FUNCTION_INVOCATION_FAILED). Delete later.
const VERSION = "diag-5";

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  const results: Record<string, string> = {};
  const t = async (name: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      results[name] = "ok";
    } catch (e: any) {
      results[name] = (e?.code ? `${e.code}: ` : "") + (e?.message || String(e));
    }
  };

  await t("pkg:mysql2/promise", () => import("mysql2/promise"));
  await t("pkg:jsonwebtoken", () => import("jsonwebtoken"));
  await t("pkg:google-auth-library", () => import("google-auth-library"));
  await t("pkg:@google/genai", () => import("@google/genai"));
  await t("lib:db", () => import("./_lib/db.js"));
  await t("lib:auth", () => import("./_lib/auth.js"));
  await t("lib:handlers", () => import("./_lib/handlers.js"));

  res.status(200).json({ version: VERSION, results });
}
