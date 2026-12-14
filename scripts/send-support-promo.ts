/**
 * Queues (and attempts to send) a support/donation email to every account.
 * Usage: npx tsx scripts/send-support-promo.ts
 */
import "dotenv/config";
import { queueAdminEmail, sendPendingEmails } from "../server/settings.js";

const SUBJECT = "Help keep Find Mabuku free — buy the library a coffee";
const BODY = [
  "Hello,",
  "",
  "Find Mabuku stays free to read for every learner in Malawi.",
  "",
  "If the library has helped you revise, you can support hosting, past papers and the app with any amount you can manage — Airtel Money or TNM Mpamba.",
  "",
  "Donate here (share this link with friends too):",
  "https://findmabuku.online/support",
  "",
  "Thank you for keeping the shelf open.",
  "",
  "— Find Mabuku",
].join("\n");

async function main() {
  const queued = await queueAdminEmail({
    subject: SUBJECT,
    body: BODY,
    kind: "promo",
    audience: "all",
  });
  console.log(`Queued ${queued.queued} support emails`);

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
  if (totalFailed > 0) {
    console.log("If sends failed with Resend test-mode errors, verify findmabuku.online at resend.com/domains, set MAIL_FROM to that domain, then run: npx tsx scripts/requeue-failed-emails.ts");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
