// Records migrations as already applied in __drizzle_migrations, for changes
// that were run against the database by hand instead of through
// `pnpm db:migrate`. Without this, db:migrate tries to run them again and
// fails (for example "Duplicate column name").
//
// Only use it for a migration whose changes you have confirmed are already in
// the database. Dry run by default:
//   node scripts/db-baseline.mjs 0016_support_payments 0017_plus_search_catalog
//   node scripts/db-baseline.mjs 0016_support_payments 0017_plus_search_catalog --apply
// Then run `pnpm db:migrate` for anything newer.
//
// `node scripts/db-baseline.mjs --status` lists what the database has recorded
// next to the journal.

import "dotenv/config";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const statusOnly = args.includes("--status");
const tags = args.filter((arg) => !arg.startsWith("--"));

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL missing");
const journal = JSON.parse(readFileSync(path.resolve("drizzle/meta/_journal.json"), "utf8"));
const byTag = new Map(journal.entries.map((entry) => [entry.tag, entry]));

const conn = await mysql.createConnection(process.env.DATABASE_URL);
try {
  const [rows] = await conn.query("SELECT created_at FROM __drizzle_migrations");
  const recorded = new Set(rows.map((row) => Number(row.created_at)));
  const last = Math.max(0, ...recorded);

  if (statusOnly || tags.length === 0) {
    for (const entry of journal.entries) {
      const state = recorded.has(entry.when) ? "recorded" : entry.when > last ? "PENDING (db:migrate will run it)" : "skipped (older than last recorded)";
      console.log(`${entry.tag.padEnd(32)} ${state}`);
    }
    if (tags.length === 0 && !statusOnly) console.log("\nPass migration tags to record them, e.g. 0016_support_payments.");
  } else {
    for (const tag of tags) {
      const entry = byTag.get(tag);
      if (!entry) throw new Error(`${tag} is not in drizzle/meta/_journal.json`);
      if (recorded.has(entry.when)) {
        console.log(`SKIP  ${tag} (already recorded)`);
        continue;
      }
      // drizzle-orm's MySQL migrator hashes the whole file contents.
      const sql = readFileSync(path.resolve(`drizzle/${tag}.sql`), "utf8");
      const hash = createHash("sha256").update(sql).digest("hex");
      if (apply) {
        await conn.query("INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)", [hash, entry.when]);
        console.log(`OK    ${tag} recorded as applied`);
      } else {
        console.log(`DRY   ${tag} would be recorded (when=${entry.when}, hash=${hash.slice(0, 12)}…)`);
      }
    }
    if (!apply) console.log("\nDry run. Re-run with --apply to write.");
  }
} finally {
  await conn.end();
}
