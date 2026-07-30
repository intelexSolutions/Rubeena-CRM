import { getConnection, ensureSchema } from "./db.js";
import { HttpError } from "./http.js";

export type Category = "Architecture" | "Nature" | "Landscape" | "Other";

export interface CardMeta {
  id: string;
  title: string;
  category: Category;
  description: string;
  imageUrl: string;
  createdAt: string;
  isUserUploaded: boolean;
  articleNumber?: string;
  price?: string;
}

export interface CreateCardInput {
  title?: string;
  category?: Category;
  description?: string;
  articleNumber?: string;
  price?: string;
  mimeType: string;
  base64Data: string; // compressed image, base64 (no data: prefix)
}

// Normalize a numeric article code to 3 digits (e.g. "11" -> "011").
function normalizeArticle(raw: string): string {
  const t = (raw || "").trim();
  return /^\d+$/.test(t) ? t.padStart(3, "0") : t;
}

// --- List all user-uploaded cards (metadata only, NEVER the blob) ---
export async function listCards(): Promise<CardMeta[]> {
  const conn = await getConnection();
  try {
    await ensureSchema(conn);
    const [rows] = await conn.query(
      `SELECT id, title, category, description, article_number, price, is_user_uploaded, created_at
       FROM cards ORDER BY created_at ASC`
    );
    return (rows as any[]).map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category as Category,
      description: r.description || "",
      imageUrl: `/api/image?id=${encodeURIComponent(r.id)}`,
      createdAt: new Date(r.created_at).toISOString(),
      isUserUploaded: !!r.is_user_uploaded,
      articleNumber: r.article_number || undefined,
      price: r.price || undefined,
    }));
  } finally {
    await conn.end();
  }
}

// --- Insert a new card + its compressed image blob ---
export async function createCard(input: CreateCardInput): Promise<CardMeta> {
  const { description, mimeType, base64Data } = input;
  if (!mimeType || !base64Data) {
    throw new HttpError(400, "Missing image data.");
  }

  const articleNumber = normalizeArticle(input.articleNumber || "");
  if (!articleNumber) {
    throw new HttpError(400, "Article number is required.");
  }

  const price = (input.price || "").trim();

  const category: Category = input.category || "Other";
  // Title is derived from the article number when not provided.
  const title = (input.title && input.title.trim()) || `Article ${articleNumber}`;

  const buffer = Buffer.from(base64Data, "base64");
  const id = `user-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;

  const conn = await getConnection();
  try {
    await ensureSchema(conn);

    // Reject duplicate article numbers.
    const [dupes] = await conn.query(
      "SELECT id FROM cards WHERE article_number = ? LIMIT 1",
      [articleNumber]
    );
    if ((dupes as any[]).length > 0) {
      throw new HttpError(409, `Article number ${articleNumber} already exists.`);
    }

    await conn.query(
      `INSERT INTO cards (id, title, category, description, article_number, price, mime_type, image_data, is_user_uploaded)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [id, title, category, description || "", articleNumber, price || null, mimeType, buffer]
    );
    return {
      id,
      title,
      category,
      description: description || "",
      imageUrl: `/api/image?id=${encodeURIComponent(id)}`,
      createdAt: new Date().toISOString(),
      isUserUploaded: true,
      articleNumber,
      price: price || undefined,
    };
  } finally {
    await conn.end();
  }
}

// --- Delete a card (and its blob) by id ---
export async function deleteCard(id: string): Promise<boolean> {
  const conn = await getConnection();
  try {
    await ensureSchema(conn);
    const [result] = await conn.query("DELETE FROM cards WHERE id = ?", [id]);
    return (result as any).affectedRows > 0;
  } finally {
    await conn.end();
  }
}

// --- Fetch a single image blob by id ---
export async function getImage(
  id: string
): Promise<{ mimeType: string; buffer: Buffer } | null> {
  const conn = await getConnection();
  try {
    await ensureSchema(conn);
    const [rows] = await conn.query(
      `SELECT mime_type, image_data FROM cards WHERE id = ? LIMIT 1`,
      [id]
    );
    const row = (rows as any[])[0];
    if (!row) return null;
    return { mimeType: row.mime_type, buffer: row.image_data as Buffer };
  } finally {
    await conn.end();
  }
}
