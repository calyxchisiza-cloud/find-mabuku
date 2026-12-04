import "dotenv/config";
import mysql from "mysql2/promise";

const uri = process.env.DATABASE_URL;
if (!uri) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const url = new URL(uri);
const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
if (!/^[A-Za-z0-9_]+$/.test(database)) {
  console.error(`Refusing to create database with unsafe name: ${database}`);
  process.exit(1);
}

const connection = await mysql.createConnection({
  host: url.hostname,
  port: Number(url.port || 3306),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  connectTimeout: 15000,
});

const [version] = await connection.query<mysql.RowDataPacket[]>("SELECT VERSION() AS version");
console.log(`Connected: ${version[0]?.version}`);

await connection.query(`CREATE DATABASE IF NOT EXISTS \`${database}\``);
console.log(`Database "${database}" ready.`);

const [tables] = await connection.query<mysql.RowDataPacket[]>(
  "SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema = ?",
  [database],
);
console.log(`Tables in "${database}": ${tables[0]?.total}`);

await connection.end();
