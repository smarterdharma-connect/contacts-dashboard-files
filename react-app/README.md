# Marketing Hub · Developers database (React + Tailwind, Neon + Google Drive)

Built with **React 19, Vite, TypeScript and Tailwind CSS v4**. Same design and same backend as the earlier Neon version.

| Part | Where it lives |
| --- | --- |
| Contacts, lists, company profiles, team, campaigns, activity | **Neon** (free Postgres) |
| Company documents and backups | **Google Drive** (folder "Marketing Hub") |
| Sign-in | **Google account** (no passwords stored) |
| Server | One **Netlify function** (`netlify/functions/api.mjs`) |

The browser never touches the database or Drive directly. It calls `/api/*`; the function checks the Google sign-in, then reads or writes Neon and Drive.

## Try it first (no accounts needed)
```
npm install
npm run demo      # opens http://127.0.0.1:5173 with sample data; nothing is saved
```
Click the demo Google button to sign in as the owner. Reloading resets the data. Use this to look around before setting up Neon and Google.

## One-time setup

### 1. Neon
Create a free project at neon.tech and copy the connection string (`postgresql://…`). The table is created on first use.

### 2. Google
1. Google Cloud Console → new project → APIs & Services → Library → enable **Google Drive API**.
2. OAuth consent screen: External, then **Publish app** (otherwise the Drive connection expires after 7 days).
3. Credentials → OAuth client ID → Web application:
   - Authorized JavaScript origins: `http://localhost:8888` and your Netlify address later
   - Authorized redirect URI: `http://localhost:53682/callback`
4. Note the Client ID and Client secret.

### 3. Settings
```
cp .env.example .env     # fill in every line; SESSION_SECRET = openssl rand -hex 32
npm install
npm run drive:authorize  # follow the link, then paste the printed GOOGLE_REFRESH_TOKEN into .env
```
`VITE_GOOGLE_CLIENT_ID` is the same Client ID, for the browser. Never paste passwords or secrets anywhere except `.env`.

### 4. Move data from Firebase (optional, read only)
```
FIREBASE_PROJECT=contacts-dashboard-61737 FIREBASE_API_KEY=<apiKey> FIREBASE_EMAIL=<owner email> FIREBASE_PASSWORD=<owner password> npm run migrate:export
set -a; source .env; set +a
npm run migrate:import
```
Temporary passwords are not copied. `firestore-export.json` holds all contacts: keep it private and delete it afterwards.

### 5. Run
```
npm run dev        # netlify dev: Vite + the API on http://localhost:8888
```
Sign in with the owner Google account.

### 6. Put it online
Netlify → add site from this folder (build `npm run build`, publish `dist`; already in `netlify.toml`). Add all `.env` names as environment variables (including the `VITE_` ones). Add the Netlify address to the Google client's JavaScript origins.

## Using it
- **Documents:** company page → ⋯ → upload. Files go to Drive under `Marketing Hub / Company Documents / <company>`.
- **Team:** add a member's Google email; this also shares Company Documents with them (view only).
- **Backup:** "Back up to Drive" (sidebar, Team page; owner only) saves a JSON of everything plus `contacts.csv` to `Marketing Hub / Backups / <date time>`. Restore with `npm run migrate:import path/to/marketing-hub-backup.json`.

## Also included
Contact edit and delete, tick-and-move contacts to a state (plus the no-state banner), and multi-tab workbook import (Contacts, Developers, Leadership) on the Import screen.

## Things to know
- Campaigns, size/area, activity, merges, archives, CRM marks and document links are one shared record; if two people save at the same moment the later save wins.
- Live updates arrive within ~20 seconds (or press Refresh).
- Uploads over 3.5 MB go straight from the browser to Drive.

## Layout
`src/store.ts` state and actions · `src/lib/` api, model, personas, map · `src/views/` screens · `src/components/` sign-in and search · `src/ui.tsx` Tailwind primitives · `netlify/functions/api.mjs` server · `tools/` migrate and Drive authorize · `tests/smoke.py` click-through (`npm run build` first).
