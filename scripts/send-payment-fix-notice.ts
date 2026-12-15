/**
 * Apology + retry notice for people whose mobile-money payments failed
 * during the phone-format / PayChangu issue.
 * Usage: npx tsx scripts/send-payment-fix-notice.ts
 */
import "dotenv/config";
import { queueAdminEmail, sendPendingEmails } from "../server/settings.js";

const EMAILS = [
  "calyxchisiza@gmail.com",
  "zonse1260@gmail.com",
  "charleceegraphix@gmail.com",
  "chisizah180@gmail.com",
];

const SUBJECT = "Find Mabuku payments are working again — please retry";
const BODY = [
  "Hello,",
  "",
  "Sorry — a few mobile money payments on Find Mabuku failed over the last day or two.",
  "",
  "We had a problem with how phone numbers were sent to PayChangu. That is fixed now.",
  "",
  "If your support gift, wallet top-up or subscription did not go through, please try again:",
  "",
  "Support / donate: https://findmabuku.online/support",
  "Sign in for wallet or Mabuku Plus: https://findmabuku.online/signin",
  "",
  "Tips for a smooth payment:",
  "• Use a local number starting with 088 (TNM) or 099 (Airtel)",
  "• Pick the matching network on the form",
  "• Approve the PayChangu prompt on your phone with your PIN",
  "",
  "Thank you for your patience — and for supporting the library.",
  "",
  "— Find Mabuku",
].join("\n");

async function main() {
  const queued = await queueAdminEmail({
    subject: SUBJECT,
    body: BODY,
    kind: "admin",
    audience: "specific",
    emails: EMAILS,
  });
  console.log(`Queued ${queued.queued} payment-fix emails → ${EMAILS.join(", ")}`);

  let totalSent = 0;
  let totalFailed = 0;
  for (let round = 1; round <= 5; round++) {
    const result = await sendPendingEmails(20);
    totalSent += result.sent;
    totalFailed += result.failed;
    console.log(`Round ${round}: sent ${result.sent}, failed ${result.failed} (${result.message})`);
    if (!result.configured || (result.sent === 0 && result.failed === 0)) break;
  }
  console.log(`Done. Sent ${totalSent}, failed ${totalFailed}.`);
  console.log(`MAIL_FROM=${process.env.MAIL_FROM ?? "(default)"}`);
  if (totalFailed > 0) {
    console.log(
      "If Resend is still in test mode, verify findmabuku.online at resend.com/domains and set MAIL_FROM to an address on that domain.",
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
