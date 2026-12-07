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

const sql = await readFile(path.resolve("drizzle/0011_paper_staging.sql"), "utf8");
for (const statement of sql.split(";").map((part) => part.trim()).filter(Boolean)) {
  await connection.query(statement);
  console.log(`[ok] ${/TABLE IF NOT EXISTS `(\w+)`/.exec(statement)?.[1] ?? "statement"}`);
}

const [rows] = await connection.query<mysql.RowDataPacket[]>(
  "SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'paperStaging'",
);
console.log(`paperStaging columns present: ${rows[0]?.n ?? 0}`);
await connection.end();
