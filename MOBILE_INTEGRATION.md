# FIND MABUKU — Mobile App Integration Guide

For the mobile developer. Last verified against production on 2026-12-03.

FIND MABUKU is a free, rights-reviewed library of Malawian school material: textbooks,
revision guides, syllabi and MANEB past papers (JCE / MSCE), browsable by form and
subject. The web app and the mobile app share one backend.

---

## 1. Backend at a glance

| Thing | Value |
| --- | --- |
| Production base URL | `https://find-mabuku.vercel.app` |
| Health check | `GET https://find-mabuku.vercel.app/api/health` → `{"status":"ok"}` |
| API protocol | tRPC v11 over HTTP, JSON + superjson envelope |
| tRPC endpoint | `https://find-mabuku.vercel.app/api/trpc` |
| File/PDF proxy | `https://find-mabuku.vercel.app/manus-storage/<key>` |
| Cover images | `https://find-mabuku.vercel.app/covers/<itemType>-<id>.jpg` |
| Platform config | `GET /api/platform/config.js` (Supabase URL + anon key, `aiEnabled` flag) |
| Hosting | Single Vercel serverless function (`api/index.ts` wraps the Express app) |
| Source repo | `https://github.com/calyxchisiza-cloud/find-mabuku` (type definitions live here) |

The API is the **only** supported integration point. Do not connect the app directly to
the database or storage bucket — those credentials are production secrets and are not
shared with app developers.

Current catalog size: **198 items** (43 past papers + 155 books/guides/syllabi).

---

## 2. Data model (what the app consumes)

Two separate catalogs are merged client-side (the web app does this in
`client/src/components/library/catalog.ts`):

- **`papers`** — past papers, answer keys, mock papers, study notes.
- **`educationalResources`** — textbooks, workbooks, revision guides, teacher guides,
  syllabi, course material.

Both tables only return rows that are `status = "published"`, have a cleared
`rightsStatus` (`permission_cleared` / `user_owned` / `public_domain`) **and** have a
stored file (`storageKey` is not null). Everything else is invisible to the public API.

A unified app model looks like:

```ts
type CatalogItem = {
  key: string;                 // `${itemType}:${id}`
  itemType: "paper" | "resource";
  id: number;
  title: string;
  kindLabel: string;           // e.g. "Textbook", "Past paper"
  category: "books" | "guides" | "papers" | "syllabus" | "other";
  form: string;
  subject: string;
  year: number | null;
  qualification: string | null;
  publisher: string | null;
  curriculum: string | null;
  description: string | null;
  sourceUrl: string | null;    // external link when the file is not hosted
  sourceLabel: string | null;
  storageKey: string | null;   // hosted file key, see §5
  rightsStatus: string;
  createdAt: string;
};
```

Category mapping used by the web app:

| resourceType | category |
| --- | --- |
| `textbook`, `workbook`, `course_material` | `books` |
| `revision_guide`, `teacher_guide` | `guides` |
| `syllabus` | `syllabus` |
| anything else | `other` |
| (all papers) | `papers` |

### Filter vocabulary actually present in production

- **Forms:** `Form 1`, `Form 2`, `Form 3`, `Form 4`, `Forms 1–2`, `Forms 1–4`,
  `Forms 3–4`, `All levels` (values are free-text strings, not an enum)
- **Qualifications:** `JCE`, `MSCE`, `MSCE & JCE`, `Secondary school`, `null`
- **Paper types:** `question_paper`, `answer_key`, `mock_paper`
- **Resource types:** `textbook`, `workbook`, `revision_guide`, `teacher_guide`,
  `dictionary`, `syllabus`, `course_material`, `other`
- **Years:** 2020, 2023, 2025, 2026
- **Subjects (26):** Additional Mathematics, Agriculture, Bible Knowledge, Biology,
  Business Studies, Chemistry, Chichewa, Clothing & Textiles, Computer Studies,
  Creative Arts, Education standards, English, Examination syllabus, French, Geography,
  History, Home Economics, Mathematics, Metalwork, Natural Sciences, Physics,
  Physics & Chemistry, Religious and Moral Education, Social and Life Skills,
  Study skills, Technical Drawing, Woodwork

Treat all of these as display data, not enums — new free-text values can appear.

---

## 3. API reference

All procedures are tRPC procedures on `/api/trpc`. Procedure names are
`<router>.<procedure>`.

### 3.1 Public — no authentication

| Procedure | Method | Input | Returns |
| --- | --- | --- | --- |
| `papers.list` | GET | none | Array of full `papers` rows (43 today) |
| `resources.list` | GET | none | Array of full `educationalResources` rows (155 today, ~120 KB) |
| `papers.submit` | POST | see below | `{ id, message }` — anonymous paper submission |
| `ai.studyPack` | POST | `{ qualification, form, subject, topic?, questionCount? }` | Study pack JSON |
| `ai.predictQuestions` | POST | `{ qualification, form, subject, evidence }` | Predicted topics JSON |
| `ai.scanPaper` | POST | `{ qualification, form, subject, imageDataUrl }` | Scan analysis JSON |
| `system.health` | GET | `{ timestamp }` | `{ ok: true }` |
| `auth.me` | GET | none | Current user row or `null` |

