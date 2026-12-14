# useFirst

**Production App:** [https://usefirst.vercel.app/](https://usefirst.vercel.app/)

**useFirst** is an emergency food stock catalogue, expiration date tracker, and rotation notification dashboard. It helps households organize emergency pantry supplies by food group, monitor calorie reserves and minimum stock targets, export rotation schedules, and send alerts before supplies expire.

## Features

- **Inventory & Food-Group Tracking:** Track supplies across 7 nutritional food groups with quantities, target minimums, calorie reserves, storage locations, and expiration dates.
- **Expiration & Adequacy Analytics:** Overview dashboard with urgent rotation queue, stock adequacy bars, and expiration horizon breakdowns.
- **Multi-Channel Alerts:** Browser push notifications, email digests (Resend, SMTP, or downloadable `.eml` preview), webhook relays (ntfy.sh, Slack, Discord), and an automated `/api/cron/digest` endpoint.
- **Exports & Localization:** Export filtered inventory to CSV or active rotation reminders to `.ics` calendar files. Supports English, Portuguese (BR), Spanish, French, and German, with light/dark themes.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide icons
- **Backend / Serverless API:** Node.js, Express (`api/index.ts`, `server.ts`), Nodemailer
- **Database & Auth:** Firebase Authentication (Google Sign-In) and Cloud Firestore (`firebase-admin` on the backend for cron digests)

---

## Requirements

- **Node.js 22+** and **npm**
- **Firebase project** with:
  - **Authentication → Sign-in method:** **Google** provider enabled
  - **Cloud Firestore** database provisioned
  - **Firestore Security Rules** published from [`firestore.rules`](firestore.rules)
- *(Optional)* A **Resend** API key or **SMTP** credentials for live email delivery
- *(Optional)* A Firebase **Service Account JSON** key if running `/api/cron/digest`

---

## Running & Building Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Verify Firebase configuration:**
   Ensure [`firebase-applet-config.json`](firebase-applet-config.json) contains your Firebase Web App credentials and `firestoreDatabaseId` (e.g., `"(default)"`).
   - In **Firebase Console → Firestore Database → Rules**, publish the rules from [`firestore.rules`](firestore.rules).
   - `localhost` is authorized by default for Google Sign-In; if you preview on another hostname, add it under **Firebase Console → Authentication → Settings → Authorized domains**.

3. **Configure environment variables (optional for basic local use):**
   ```bash
   cp .env.example .env
   ```
   Fill in any optional variables described in the [Environment Variables](#environment-variables) section below.

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   The app and API endpoints will be served together on `http://localhost:3000`.

5. **Type-check, build, and run in production mode:**
   ```bash
   npm run lint
   npm run build
   NODE_ENV=production npm start
   ```

---

## Environment Variables

No `VITE_*` client environment variables are required; the frontend reads its Firebase config from `firebase-applet-config.json`. All variables below are server-side only (used by `api/index.ts` and `server.ts`).

The app boots and works without any `.env` variables set—email alerts simply fall back to preparing an in-app `.eml` download / `mailto:` preview.

### Email Delivery *(Optional — choose Resend or SMTP)*

| Variable | Required? | Description |
| --- | --- | --- |
| `RESEND_API_KEY` | Optional | Resend API key. Checked first; if set, emails are sent via Resend. |
| `SMTP_HOST` | With SMTP | SMTP server hostname (used when `RESEND_API_KEY` is unset). |
| `SMTP_USER` | With SMTP | SMTP username. |
| `SMTP_PASS` | With SMTP | SMTP password or app password. |
| `SMTP_PORT` | Optional | SMTP port (defaults to `587`; `465` enables TLS `secure: true`). |
| `SMTP_FROM` | Optional | Sender address. Defaults to `useFirst Alerts <onboarding@resend.dev>` (Resend) or `SMTP_USER` (SMTP). |

### Automated Digest Cron (`/api/cron/digest`) *(Optional)*

Needed only if you trigger scheduled email digests via `GET` or `POST /api/cron/digest`.

| Variable | Required? | Description |
| --- | --- | --- |
| `CRON_SECRET` | For cron | Random secret token checked against `x-cron-secret` or `Authorization: Bearer <CRON_SECRET>`. |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | For cron | Full JSON string of a Firebase service account key with Firestore access (recommended on Vercel). |
| `GOOGLE_APPLICATION_CREDENTIALS` | Local alt. | Path to a local service account JSON file (alternative to `FIREBASE_SERVICE_ACCOUNT_JSON` when running locally). |

### Server & Firebase Overrides *(Optional)*

| Variable | Required? | Description |
| --- | --- | --- |
| `PORT` | Optional | HTTP port for `server.ts` locally (defaults to `3000`). |
| `FIREBASE_PROJECT_ID` | Optional | Fallback Firebase project ID if `firebase-applet-config.json` is not present. |
| `FIREBASE_DATABASE_ID` | Optional | Fallback Firestore database ID if `firebase-applet-config.json` is not present. |

---

## Vercel Deployment Notes

- [`vercel.json`](vercel.json) builds the Vite SPA (`npm run build` → `dist/`) and routes `/api/*` requests to [`api/index.ts`](api/index.ts) with `firebase-applet-config.json` bundled.
- Add your production domain (`usefirst.vercel.app` and any custom domains) under **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works in production.
- To schedule automated digests, configure your preferred cron/HTTP scheduler (such as Vercel Cron or an external scheduler) to send a `GET` or `POST` request to `<your-deployed-url>/api/cron/digest` authenticated with `CRON_SECRET` via `Authorization: Bearer <secret>` or `x-cron-secret: <secret>`.
