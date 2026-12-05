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

const sql = await readFile(path.resolve("drizzle/0009_settings_news_ads.sql"), "utf8");
for (const statement of sql.split(";").map((part) => part.trim()).filter(Boolean)) {
  await connection.query(statement);
  console.log(`[ok] ${/TABLE IF NOT EXISTS `(\w+)`/.exec(statement)?.[1] ?? "statement"}`);
}

const [columns] = await connection.query<mysql.RowDataPacket[]>(
  "SELECT column_name AS name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'users'",
);
const existing = new Set(columns.map((row) => String(row.name)));
for (const [column, definition] of [
  ["adsDisabled", "boolean NOT NULL DEFAULT false"],
  ["disabled", "boolean NOT NULL DEFAULT false"],
] as const) {
  if (existing.has(column)) {
    console.log(`[skip] users.${column} already exists`);
    continue;
  }
  await connection.query(`ALTER TABLE users ADD COLUMN \`${column}\` ${definition}`);
  console.log(`[ok] users.${column}`);
}

await connection.end();
