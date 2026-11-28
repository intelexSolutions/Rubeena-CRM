# Rubeena — Footwear Catalog CRM
# Intelex Solutions
A mobile-first PWA for cataloging footwear articles: upload images (compressed in-browser, WhatsApp-style) with variant support, auto-caption with Gemini AI, search by article number, browse a full gallery with smart batch sharing, and manage access via Google Sign-In with an admin-controlled email whitelist.

- **Frontend:** React 19 + Vite + Tailwind, installable PWA
- **Backend:** Node serverless functions (`api/`) — runs on Vercel
- **Database:** MySQL/MariaDB on Hostinger (images stored as compressed BLOBs)
- **Auth:** Google Sign-In → server-verified → session JWT; email whitelist with an admin panel

## Run locally

**Prerequisites:** Node.js 18+

1. Install dependencies:
   ```
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your values (DB, Google OAuth, auth secret, admin email).
3. Start the dev server:
   ```
   npm run dev
   ```
   App runs at http://localhost:3000

## Environment variables

See [.env.example](.env.example). Required: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`,
`DB_NAME`, `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID`, `AUTH_SECRET`, `ADMIN_EMAIL`.
Optional: `GEMINI_API_KEY`.

## Deploy (Vercel)

1. Import the repo in Vercel (framework preset: Other — `vercel.json` handles build + routing).
2. Add all environment variables in **Project → Settings → Environment Variables**
   (`VITE_GOOGLE_CLIENT_ID` is needed at build time).
3. In Hostinger hPanel → **Remote MySQL**, allow host `%` so Vercel's functions can connect.
4. In Google Cloud Console → OAuth client → add your `*.vercel.app` URL to
   **Authorized JavaScript origins**.

The first admin (`ADMIN_EMAIL`) is seeded automatically and can grant access to other
Google accounts from the in-app Admin Panel.

version 1.2
Checked by Suhem
