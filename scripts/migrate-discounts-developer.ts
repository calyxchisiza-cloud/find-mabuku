import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import mysql from "mysql2/promise";

const uri = process.env.DATABASE_URL;
if (!uri) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const url = new URL(uri);
const connection = await mysql.createConnection({
  host: url.hostname,
  port: Number(url.port || 3306),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: decodeURIComponent(url.pathname.replace(/^\//, "")),
  ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  connectTimeout: 15000,
});

const sql = await readFile(path.resolve("drizzle/0010_discounts_developer.sql"), "utf8");
for (const statement of sql.split(";").map((part) => part.trim()).filter(Boolean)) {
  await connection.query(statement);
  console.log(`[ok] ${/TABLE IF NOT EXISTS `(\w+)`/.exec(statement)?.[1] ?? "statement"}`);
}

async function columnsOf(table: string) {
  const [rows] = await connection.query<mysql.RowDataPacket[]>(
    "SELECT column_name AS name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ?",
    [table],
  );
  return new Set(rows.map((row) => String(row.name)));
}

const paymentColumns = await columnsOf("payments");
for (const [column, definition] of [
  ["plan", "enum('plus','developer') DEFAULT NULL"],
  ["discountCodeId", "int DEFAULT NULL"],
  ["discountMwk", "int NOT NULL DEFAULT 0"],
] as const) {
  if (paymentColumns.has(column)) {
    console.log(`[skip] payments.${column} already exists`);
    continue;
  }
  await connection.query(`ALTER TABLE payments ADD COLUMN \`${column}\` ${definition}`);
  console.log(`[ok] payments.${column}`);
}

const subscriptionColumns = await columnsOf("subscriptions");
if (subscriptionColumns.has("plan")) {
  console.log("[skip] subscriptions.plan already exists");
} else {
  await connection.query("ALTER TABLE subscriptions ADD COLUMN `plan` enum('plus','developer') NOT NULL DEFAULT 'plus'");
  console.log("[ok] subscriptions.plan");
}

await connection.end();
