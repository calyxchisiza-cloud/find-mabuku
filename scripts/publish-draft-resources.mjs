// Publishes all draft educational resources that already have a hosted file
// and a cleared rights status (permission_cleared / user_owned / public_domain).
// Resources that are draft+link_only (no file) are left untouched — they cannot
// appear in the public catalog without a hosted copy.
//
// Usage: node scripts/publish-draft-resources.mjs [--dry-run]

import "dotenv/config";
import mysql from "mysql2/promise";

const DRY = process.argv.includes("--dry-run");

const conn = await mysql.createConnection(process.env.DATABASE_URL);

// See what we have
const [before] = await conn.query(
  "SELECT status, rightsStatus, COUNT(*) as n, SUM(storageKey IS NOT NULL) as has_file FROM educationalResources GROUP BY status, rightsStatus ORDER BY status, rightsStatus"
);
console.log("Before:");
for (const row of before) console.log(`  ${row.status} / ${row.rightsStatus}: ${row.n} records (${row.has_file} with files)`);

const PUBLISHABLE_RIGHTS = ["permission_cleared", "user_owned", "public_domain"];
const placeholders = PUBLISHABLE_RIGHTS.map(() => "?").join(", ");

const [draftRows] = await conn.query(
  `SELECT id, title, rightsStatus, storageKey FROM educationalResources WHERE status = 'draft' AND rightsStatus IN (${placeholders}) AND storageKey IS NOT NULL`,
  PUBLISHABLE_RIGHTS
);

console.log(`\nDraft resources eligible to publish: ${draftRows.length}`);
for (const row of draftRows.slice(0, 10)) {
  console.log(`  [${row.id}] ${row.rightsStatus} — ${String(row.title).slice(0, 70)}`);
}
if (draftRows.length > 10) console.log(`  ...and ${draftRows.length - 10} more`);

if (DRY) {
  console.log("\nDry run — nothing changed.");
  await conn.end();
  process.exit(0);
}

if (draftRows.length === 0) {
  console.log("Nothing to publish.");
  await conn.end();
  process.exit(0);
}

const ids = draftRows.map((r) => r.id);
const idPlaceholders = ids.map(() => "?").join(", ");
const [result] = await conn.query(
  `UPDATE educationalResources SET status = 'published' WHERE id IN (${idPlaceholders})`,
  ids
);
console.log(`\n✅ Published ${result.affectedRows} educational resources.`);

const [after] = await conn.query(
  "SELECT status, rightsStatus, COUNT(*) as n FROM educationalResources GROUP BY status, rightsStatus ORDER BY status"
);
console.log("\nAfter:");
for (const row of after) console.log(`  ${row.status} / ${row.rightsStatus}: ${row.n}`);

await conn.end();
