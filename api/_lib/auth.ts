import { OAuth2Client } from "google-auth-library";
import jwt from "jsonwebtoken";
import { getConnection, ensureSchema } from "./db.js";
import { HttpError } from "./http.js";

export { HttpError };

export interface SessionUser {
  email: string;
  name?: string;
  picture?: string;
  isAdmin: boolean;
  isMaintainer: boolean;
}

export interface AllowedUser {
  email: string;
  isAdmin: boolean;
  isMaintainer: boolean;
  addedBy?: string;
  createdAt: string;
}

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// --- Verify a Google ID token (the "credential" from Google Sign-In) ---
export async function verifyGoogleToken(credential: string): Promise<{
  email: string;
  name?: string;
  picture?: string;
  emailVerified: boolean;
}> {
  if (!process.env.GOOGLE_CLIENT_ID) {
    throw new HttpError(500, "GOOGLE_CLIENT_ID is not configured on the server.");
  }
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    payload = ticket.getPayload();
  } catch {
    throw new HttpError(401, "Invalid or expired Google sign-in. Please try again.");
  }
  if (!payload?.email) throw new HttpError(401, "Google token had no email.");
  return {
    email: payload.email.toLowerCase(),
    name: payload.name,
    picture: payload.picture,
    emailVerified: !!payload.email_verified,
  };
}

// --- Our own session token (signed JWT) ---
function authSecret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new HttpError(500, "AUTH_SECRET is not configured on the server.");
  return s;
}

export function issueSession(user: SessionUser): string {
  return jwt.sign(
    {
      email: user.email,
      name: user.name,
      picture: user.picture,
      isAdmin: user.isAdmin,
      isMaintainer: user.isMaintainer,
    },
    authSecret(),
    { expiresIn: "7d" }
  );
}

export function verifySession(token: string): SessionUser {
  const d = jwt.verify(token, authSecret()) as any;
  return {
    email: d.email,
    name: d.name,
    picture: d.picture,
    isAdmin: !!d.isAdmin,
    isMaintainer: !!d.isMaintainer,
  };
}

// --- Extract + require a session from request headers ---
type Headers = Record<string, string | string[] | undefined>;

export function getBearer(headers: Headers): string | null {
  const raw = headers["authorization"] || headers["Authorization"];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  const m = /^Bearer\s+(.+)$/i.exec(value);
  return m ? m[1] : null;
}

export function requireUser(headers: Headers): SessionUser {
  const token = getBearer(headers);
  if (!token) throw new HttpError(401, "Not signed in.");
  try {
    return verifySession(token);
  } catch {
    throw new HttpError(401, "Session expired. Please sign in again.");
  }
}

export function requireAdmin(headers: Headers): SessionUser {
  const user = requireUser(headers);
  if (!user.isAdmin) throw new HttpError(403, "Admins only.");
  return user;
}

// Admins and maintainers may delete catalog items.
export function requireDeletePermission(headers: Headers): SessionUser {
  const user = requireUser(headers);
  if (!user.isMaintainer && !user.isAdmin) {
    throw new HttpError(403, "Only an admin or maintainer can delete items.");
  }
  return user;
}

// --- Whitelist lookups / management (MySQL) ---
export async function getAllowedUser(email: string): Promise<AllowedUser | null> {
  const conn = await getConnection();
  try {
    await ensureSchema(conn);
    const [rows] = await conn.query(
      "SELECT email, is_admin, is_maintainer, added_by, created_at FROM allowed_users WHERE email = ? LIMIT 1",
      [email.toLowerCase()]
    );
    const r = (rows as any[])[0];
    return r
      ? {
          email: r.email,
          isAdmin: !!r.is_admin,
          isMaintainer: !!r.is_maintainer,
          addedBy: r.added_by || undefined,
          createdAt: new Date(r.created_at).toISOString(),
        }
      : null;
  } finally {
    await conn.end();
  }
}

export async function listAllowedUsers(): Promise<AllowedUser[]> {
  const conn = await getConnection();
  try {
    await ensureSchema(conn);
    const [rows] = await conn.query(
      "SELECT email, is_admin, is_maintainer, added_by, created_at FROM allowed_users ORDER BY is_admin DESC, is_maintainer DESC, created_at ASC"
    );
    return (rows as any[]).map((r) => ({
      email: r.email,
      isAdmin: !!r.is_admin,
      isMaintainer: !!r.is_maintainer,
      addedBy: r.added_by || undefined,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  } finally {
    await conn.end();
  }
}

export async function addAllowedUser(
  email: string,
  isAdmin: boolean,
  isMaintainer: boolean,
  addedBy: string
): Promise<AllowedUser> {
  const clean = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) {
    throw new HttpError(400, "Please enter a valid email address.");
  }
  const conn = await getConnection();
  try {
    await ensureSchema(conn);

    // Guard: never let a role edit demote the last remaining admin.
    if (!isAdmin) {
      const [existing] = await conn.query(
        "SELECT is_admin FROM allowed_users WHERE email = ? LIMIT 1",
        [clean]
      );
      if ((existing as any[])[0]?.is_admin) {
        const [cnt] = await conn.query(
          "SELECT COUNT(*) AS n FROM allowed_users WHERE is_admin = 1"
        );
        if ((cnt as any[])[0].n <= 1) {
          throw new HttpError(400, "Cannot remove the last admin.");
        }
      }
    }

    await conn.query(
      `INSERT INTO allowed_users (email, is_admin, is_maintainer, added_by)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE is_admin = VALUES(is_admin), is_maintainer = VALUES(is_maintainer)`,
      [clean, isAdmin ? 1 : 0, isMaintainer ? 1 : 0, addedBy]
    );
    return { email: clean, isAdmin, isMaintainer, addedBy, createdAt: new Date().toISOString() };
  } finally {
    await conn.end();
  }
}

// --- Full login flow: verify Google token, check whitelist, issue session ---
export async function loginWithGoogle(
  credential: string
): Promise<{ token: string; user: SessionUser }> {
  if (!credential) throw new HttpError(400, "Missing Google credential.");
  const g = await verifyGoogleToken(credential);
  if (!g.emailVerified) throw new HttpError(403, "Your Google email is not verified.");

  const allowed = await getAllowedUser(g.email);
  if (!allowed) {
    throw new HttpError(
      403,
      "This Google account is not authorized. Ask an administrator to grant access."
    );
  }

  const user: SessionUser = {
    email: g.email,
    name: g.name,
    picture: g.picture,
    isAdmin: allowed.isAdmin,
    isMaintainer: allowed.isMaintainer,
  };
  return { token: issueSession(user), user };
}

export async function removeAllowedUser(email: string, actingAdmin: string): Promise<void> {
  const clean = email.trim().toLowerCase();
  if (clean === actingAdmin.toLowerCase()) {
    throw new HttpError(400, "You cannot remove your own admin access.");
  }
  const conn = await getConnection();
  try {
    await ensureSchema(conn);
    // Never allow removing the last remaining admin.
    const [target] = await conn.query(
      "SELECT is_admin FROM allowed_users WHERE email = ? LIMIT 1",
      [clean]
    );
    const row = (target as any[])[0];
    if (row?.is_admin) {
      const [cnt] = await conn.query(
        "SELECT COUNT(*) AS n FROM allowed_users WHERE is_admin = 1"
      );
      if ((cnt as any[])[0].n <= 1) {
        throw new HttpError(400, "Cannot remove the last admin.");
      }
    }
    await conn.query("DELETE FROM allowed_users WHERE email = ?", [clean]);
  } finally {
    await conn.end();
  }
}
