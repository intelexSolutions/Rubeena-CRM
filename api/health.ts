import type { VercelRequest, VercelResponse } from "@vercel/node";
import mysql from "mysql2/promise";

// Temporary diagnostic endpoint. Reports which env vars are present (booleans
// only — never their values) and the exact result of a DB connection attempt.
// Safe to delete once the deployment is confirmed working.
export default async function handler(_req: VercelRequest, res: VercelResponse) {
  const env = {
    DB_HOST: !!process.env.DB_HOST,
    DB_PORT: !!process.env.DB_PORT,
    DB_USER: !!process.env.DB_USER,
    DB_PASSWORD: !!process.env.DB_PASSWORD,
    DB_NAME: !!process.env.DB_NAME,
    GOOGLE_CLIENT_ID: !!process.env.GOOGLE_CLIENT_ID,
    AUTH_SECRET: !!process.env.AUTH_SECRET,
    ADMIN_EMAIL: !!process.env.ADMIN_EMAIL,
  };

  let db: Record<string, unknown> = { ok: false };
  const started = Date.now();
  try {
    const conn = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      connectTimeout: 6000,
    });
    await conn.query("SELECT 1");
    await conn.end();
    db = { ok: true, ms: Date.now() - started };
  } catch (e: any) {
    db = { ok: false, ms: Date.now() - started, code: e.code, errno: e.errno, message: e.message };
  }

  res.status(200).json({ env, db, region: process.env.VERCEL_REGION || null });
}
