import { GoogleGenAI, Type } from "@google/genai";
import { getConnection, ensureSchema } from "./db.js";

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
}

export interface CreateCardInput {
  title: string;
  category: Category;
  description: string;
  articleNumber?: string;
  mimeType: string;
  base64Data: string; // compressed image, base64 (no data: prefix)
}

// --- List all user-uploaded cards (metadata only, NEVER the blob) ---
export async function listCards(): Promise<CardMeta[]> {
  const conn = await getConnection();
  try {
    await ensureSchema(conn);
    const [rows] = await conn.query(
      `SELECT id, title, category, description, article_number, is_user_uploaded, created_at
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
    }));
  } finally {
    await conn.end();
  }
}

// --- Insert a new card + its compressed image blob ---
export async function createCard(input: CreateCardInput): Promise<CardMeta> {
  const { title, category, description, articleNumber, mimeType, base64Data } = input;
  if (!title || !mimeType || !base64Data) {
    throw new Error("Missing required fields: title, mimeType, base64Data.");
  }
  const buffer = Buffer.from(base64Data, "base64");
  const id = `user-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;

  const conn = await getConnection();
  try {
    await ensureSchema(conn);
    await conn.query(
      `INSERT INTO cards (id, title, category, description, article_number, mime_type, image_data, is_user_uploaded)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [id, title, category, description || "", articleNumber || null, mimeType, buffer]
    );
    return {
      id,
      title,
      category,
      description: description || "",
      imageUrl: `/api/image?id=${encodeURIComponent(id)}`,
      createdAt: new Date().toISOString(),
      isUserUploaded: true,
      articleNumber: articleNumber || undefined,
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

// --- Gemini image analysis (lazy client; graceful fallback) ---
let aiClient: GoogleGenAI | null | undefined;

function getAI(): GoogleGenAI | null {
  if (aiClient !== undefined) return aiClient;
  const apiKey = process.env.GEMINI_API_KEY;
  aiClient = apiKey
    ? new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      })
    : null;
  return aiClient;
}

const FALLBACK = {
  title: "Custom Footwear Asset",
  category: "Other" as Category,
  description:
    "A beautifully captured footwear asset, uploaded and saved to your catalog. Add a short description to help the team identify it.",
};

export async function analyzeImage(
  mimeType: string,
  base64Data: string
): Promise<{ title: string; category: Category; description: string }> {
  const ai = getAI();
  if (!ai) return FALLBACK;

  const prompt = `Analyze this design image carefully. You must categorize it as one of: 'Architecture', 'Nature', 'Landscape', or 'Other'.
Produce a visually inspiring design title (2-4 words) and a deep, poetic, professional description (approx 2-3 sentences) detailing its mood, lighting, textures, and why it is a compelling creative asset.
Return ONLY a valid JSON object matching this schema:
{
  "title": "A short, elegant 2-4 word title",
  "category": "Architecture" | "Nature" | "Landscape" | "Other",
  "description": "The professional design-focused description"
}`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: [{ inlineData: { mimeType, data: base64Data } }, prompt],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            category: { type: Type.STRING },
            description: { type: Type.STRING },
          },
          required: ["title", "category", "description"],
        },
      },
    });
    return JSON.parse((response.text || "").trim());
  } catch (err) {
    console.error("Gemini analyze failed, using fallback:", err);
    return FALLBACK;
  }
}
