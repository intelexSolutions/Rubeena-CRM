// Quick DB connectivity diagnostic. Run:  node dbcheck.mjs
// Safe to delete afterwards. Reads credentials from your .env.
import dotenv from "dotenv";
import mysql from "mysql2/promise";
dotenv.config();

const cfg = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  connectTimeout: 12000,
};

console.log(`Connecting to ${cfg.host}:${cfg.port} as ${cfg.user} ...`);
try {
  const conn = await mysql.createConnection(cfg);
  const [r] = await conn.query("SELECT VERSION() AS v");
  console.log("✅ SUCCESS — connected. Server:", r[0].v);
  await conn.end();
} catch (e) {
  console.log("❌ FAILED");
  console.log("   code:", e.code);
  console.log("   errno:", e.errno);
  console.log("   message:", e.message);
  console.log("\nInterpretation:");
  if (e.code === "ETIMEDOUT" || e.code === "ESOCKET" || e.code === "ECONNREFUSED") {
    console.log("   → Your network is BLOCKING outbound port 3306 (common on home/office/ISP).");
    console.log("     The DB is fine; your machine just can't reach it. It will still work on Vercel.");
  } else if (/not allowed to connect|ER_HOST/i.test(e.message)) {
    console.log("   → Remote MySQL allowlist does NOT include your IP. Add '%' in hPanel → Remote MySQL.");
  } else if (e.code === "ER_ACCESS_DENIED_ERROR") {
    console.log("   → Wrong DB username/password in .env.");
  } else {
    console.log("   → Unexpected error (see message above).");
  }
}
