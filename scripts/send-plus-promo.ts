/**
 * Creates the MABUKU20 subscription discount (if missing), queues a promo
 * email to every account with an email, then drains the outbox.
 *
 * Usage: npx tsx scripts/send-plus-promo.ts
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { discountCodes } from "../drizzle/schema.js";
import { getDb } from "../server/db.js";
import { queueAdminEmail, sendPendingEmails } from "../server/settings.js";

const CODE = "MABUKU20";
const SUBJECT = "20% off Mabuku Plus — ad-free reading & unlimited downloads";
const BODY = [
  "Hello,",
  "",
  "Find Mabuku is free to read — and Mabuku Plus makes it even better.",
  "",
  "With Mabuku Plus you get:",
  "• No adverts on the website or in the app",
  "• Unlimited downloads",
  "• Email alerts when new papers and books land for you",
  "",
  `Use code ${CODE} at checkout for 20% off your first month.`,
  "",
  `Subscribe here: https://findmabuku.online/dashboard?tab=money&money=plan&code=${CODE}`,
  "",
  "If the link asks you to sign in first, sign in and the discount box will already be filled.",
  "",
  "Thank you for learning with Find Mabuku.",
].join("\n");

async function ensureDiscount() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [existing] = await db.select({ id: discountCodes.id, active: discountCodes.active }).from(discountCodes).where(eq(discountCodes.code, CODE)).limit(1);
  if (existing) {
    if (!existing.active) {
      await db.update(discountCodes).set({ active: true }).where(eq(discountCodes.id, existing.id));
      console.log(`Re-activated existing code ${CODE}`);
    } else {
      console.log(`Discount ${CODE} already exists`);
    }
    return;
  }
  const expiresAt = new Date(Date.now() + 45 * 86_400_000);
  await db.insert(discountCodes).values({
    code: CODE,
    kind: "percent",
    value: 20,
    appliesTo: "subscription",
    minSpendMwk: 0,
    maxUses: 5_000,
    maxUsesPerUser: 1,
    startsAt: new Date(),
    expiresAt,
    active: true,
    note: "Promo email — 20% off Mabuku Plus",
    createdBy: null,
  });
  console.log(`Created discount ${CODE} (20% off subscription, expires ${expiresAt.toISOString().slice(0, 10)})`);
}

async function main() {
  await ensureDiscount();
  const queued = await queueAdminEmail({
    subject: SUBJECT,
    body: BODY,
    kind: "promo",
    audience: "all",
  });
  console.log(`Queued ${queued.queued} promo emails`);

  let totalSent = 0;
  let totalFailed = 0;
  for (let round = 1; round <= 200; round++) {
    const result = await sendPendingEmails(40);
    totalSent += result.sent;
    totalFailed += result.failed;
    console.log(`Round ${round}: sent ${result.sent}, failed ${result.failed} — ${result.message}`);
    if (!result.configured) break;
    if (result.sent === 0 && result.failed === 0) break;
  }
  console.log(`Done. Sent ${totalSent}, failed ${totalFailed}.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