> **AI runs on Google Gemini** (model `gemini-3.8-flash`, free tier), called
> server-side — the app never talks to Google directly. The procedures require
> `GEMINI_API_KEY` to be set on the server; if it is missing they return a tRPC error
> with the message `GEMINI_API_KEY is not configured`. Rate limited to 30 requests per
> 10 minutes per IP, shared with the web app.

`papers.submit` input:

```json
{
  "title": "string (3–255)",
  "qualification": "string (1–120)",
  "form": "string (1–32)",
  "subject": "string (2–120)",
  "year": 2026,
  "paperType": "question_paper | answer_key | marking_scheme | mock_paper | study_notes",
  "sourceUrl": "https://… (optional, or empty string)",
  "note": "string ≤ 5000 (optional)",
  "rightsConfirmed": true,
  "fileName": "optional.pdf",
  "mimeType": "application/pdf | image/jpeg | image/png (optional)",
  "fileBase64": "optional base64 payload, ≤ 30 MB after decoding"
}
```

Rules: `rightsConfirmed` must be `true`; at least one of `fileBase64` / `sourceUrl` is
required; anonymous (no login); rate limited to 5 per hour per IP. Uploaded files are
stored **private** and only become public after admin moderation.

### 3.2 Requires a signed-in user

Send the session token as `Authorization: Bearer <token>` (the server supports this in
addition to the web cookie — good for mobile).

| Procedure | Method | Input | Returns |
| --- | --- | --- | --- |
| `auth.logout` | POST | none | `{ success: true }` (also clears cookie) |
| `library.saved.list` | GET | none | Saved library items with `savedAt` |
| `library.saved.keys` | GET | none | `[{ itemType, itemId }]` |
| `library.saved.toggle` | POST | `{ itemType: "paper" \| "resource", itemId: number }` | `{ saved: boolean }` |
| `submissions.mine` | GET | none | `{ books: [...], papers: [...] }` uploads |
| `submissions.createBook` | POST | same shape as `papers.submit` plus `resourceType`, `publisher`, `description`, `curriculum` | `{ id, message }` |

### 3.3 Admin only (`users.role = "admin"`)

`admin.papers.list | create | upload | setStatus`,
`admin.resources.list | create | upload | setStatus`,
`admin.submissions.list | fileUrl | moderate`,
`admin.resourceSubmissions.list | fileUrl | moderate`,
`system.notifyOwner`.

Admins upload with a public storage key directly; regular users can only submit to the
moderation queue.

### 3.4 Plain HTTP routes (not tRPC)

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Liveness JSON |
| `GET /api/platform/config.js` | Public bootstrap config: `window.__PLATFORM_CONFIG__ = { supabaseUrl, supabaseAnonKey, aiEnabled }` |
| `POST /api/auth/session` | Exchange a Supabase access token for a FIND MABUKU session token (see §7) |
| `GET /manus-storage/*` | Public file proxy → 307 to a short-lived signed URL |

---

## 4. Calling the API

### 4.1 Recommended: `@trpc/client` (React Native works fine)

```ts
// src/api.ts
import { createTRPCReact } from "@trpc/react-query";
import { httpBatchLink } from "@trpc/client";
import superjson from "superjson";
import type { AppRouter } from "../shared/AppRouter"; // type-only import from the web repo

export const BASE_URL = "https://find-mabuku.vercel.app";

export const trpc = createTRPCReact<AppRouter>();

export const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: `${BASE_URL}/api/trpc`,
      transformer: superjson,
      headers() {
        const token = getStoredSessionToken(); // your secure storage
        return token ? { Authorization: `Bearer ${token}` } : {};
      },
    }),
  ],
});
```

`AppRouter` is a plain TypeScript type exported from `server/routers.ts` in the web
repo — importing it gives end-to-end type safety with zero runtime coupling. You can
copy that file's *types* (or install the repo as a dev dependency) without ever
touching server code.

### 4.2 Plain `fetch` (no tRPC client)

The wire format is superjson-wrapped:

- **Query (GET):** `GET /api/trpc/<router>.<proc>?input=<urlencoded JSON>`
  where the JSON is `{"json": <input>}` (omit `?input` when there is no input).
- **Mutation (POST):** body is `{"json": <input>}` with
  `Content-Type: application/json`.
- **Success:** `{"result":{"data":{"json": <output>}}}`
- **Error:** `{"error":{"json":{...},"data":{"code":"BAD_REQUEST","httpStatus":400,"path":"papers.submit"}}}`

