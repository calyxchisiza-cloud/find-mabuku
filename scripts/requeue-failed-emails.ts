/**
 * Re-queues failed outbox rows as pending so "Send queued" / sendPendingEmails
 * can try them again after MAIL_FROM is switched to a verified domain.
 *
 * Usage: npx tsx scripts/requeue-failed-emails.ts
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { emailOutbox } from "../drizzle/schema.js";
import { getDb } from "../server/db.js";
import { sendPendingEmails } from "../server/settings.js";

async function main() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const failed = await db.select().from(emailOutbox).where(eq(emailOutbox.status, "failed"));
  if (failed.length === 0) {
    console.log("No failed emails to requeue.");
    return;
  }

  for (const row of failed) {
    await db.update(emailOutbox).set({ status: "pending", error: null, sentAt: null }).where(eq(emailOutbox.id, row.id));
  }
  console.log(`Requeued ${failed.length} failed email(s) as pending.`);

  let totalSent = 0;
  let totalFailed = 0;
  for (let round = 1; round <= 50; round++) {
    const result = await sendPendingEmails(40);
    totalSent += result.sent;
    totalFailed += result.failed;
    console.log(`Round ${round}: sent ${result.sent}, failed ${result.failed}`);
    if (!result.configured || (result.sent === 0 && result.failed === 0)) break;
  }
  console.log(`Done. Sent ${totalSent}, failed ${totalFailed}.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
