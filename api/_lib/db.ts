import mysql from "mysql2/promise";
import type { Connection } from "mysql2/promise";

// Reads DB credentials from environment variables.
// Local dev: from .env (git-ignored). Production: set in Vercel Project Settings.
function dbConfig() {
  const { DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, DB_PORT } = process.env;
  if (!DB_HOST || !DB_USER || !DB_PASSWORD || !DB_NAME) {
    throw new Error(
      "Database env vars missing. Set DB_HOST, DB_USER, DB_PASSWORD, DB_NAME (see .env.example)."
    );
  }
  return {
    host: DB_HOST,
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    port: Number(DB_PORT || 3306),
    // Keep under Vercel Hobby's 10s function limit so a DB failure returns a
    // clean error instead of crashing the function (FUNCTION_INVOCATION_FAILED).
    connectTimeout: 8000,
    // Images arrive as base64 in JSON; we insert them as binary Buffers.
    // Hostinger's max_allowed_packet is 1GB, so no packet tuning needed here.
  };
}

// The Hostinger server has a short wait_timeout (~20s), and serverless
// functions are short-lived, so we open a fresh connection per request
// and close it in a finally block. No long-lived pool.
export async function getConnection(): Promise<Connection> {
  return mysql.createConnection(dbConfig());
}

// Cached per warm serverless instance so the CREATE TABLE only runs once.
let schemaReady = false;

export async function ensureSchema(conn: Connection): Promise<void> {
  if (schemaReady) return;
  await conn.query(`
    CREATE TABLE IF NOT EXISTS cards (
      id            VARCHAR(64)  NOT NULL PRIMARY KEY,
      title         VARCHAR(255) NOT NULL,
      category      VARCHAR(32)  NOT NULL DEFAULT 'Other',
      description   TEXT,
      article_number VARCHAR(32) NULL,
      mime_type     VARCHAR(64)  NOT NULL,
      image_data    LONGBLOB     NOT NULL,
      is_user_uploaded TINYINT(1) NOT NULL DEFAULT 1,
      created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_article (article_number),
      INDEX idx_created (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Migration: add the optional price column to pre-existing tables.
  // CREATE TABLE IF NOT EXISTS won't alter an existing table, so add it
  // explicitly and swallow the "Duplicate column" error when it's present.
  try {
    await conn.query(`ALTER TABLE cards ADD COLUMN price VARCHAR(32) NULL`);
  } catch (err: any) {
    if (err?.code !== "ER_DUP_FIELDNAME") throw err;
  }

  // Whitelist of Google accounts allowed to sign in. Admins can manage it.
  await conn.query(`
    CREATE TABLE IF NOT EXISTS allowed_users (
      email       VARCHAR(255) NOT NULL PRIMARY KEY,
      is_admin    TINYINT(1)   NOT NULL DEFAULT 0,
      added_by    VARCHAR(255) NULL,
      created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Product variants table: stores 1 or more variant images for a card
  await conn.query(`
    CREATE TABLE IF NOT EXISTS card_variants (
      id            VARCHAR(64)  NOT NULL PRIMARY KEY,
      card_id       VARCHAR(64)  NOT NULL,
      variant_index INT          NOT NULL DEFAULT 0,
      mime_type     VARCHAR(64)  NOT NULL,
      image_data    LONGBLOB     NOT NULL,
      created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_card (card_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Migration: the maintainer role (only role permitted to delete catalog items).
  try {
    await conn.query(`ALTER TABLE allowed_users ADD COLUMN is_maintainer TINYINT(1) NOT NULL DEFAULT 0`);
  } catch (err: any) {
    if (err?.code !== "ER_DUP_FIELDNAME") throw err;
  }

  // Seed the bootstrap admin (from ADMIN_EMAIL). Never downgrades an existing row.
  const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  if (adminEmail) {
    await conn.query(
      `INSERT INTO allowed_users (email, is_admin, added_by)
       VALUES (?, 1, 'system')
       ON DUPLICATE KEY UPDATE is_admin = 1`,
      [adminEmail]
    );
  }

  schemaReady = true;
}