Example — list papers:

```ts
const res = await fetch(`${BASE_URL}/api/trpc/papers.list`);
const body = await res.json();
const papers: Paper[] = body.result.data.json;
```

Example — a mutation:

```ts
const res = await fetch(`${BASE_URL}/api/trpc/library.saved.toggle`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
  body: JSON.stringify({ json: { itemType: "resource", itemId: 30102 } }),
});
```

Error codes you will see: `BAD_REQUEST` (400, Zod validation), `UNAUTHORIZED` (401),
`FORBIDDEN` (403), `NOT_FOUND` (404), `TOO_MANY_REQUESTS` (429 → show a "try later"
message).

### 4.3 CORS

The server has **no CORS middleware**. Native iOS/Android HTTP clients don't care. If
you build with Expo web / React Native Web, ask for CORS to be enabled on the API
before you start.

---

## 5. Files, covers and storage

**Open a document:** use `readerUrl(item)` logic identical to the web app:

```ts
function readerUrl(item: CatalogItem) {
  return item.storageKey?.startsWith("public/")
    ? `${BASE_URL}/manus-storage/${item.storageKey}`
    : item.sourceUrl ?? "";   // some items are source-linked, not hosted
}
```

- The proxy answers `307` with a signed Supabase URL valid for 5 minutes. **Cache the
  proxy URL, never the redirect target**; re-request the proxy URL if a download
  takes longer than that.
- Documents are PDFs, JPEGs or PNGs. The largest current file is ~7.6 MB. Stream or
  download to app storage rather than buffering in memory; in-app viewers (iOS
  QuickLook / Android PdfRenderer) work fine with the proxy URL.
- Keys that don't start with `public/` (i.e. the `private/` submission quarantine) are
  **always 404** through the proxy — don't try to fetch them.
- Covers: `GET /covers/resource-<id>.jpg` or `/covers/paper-<id>.jpg`. Not every item
  has a generated cover yet; fall back to an on-brand placeholder.

**Storage backend (for context only):** Supabase S3-compatible object storage, one
private bucket, signed access only, gateway mode `strict_public_only`. Capacity is
~966 MB of a 1 GB free tier — the mobile app must not upload anything outside the
`papers.submit` / `submissions.createBook` flows. Never put S3 credentials in the app.

---

## 6. Database (for context only — no direct access)

- **Engine:** MySQL-compatible (TiDB Cloud), accessed with Drizzle ORM.
- **Schema file:** `drizzle/schema.ts` in the web repo (migrations in `drizzle/*.sql`).
- **Connection:** single `DATABASE_URL` in Vercel env vars. This is a secret; it stays
  server-side.

| Table | Purpose | Key columns |
| --- | --- | --- |
| `users` | Signed-in users | `id`, `openId` (Supabase user id), `name`, `email`, `role` (`user`/`admin`), `loginMethod` (`supabase`), `lastSignedIn` |
| `papers` | Past papers / notes catalog | `title`, `qualification`, `form`, `subject`, `year`, `paperType`, `storageKey`, `rightsStatus`, `status`, `pageCount` |
| `educationalResources` | Books / guides / syllabi catalog | `title`, `resourceType`, `curriculum`, `qualification`, `form`, `subject`, `publisher`, `year`, `storageKey`, `rightsStatus`, `status` |
| `savedItems` | Per-user bookmarks | `userId`, `itemType` (`paper`/`resource`), `itemId`, unique on all three |
| `paperSubmissions` | Anonymous paper upload queue | submission fields + `moderationNote`, `reviewedBy`, `reviewedAt`, `status` (`pending`/`approved`/`rejected`) |
| `resourceSubmissions` | Signed-in book upload queue | same moderation fields, `submitterLabel`, `uploaderUserId` |
| `aiRuns` | AI lab audit log | `kind`, `subject`, `form`, `inputSummary`, `resultJson`, `status` |

If the app needs analytics or a synced cache, ask the owner for a **read-only**
database user or, preferably, extend the API — do not request the production
credentials.

---

## 7. Authentication — Supabase Auth (email/password + Google)

Accounts live in **Supabase Auth**; the FIND MABUKU backend issues its own session
token after verifying the Supabase identity. No Manus/OAuth-portal involvement.

How the web does it:

1. Sign in / sign up with email + password, or **Continue with Google**, through
   `supabase-js` (PKCE). Google is handled entirely inside Supabase Auth — the app
   never receives a Google client secret.
