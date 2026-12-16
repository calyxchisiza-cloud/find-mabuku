# Find Mabuku

Malawi's education library at [findmabuku.online](https://findmabuku.online): MSCE / JCE past papers, textbooks and study resources, plus Mabuku Plus subscriptions, a learner book marketplace with a mobile-money wallet (PayChangu), AI study tools, a developer API and an admin console. An Expo app in `mobile app/` uses the same backend.

## Stack

- **Web:** React 19 + Vite + Tailwind (`client/`), served as a static build.
- **API:** Express + tRPC (`server/`), deployed to Vercel as one function (`api/index.ts`). `vercel.json` rewrites everything to it and runs the nightly backup cron.
- **Database:** MySQL through Drizzle ORM. Schema in `drizzle/schema.ts`, migrations in `drizzle/*.sql`.
- **Auth:** Supabase Auth, exchanged for an app session cookie (`server/_core/auth.ts`).
- **Files:** S3-compatible storage. Supabase Storage first, with Backblaze B2 / Cloudflare R2 overflow (`server/storage.ts`).
- **Payments:** PayChangu mobile money (Airtel Money, TNM Mpamba). See [Payments](#payments).

## Running it

```sh
pnpm install
cp .env.example .env   # fill in DATABASE_URL, Supabase, storage and PayChangu keys
pnpm dev               # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `pnpm dev` | API + Vite dev server with reload (honours `PORT`). |
| `pnpm build` / `pnpm start` | Production build into `dist/` and serve it. |
| `pnpm check` | TypeScript type check. |
| `pnpm test` | Vitest suite (`server/**/*.test.ts`). Tests never touch the real database or PayChangu. |
| `pnpm db:migrate` | Apply pending migrations in `drizzle/`. |
| `pnpm db:push` | Generate a migration from `schema.ts` changes, then apply it. |
| `node scripts/db-baseline.mjs --status` | Show which migrations the database has recorded. |

`OWNER_EMAIL` / `OWNER_OPEN_ID` decides the first admin.

## Code map

```
server/
  routers.ts          composes the tRPC app router (AppRouter type for the client)
  routes/             procedures by area: account, library, ai, money, developer, admin
  marketplace.ts      wallet, payments, subscriptions, withdrawals, listings
  paychangu.ts        PayChangu client and webhook signature check
  db.ts               catalogue and user queries
  _core/              Express app, auth, rate limiting, storage proxy, SEO, cron
client/src/
  pages/              routes (Home, Reader, Dashboard, Admin, …)
  components/         library, account, admin and site UI; ui/ is shadcn
drizzle/              schema + SQL migrations (journal in drizzle/meta/_journal.json)
scripts/              imports, seeding, one-time maintenance and email campaigns
mobile app/           Expo app (see below)
```

## Database migrations

Change `drizzle/schema.ts` and run `pnpm db:push`, or write a numbered SQL file and add it to `drizzle/meta/_journal.json`. **Don't change the production database by hand.** If you ever have to, record the migration afterwards so `db:migrate` doesn't try to run it again:

```sh
node scripts/db-baseline.mjs 0016_support_payments           # dry run
node scripts/db-baseline.mjs 0016_support_payments --apply
```

Separate SQL statements in a migration with `--> statement-breakpoint`.

## Payments

Every charge gets a `chargeId` row in `payments` before PayChangu is called. A payment is settled (wallet credit or subscription extension) only in `settlePayment`. It locks the row and is idempotent, so webhooks, polling and the admin reconcile can all call it safely. The webhook (`/api/payments/webhook`) checks the HMAC signature and then asks PayChangu's verify endpoint for the real status rather than trusting the body. Withdrawals debit the wallet when requested. An admin approval or rejection claims the withdrawal atomically, so it can only be paid or refunded once. These flows are covered by `server/settlement.test.ts`.

## Rate limiting

`server/_core/rateLimit.ts`. Counters live in the MySQL table `rateLimitHits`, so every Vercel instance shares them. If the database is unavailable, it falls back to per-instance memory. AI tools are limited per IP (`AI_RATE_LIMIT_MAX` per `AI_RATE_LIMIT_WINDOW_MS`), per account per day (`AI_USER_DAILY_MAX`, default 60) and site-wide per day (`AI_GLOBAL_DAILY_MAX`, default 3000). Admins are exempt. Set a limit to `0` to turn it off.

## Mobile app

`mobile app/` is an Expo (React Native) app. It talks to the production web API through `lib/mabuku-api.ts`. Its `server/_core` folder is only the dev proxy that Expo web uses to reach that API. Its `server/routers.ts`, `server/db.ts`, `drizzle/` and `shared/` are leftovers from the Expo starter template and do **not** mirror the web backend. Change the API in the root `server/`, not there. Android APKs are built by `.github/workflows/android-apk.yml`.

## Local-only files

`.local/` (git-ignored) holds database row backups, one-off maintenance scripts, logs and page snapshots. Backups can contain user data, so keep them out of git. Anything named `scripts/_*` is ignored too, for throwaway scripts.
