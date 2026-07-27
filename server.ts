import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { listCards, createCard, getImage, analyzeImage, deleteCard } from "./api/_lib/handlers";
import {
  loginWithGoogle,
  requireUser,
  requireAdmin,
  listAllowedUsers,
  addAllowedUser,
  removeAllowedUser,
  HttpError,
} from "./api/_lib/auth";

// Load environment variables
dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Allow Google Sign-In popups to postMessage back to us.
  app.use((_req, res, next) => {
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    next();
  });

  // Enable JSON request body parsing with size limits for high-res images
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // API Route: Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", mode: process.env.NODE_ENV || "development" });
  });

  // API Route: List cards (metadata only, no blobs)
  app.get("/api/cards", async (_req, res) => {
    try {
      res.json(await listCards());
    } catch (err: any) {
      console.error("/api/cards GET error:", err);
      res.status(500).json({ error: err.message || "Server error" });
    }
  });

  // Helper: map thrown errors (incl. HttpError) to a response.
  const fail = (res: any, err: any, label: string) => {
    const status = err instanceof HttpError ? err.status : 500;
    if (status >= 500) console.error(`${label} error:`, err);
    res.status(status).json({ error: err.message || "Server error" });
  };

  // API Route: Create a card + store its compressed image blob (auth required)
  app.post("/api/cards", async (req, res) => {
    try {
      requireUser(req.headers as any);
      res.status(201).json(await createCard(req.body || {}));
    } catch (err: any) {
      fail(res, err, "/api/cards POST");
    }
  });

  // API Route: Delete a card (auth required)
  app.delete("/api/cards", async (req, res) => {
    try {
      requireUser(req.headers as any);
      const id = String(req.query.id || "");
      if (!id) return res.status(400).json({ error: "Missing id" });
      const ok = await deleteCard(id);
      res.status(ok ? 200 : 404).json({ ok });
    } catch (err: any) {
      fail(res, err, "/api/cards DELETE");
    }
  });

  // --- Auth routes ---
  app.post("/api/auth/google", async (req, res) => {
    try {
      res.json(await loginWithGoogle((req.body || {}).credential));
    } catch (err: any) {
      fail(res, err, "/api/auth/google");
    }
  });

  app.get("/api/auth/me", async (req, res) => {
    try {
      res.json({ user: requireUser(req.headers as any) });
    } catch (err: any) {
      fail(res, err, "/api/auth/me");
    }
  });

  // --- Admin routes (whitelist management) ---
  app.get("/api/admin/users", async (req, res) => {
    try {
      requireAdmin(req.headers as any);
      res.json(await listAllowedUsers());
    } catch (err: any) {
      fail(res, err, "/api/admin/users GET");
    }
  });

  app.post("/api/admin/users", async (req, res) => {
    try {
      const admin = requireAdmin(req.headers as any);
      const { email, isAdmin } = req.body || {};
      res.status(201).json(await addAllowedUser(email, !!isAdmin, admin.email));
    } catch (err: any) {
      fail(res, err, "/api/admin/users POST");
    }
  });

  app.delete("/api/admin/users", async (req, res) => {
    try {
      const admin = requireAdmin(req.headers as any);
      const email = String(req.query.email || "");
      if (!email) return res.status(400).json({ error: "Missing email" });
      await removeAllowedUser(email, admin.email);
      res.json({ ok: true });
    } catch (err: any) {
      fail(res, err, "/api/admin/users DELETE");
    }
  });

  // API Route: Stream a single image blob by id
  app.get("/api/image", async (req, res) => {
    try {
      const id = String(req.query.id || "");
      if (!id) return res.status(400).json({ error: "Missing id" });
      const img = await getImage(id);
      if (!img) return res.status(404).json({ error: "Image not found" });
      res.setHeader("Content-Type", img.mimeType);
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.status(200).send(img.buffer);
    } catch (err: any) {
      console.error("/api/image error:", err);
      res.status(500).json({ error: err.message || "Server error" });
    }
  });

  // API Route: Server-side Gemini Image Analyzer
  app.post("/api/analyze-image", async (req, res) => {
    try {
      const { mimeType, base64Data } = req.body || {};
      if (!mimeType || !base64Data) {
        return res.status(400).json({ error: "Missing required mimeType or base64Data in request body." });
      }
      res.json(await analyzeImage(mimeType, base64Data));
    } catch (err: any) {
      console.error("Gemini API Error in /api/analyze-image:", err);
      res.status(500).json({ error: err.message || "Failed to analyze image using Gemini." });
    }
  });

  // Setup static serving / Vite Dev middleware
  if (process.env.NODE_ENV !== "production") {
    console.log("Starting server in DEVELOPMENT mode with Vite dev middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in PRODUCTION mode...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Rubeena server running — open http://localhost:${PORT} in your browser`);
  });
}

startServer();