2. The Supabase SDK yields a short-lived **Supabase access token** (JWT).
3. The client calls `POST /api/auth/session` with `{ "accessToken": "<supabase jwt>" }`.
   The server verifies it against Supabase (`GET /auth/v1/user`), upserts the user in
   `users` (`openId` = Supabase user id, `loginMethod = "supabase"`; the account whose
   email matches `OWNER_EMAIL` becomes `admin`), and returns:
   ```json
   { "token": "<find mabuku session jwt>", "user": { "id": 12, "name": "…", "email": "…", "role": "user" } }
   ```
   It also sets the `find_mabuku_session` cookie (web only).
4. Every tRPC call then authenticates with `Authorization: Bearer <session token>`
   (or the cookie). The session token is an HS256 JWT valid for 1 year — store it in
   secure storage and drop it on sign-out.

Rate limit on the exchange: 30 requests / 10 minutes / IP (`AUTH_RATE_LIMIT_MAX`,
`AUTH_RATE_LIMIT_WINDOW_MS`). Errors: `400` missing token, `401` invalid/expired
Supabase session, `429` rate limited, `500` not configured.

For the mobile app, two options:

- **Recommended:** install `@supabase/supabase-js`, call
  `supabase.auth.signInWithPassword({ email, password })` or
  `supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: "findmabuku://auth" } })`,
  then exchange `session.access_token` at `POST /api/auth/session` and keep only the
  returned app token. Read `supabaseUrl` + `supabaseAnonKey` from
  `/api/platform/config.js` — they are public by design (the anon key is safe to ship).
- **No Supabase SDK:** call the Supabase REST API directly
  (`POST <supabaseUrl>/auth/v1/token?grant_type=password` with headers
  `apikey: <anon key>`, body `{ email, password }`), then do the same exchange.

Google sign-in on mobile also needs the app's deep-link redirect (e.g.
`findmabuku://auth`) added to the Supabase Auth → URL Configuration **Redirect URLs**
list — a dashboard change, no code change on the server. Email OTP / password-reset
flows use the same Supabase project.

There is still no delete-account or profile-editing endpoint; name comes from the
provider (or the optional name field at sign-up).

---

## 8. Limits and behaviours

| Limit | Value | Notes |
| --- | --- | --- |
| Submission rate | 5 / hour / IP | `SUBMIT_RATE_LIMIT_MAX`, `SUBMIT_RATE_LIMIT_WINDOW_MS` |
| AI rate | 30 / 10 min / IP | `AI_RATE_LIMIT_MAX`, `AI_RATE_LIMIT_WINDOW_MS` |
| Upload size | 30 MB | PDF / JPEG / PNG only |
| List payloads | ~120 KB (resources), ~40 KB (papers) | No pagination yet |
| Rate-limit storage | In-memory per serverless instance | Treat limits as approximate across instances |

No caching headers are set on API responses; cache catalog data locally (e.g. 15–60
minutes) and make reads offline-tolerant. There is no push notification, no
delete-account endpoint and no profile-editing endpoint yet.

---

## 9. Brand kit for the app shell

Assets live in `client/public/brand/` in the repo:

| File | Use |
| --- | --- |
| `find-mabuku-logo.png` | Full lockup (mark + wordmark) — headers, splash, about |
| `find-mabuku-logo-light.png` | Lockup for dark backgrounds |
| `find-mabuku-mark.png` / `find-mabuku-mark-green.png` | Square mark — app icon source |
| `apple-touch-icon.png`, `favicon-*.png` | 180/16/32/48/192/512 px derivatives |

Design tokens (match the website exactly):

| Token | Hex |
| --- | --- |
| Primary green | `#23483A` |
| Ink (text) | `#1C2A21` |
| Paper (background) | `#FAF7F0` |
| Cream | `#F2ECDF` |
| Mint | `#DBE7D7` |
| Sage | `#C7DAC4` |
| Card | `#FFFDF8` |
| Muted text | `#6B756B` |
| Border | `#E4DDCD` |
| Destructive | `#B53B34` |

Fonts: **Playfair Display** (headings, serif) and **DM Sans** (body) — both on Google
Fonts, free for app bundling. Rounded corners on cards: 14–16 px equivalent.

---

## 10. Ground rules

1. **No secrets in the app.** The app needs only the API base URL, plus
   `supabaseUrl` / `supabaseAnonKey` from `/api/platform/config.js` (public by design).
   Never ship `DATABASE_URL`, `SUPABASE_S3_*` keys, `SESSION_JWT_SECRET`, `GEMINI_API_KEY`
   or the Supabase **service-role** key.
2. **No mock or placeholder content.** The catalog is real, rights-reviewed data. The
   app must not add demo books, fake counts or sample downloads.
3. **Respect the rights model.** If an item has no `storageKey`, open `sourceUrl`;
   never hot-link or scrape files from third-party sites.
4. **Ask before schema changes.** New fields the app needs should be added to the API
   contract first, together with the web app.

Suggested build order: offline catalog browse/search → PDF reader & downloads → auth
(email/password + Google, then saved items, dashboard) → submissions → AI lab.
