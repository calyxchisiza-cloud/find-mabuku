import { gzipSync } from "node:zlib";
import { aiRuns, educationalResources, paperSubmissions, papers, resourceSubmissions, savedItems, users } from "../../drizzle/schema.js";
import { getDb } from "../db.js";
import { storageDelete, storageList, storagePutPrivate } from "../storage.js";

const BACKUP_PREFIX = "private/backups/";
const RETENTION = 10;

async function pruneOldBackups() {
  const objects = await storageList(BACKUP_PREFIX);
  const sorted = objects.sort((a, b) => a.key.localeCompare(b.key));
  const stale = sorted.slice(0, Math.max(0, sorted.length - RETENTION));
  for (const object of stale) await storageDelete(object.key);
  return stale.map((object) => object.key);
}

export async function createDatabaseBackup() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [userRows, paperRows, resourceRows, savedRows, paperSubRows, resourceSubRows, aiRunRows] = await Promise.all([
    db.select().from(users),
    db.select().from(papers),
    db.select().from(educationalResources),
    db.select().from(savedItems),
    db.select().from(paperSubmissions),
    db.select().from(resourceSubmissions),
    db.select().from(aiRuns),
  ]);

  const createdAt = new Date();
  const counts = {
    users: userRows.length,
    papers: paperRows.length,
    educationalResources: resourceRows.length,
    savedItems: savedRows.length,
    paperSubmissions: paperSubRows.length,
    resourceSubmissions: resourceSubRows.length,
    aiRuns: aiRunRows.length,
  };
  const payload = {
    format: "find-mabuku-backup",
    version: 1,
    createdAt: createdAt.toISOString(),
    counts,
    tables: {
      users: userRows,
      papers: paperRows,
      educationalResources: resourceRows,
      savedItems: savedRows,
      paperSubmissions: paperSubRows,
      resourceSubmissions: resourceSubRows,
      aiRuns: aiRunRows,
    },
  };

  const archive = gzipSync(Buffer.from(JSON.stringify(payload)), { level: 9 });
  const stamp = createdAt.toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const { key } = await storagePutPrivate(`${BACKUP_PREFIX}find-mabuku-${stamp}.json.gz`, archive, "application/gzip");
  const removed = await pruneOldBackups();
  return { key, bytes: archive.length, counts, removed };
}
