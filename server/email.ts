import { ENV } from "./_core/env.js";

const SITE = "https://findmabuku.online";
const LOGO_URL = `${SITE}/brand/find-mabuku-logo.png`;

const GREEN = "#23483a";
const INK = "#1c2a21";
const BODY = "#46524a";
const MUTED = "#6f7a70";
const PAPER = "#f2ecdf";
const CREAM = "#f7f1e4";
const LINE = "#e8dfcd";
const TEAL = "#6aa79e";

const FONT = "'DM Sans',-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
const SERIF = "Georgia,'Times New Roman',serif";

export type EmailDetail = { label: string; value: string };
export type EmailLink = { label: string; url: string };

export type EmailBlock = {
  subject: string;
  preheader?: string;
  eyebrow?: string;
  heading: string;
  paragraphs?: string[];
  details?: EmailDetail[];
  cta?: EmailLink;
  note?: string;
  manage?: string;
};

export function emailReady() {
  return Boolean(ENV.resendApiKey);
}

export function formatMwk(amount: number) {
  return `MK ${Math.round(amount).toLocaleString("en-US")}`;
}

export function formatDay(value: Date | string | number) {
  const date = value instanceof Date ? value : new Date(value);
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Blantyre" });
}

function esc(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function textVersion(block: EmailBlock) {
  const lines = [block.heading, ""];
  for (const paragraph of block.paragraphs ?? []) lines.push(paragraph, "");
  if (block.details?.length) {
    for (const detail of block.details) lines.push(`${detail.label}: ${detail.value}`);
    lines.push("");
  }
  if (block.cta) lines.push(`${block.cta.label}: ${block.cta.url}`, "");
  if (block.note) lines.push(block.note, "");
  lines.push("Find Mabuku — Read. Learn. Succeed.", SITE);
  if (block.manage) lines.push("", block.manage);
  return lines.join("\n");
}

export function renderEmail(block: EmailBlock): { subject: string; html: string; text: string } {
  const paragraphs = (block.paragraphs ?? [])
    .map((paragraph) => `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.65;color:${BODY};">${esc(paragraph)}</p>`)
    .join("");

  const details = block.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 22px;background:${CREAM};border-radius:12px;">
        <tr><td style="padding:6px 18px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${block.details
              .map(
                (detail, index) => `<tr>
              <td style="padding:10px 0;font-family:${FONT};font-size:13px;color:${MUTED};${index > 0 ? `border-top:1px solid ${LINE};` : ""}">${esc(detail.label)}</td>
              <td align="right" style="padding:10px 0;font-family:${FONT};font-size:13px;font-weight:700;color:${INK};${index > 0 ? `border-top:1px solid ${LINE};` : ""}">${esc(detail.value)}</td>
            </tr>`,
              )
              .join("")}
          </table>
        </td></tr>
      </table>`
    : "";

  const cta = block.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;">
        <tr><td align="center" style="border-radius:999px;background:${GREEN};">
          <a href="${esc(block.cta.url)}" style="display:inline-block;padding:13px 28px;font-family:${FONT};font-size:14px;font-weight:700;letter-spacing:.2px;color:#ffffff;text-decoration:none;border-radius:999px;">${esc(block.cta.label)}</a>
        </td></tr>
      </table>`
    : "";

  const note = block.note
    ? `<p style="margin:0 0 8px;font-family:${FONT};font-size:13px;line-height:1.6;color:${MUTED};">${esc(block.note)}</p>`
    : "";

  const eyebrow = block.eyebrow
    ? `<p style="margin:0 0 10px;font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;color:${TEAL};">${esc(block.eyebrow)}</p>`
    : "";

  const manage = block.manage
    ? `<p style="margin:14px 0 0;font-family:${FONT};font-size:12px;line-height:1.6;color:${MUTED};">${esc(block.manage)}</p>`
    : "";

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${esc(block.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${PAPER};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(block.preheader ?? block.heading)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};">
    <tr><td align="center" style="padding:30px 12px 40px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#fffdf8;border:1px solid ${LINE};border-radius:18px;overflow:hidden;">
        <tr><td style="height:5px;background:${GREEN};font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr><td align="center" style="padding:28px 32px 22px;">
          <img src="${LOGO_URL}" width="220" alt="Find Mabuku" style="display:block;width:220px;max-width:72%;height:auto;border:0;">
        </td></tr>
        <tr><td style="padding:0 32px;"><div style="border-top:1px solid ${LINE};font-size:0;line-height:0;">&nbsp;</div></td></tr>
        <tr><td style="padding:26px 32px 10px;">
          ${eyebrow}
          <h1 style="margin:0 0 16px;font-family:${SERIF};font-size:27px;line-height:1.25;color:${INK};">${esc(block.heading)}</h1>
          ${paragraphs}
          ${details}
          ${cta}
          ${note}
        </td></tr>
        <tr><td style="padding:6px 32px 26px;">
          <div style="border-top:1px solid ${LINE};padding-top:18px;">
            <p style="margin:0 0 6px;font-family:${FONT};font-size:12px;color:${MUTED};">
              <a href="${SITE}/library" style="color:${GREEN};text-decoration:none;font-weight:700;">Library</a>
              <span style="color:${LINE};">&nbsp;·&nbsp;</span>
              <a href="${SITE}/library?price=sale" style="color:${GREEN};text-decoration:none;font-weight:700;">Books for sale</a>
              <span style="color:${LINE};">&nbsp;·&nbsp;</span>
              <a href="${SITE}/dashboard?tab=money&amp;money=plan" style="color:${GREEN};text-decoration:none;font-weight:700;">Mabuku Plus</a>
              <span style="color:${LINE};">&nbsp;·&nbsp;</span>
              <a href="${SITE}/privacy" style="color:${GREEN};text-decoration:none;font-weight:700;">Privacy</a>
            </p>
            <p style="margin:0;font-family:${FONT};font-size:12px;line-height:1.6;color:${MUTED};">Find Mabuku · Malawi's free learning library<br>You are receiving this email because you have a Find Mabuku account or asked for library alerts.</p>
            ${manage}
          </div>
        </td></tr>
      </table>
      <p style="margin:18px 0 0;font-family:${FONT};font-size:11px;color:#8a9384;">Need help? Reply to this email and our team will answer.</p>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject: block.subject, html, text: textVersion(block) };
}

export async function sendEmail(input: { to: string; subject: string; html: string; text: string }) {
  if (!ENV.resendApiKey) return { ok: false as const, error: "Email is not configured yet. Add RESEND_API_KEY." };
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${ENV.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: ENV.mailFrom,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
        reply_to: ENV.mailReplyTo || undefined,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const data = (await response.json().catch(() => ({}))) as { id?: string; message?: string; error?: string };
    if (!response.ok) {
      return { ok: false as const, error: (data.message || data.error || `Resend returned ${response.status}`).slice(0, 300) };
    }
    return { ok: true as const, id: data.id ?? null };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Email could not be sent." };
  }
}

export async function sendBranded(to: string, block: EmailBlock) {
  const rendered = renderEmail(block);
  const result = await sendEmail({ to, subject: rendered.subject, html: rendered.html, text: rendered.text });
  if (!result.ok) console.warn(`[Email] ${block.subject} -> ${to} failed: ${result.error}`);
  return result;
}

function firstName(name: string | null | undefined, email: string) {
  const clean = (name ?? "").trim().split(/\s+/)[0];
  return clean || email.split("@")[0] || "there";
}

const MANAGE_ALERTS = `Manage library alerts in your dashboard: ${SITE}/dashboard?tab=alerts`;

export function sendWelcomeEmail(user: { email: string; name?: string | null }) {
  return sendBranded(user.email, {
    subject: "Welcome to Find Mabuku — your library is ready",
    preheader: "Free books, past papers and notes, plus a shop for Malawian teachers.",
    eyebrow: "Welcome",
    heading: `Welcome, ${firstName(user.name, user.email)}.`,
    paragraphs: [
      "Your account is ready. Find Mabuku keeps every Malawian book, past paper and set of notes in one place — reading is free, signed in or not.",
      "Two things worth knowing: Mabuku Plus (MK 5,000 for 30 days) removes all ads and unlocks downloads, and anyone who owns their notes can sell them in the shop and keep 90% of every sale.",
    ],
    cta: { label: "Start reading", url: `${SITE}/library` },
    note: "You can open your dashboard any time to save books, track what you are reading and manage alerts.",
  });
}

export function sendAccountInviteEmail(user: { email: string; name?: string | null }) {
  return sendBranded(user.email, {
    subject: "Your Find Mabuku account is ready",
    preheader: "Sign in with the password your administrator shared.",
    eyebrow: "Account created",
    heading: `Your account is ready, ${firstName(user.name, user.email)}.`,
    paragraphs: [
      "A Find Mabuku account has been created for you with this email address.",
      "Sign in with the temporary password your administrator gave you, then change it from your account settings so only you know it.",
    ],
    cta: { label: "Sign in", url: `${SITE}/signin` },
    note: "If you were not expecting this account, you can ignore this email or reply to let us know.",
  });
}

export function sendAccountPausedEmail(user: { email: string; name?: string | null }) {
  return sendBranded(user.email, {
    subject: "Your Find Mabuku account has been paused",
    eyebrow: "Account update",
    heading: "Your account has been paused",
    paragraphs: [
      `Hello ${firstName(user.name, user.email)}, an administrator has paused sign-in for your account.`,
      "If you think this is a mistake, reply to this email and our team will look into it.",
    ],
  });
}

export function sendAccountResumedEmail(user: { email: string; name?: string | null }) {
  return sendBranded(user.email, {
    subject: "Your Find Mabuku account is active again",
    eyebrow: "Account update",
    heading: "You can sign in again",
    paragraphs: [`Hello ${firstName(user.name, user.email)}, your account has been restored and you can sign in as usual.`],
    cta: { label: "Sign in", url: `${SITE}/signin` },
  });
}

export function sendTopupReceipt(user: { email: string; name?: string | null }, input: { amountMwk: number; balanceMwk: number; reference: string; operator: string; phone: string }) {
  return sendBranded(user.email, {
    subject: `Wallet topped up — ${formatMwk(input.amountMwk)}`,
    preheader: "Your mobile money payment was received.",
    eyebrow: "Payment receipt",
    heading: "Your wallet is topped up",
    paragraphs: [`${formatMwk(input.amountMwk)} has been added to your Find Mabuku wallet. Keep this email as your receipt.`],
    details: [
      { label: "Amount", value: formatMwk(input.amountMwk) },
      { label: "New balance", value: formatMwk(input.balanceMwk) },
      { label: "Paid with", value: `${input.operator} · ${input.phone}` },
      { label: "Reference", value: input.reference },
      { label: "Date", value: formatDay(new Date()) },
    ],
    cta: { label: "Open your wallet", url: `${SITE}/dashboard?tab=money` },
  });
}

export function sendSubscriptionReceipt(user: { email: string; name?: string | null }, input: { amountMwk: number; endsOn: Date; operator: string; phone: string; reference: string }) {
  return sendBranded(user.email, {
    subject: "Mabuku Plus is active — 30 days of ad-free reading",
    preheader: "Ads are off and downloads are unlocked.",
    eyebrow: "Subscription receipt",
    heading: "Mabuku Plus is active",
    paragraphs: ["Ads are now off for you and downloads are unlocked on the website and in the app. Keep this email as your receipt."],
    details: [
      { label: "Plan", value: "Mabuku Plus · 30 days" },
      { label: "Amount", value: formatMwk(input.amountMwk) },
      { label: "Valid until", value: formatDay(input.endsOn) },
      { label: "Paid with", value: `${input.operator} · ${input.phone}` },
      { label: "Reference", value: input.reference },
    ],
    cta: { label: "Browse books", url: `${SITE}/library` },
  });
}

export function sendPurchaseReceipt(user: { email: string; name?: string | null }, input: { title: string; sellerName: string; amountMwk: number; orderId: number; listingId: number }) {
  return sendBranded(user.email, {
    subject: `Your purchase: ${input.title}`,
    preheader: "Your copy is ready to open and download.",
    eyebrow: "Purchase receipt",
    heading: "Your copy is ready",
    paragraphs: [`You now own "${input.title}". Open it any time from the library — the download stays available to you.`],
    details: [
      { label: "Item", value: input.title },
      { label: "Seller", value: input.sellerName },
      { label: "Amount paid", value: formatMwk(input.amountMwk) },
      { label: "Order", value: `#${input.orderId}` },
      { label: "Date", value: formatDay(new Date()) },
    ],
    cta: { label: "Open your purchase", url: `${SITE}/library?listing=${input.listingId}` },
  });
}

export function sendSaleNotice(user: { email: string; name?: string | null }, input: { title: string; amountMwk: number; netMwk: number; commissionMwk: number; listingId: number }) {
  return sendBranded(user.email, {
    subject: `You made a sale — ${formatMwk(input.netMwk)} added to your wallet`,
    preheader: `"${input.title}" was bought on Find Mabuku.`,
    eyebrow: "You made a sale",
    heading: "You made a sale",
    paragraphs: [`"${input.title}" was bought on Find Mabuku. Your 90% share is already in your wallet — no waiting period.`],
    details: [
      { label: "Sale price", value: formatMwk(input.amountMwk) },
      { label: "Your share (90%)", value: formatMwk(input.netMwk) },
      { label: "Platform fee", value: formatMwk(input.commissionMwk) },
    ],
    cta: { label: "See your earnings", url: `${SITE}/dashboard?tab=money` },
    note: "You can withdraw to mobile money once your wallet reaches MK 5,000.",
  });
}

export function sendListingLive(user: { email: string; name?: string | null }, input: { title: string; priceMwk: number; listingId: number }) {
  return sendBranded(user.email, {
    subject: `Your listing is live: ${input.title}`,
    preheader: "Buyers can now find it in the library.",
    eyebrow: "Marketplace",
    heading: "Your listing is live",
    paragraphs: [`"${input.title}" is now in the library for ${formatMwk(input.priceMwk)}. You keep 90% of every sale, credited to your wallet immediately.`],
    cta: { label: "View your listing", url: `${SITE}/library?listing=${input.listingId}` },
    note: "Share the link with classmates — every sale is paid out to your wallet automatically.",
  });
}

export function sendBookDecisionEmail(
  user: { email: string; name?: string | null },
  input: { title: string; approved: boolean; note?: string | null; liveUrl?: string | null },
) {
  const approved = input.approved;
  return sendBranded(user.email, {
    subject: approved ? `Your book was approved: ${input.title}` : `Your book was not approved: ${input.title}`,
    preheader: approved ? "Learners can now find it in the library." : "Open your dashboard to read the moderator note.",
    eyebrow: "Book review",
    heading: approved ? "Your book is approved" : "Your book was not approved",
    paragraphs: [
      `Hello ${firstName(user.name, user.email)}, a moderator has reviewed "${input.title}".`,
      approved
        ? "It is now live under your publisher name. You can archive or delete it from your dashboard at any time."
        : "It will not appear in the library. You can delete the submission from your dashboard and upload a corrected copy.",
      ...(input.note?.trim() ? [`Moderator note: ${input.note.trim()}`] : []),
    ],
    cta: approved && input.liveUrl
      ? { label: "Open your book", url: input.liveUrl }
      : { label: "Open my uploads", url: `${SITE}/dashboard?tab=uploads` },
  });
}

export function sendListingRemoved(user: { email: string; name?: string | null }, input: { title: string }) {
  return sendBranded(user.email, {
    subject: `Your listing was removed: ${input.title}`,
    eyebrow: "Marketplace",
    heading: "Your listing was removed",
    paragraphs: [
      `"${input.title}" has been taken down from the shop by a moderator and is no longer visible to buyers.`,
      "If you believe this was a mistake, reply to this email and we will review it.",
    ],
  });
}

export function sendWithdrawalRequested(user: { email: string; name?: string | null }, input: { amountMwk: number; operator: string; phone: string }) {
  return sendBranded(user.email, {
    subject: `Withdrawal request received — ${formatMwk(input.amountMwk)}`,
    eyebrow: "Withdrawal",
    heading: "We received your withdrawal request",
    paragraphs: [`Your request to withdraw ${formatMwk(input.amountMwk)} to ${input.operator} ${input.phone} is waiting for review. The amount has been held from your wallet.`],
    cta: { label: "Open your wallet", url: `${SITE}/dashboard?tab=money` },
  });
}

export function sendWithdrawalUpdate(user: { email: string; name?: string | null }, input: { amountMwk: number; operator: string; phone: string; status: "paid" | "processing" }) {
  const paid = input.status === "paid";
  return sendBranded(user.email, {
    subject: paid ? `Withdrawal sent — ${formatMwk(input.amountMwk)}` : `Withdrawal is on its way — ${formatMwk(input.amountMwk)}`,
    eyebrow: "Withdrawal",
    heading: paid ? "Your money is on its way" : "Your withdrawal is being processed",
    paragraphs: [
      paid
        ? `${formatMwk(input.amountMwk)} has been sent to ${input.operator} ${input.phone}. It usually arrives within a few minutes.`
        : `${formatMwk(input.amountMwk)} is being sent to ${input.operator} ${input.phone}. We will email you again when it is complete.`,
    ],
    details: [
      { label: "Amount", value: formatMwk(input.amountMwk) },
      { label: "Number", value: input.phone },
      { label: "Network", value: input.operator },
    ],
    cta: { label: "Open your wallet", url: `${SITE}/dashboard?tab=money` },
  });
}

export function sendWithdrawalRejected(user: { email: string; name?: string | null }, input: { amountMwk: number; reason?: string | null }) {
  return sendBranded(user.email, {
    subject: `Withdrawal not approved — ${formatMwk(input.amountMwk)} returned to your wallet`,
    eyebrow: "Withdrawal",
    heading: "Your withdrawal was not approved",
    paragraphs: [
      `Your request for ${formatMwk(input.amountMwk)} was not approved${input.reason ? `: ${input.reason}` : "."}`,
      "The full amount has been returned to your Find Mabuku wallet, so nothing was lost. You can try again or reply if you need help.",
    ],
    cta: { label: "Open your wallet", url: `${SITE}/dashboard?tab=money` },
  });
}

export function sendWithdrawalFailed(user: { email: string; name?: string | null }, input: { amountMwk: number; reason?: string | null }) {
  return sendBranded(user.email, {
    subject: `Withdrawal could not be completed — ${formatMwk(input.amountMwk)} returned`,
    eyebrow: "Withdrawal",
    heading: "The payout did not go through",
    paragraphs: [
      input.reason ? `The mobile money payout failed: ${input.reason}` : "The mobile money payout could not be completed.",
      "The full amount has been returned to your wallet. Check the number and try again, or reply and we will help.",
    ],
    cta: { label: "Open your wallet", url: `${SITE}/dashboard?tab=money` },
  });
}

export function sendLibraryAlert(to: string, input: { subject: string; text: string; itemType?: string | null; itemId?: number | null }) {
  const title = input.subject.replace(/^New (past paper|book) on Find Mabuku:\s*/i, "");
  const paragraphs = input.text
    .split(/\n{2,}/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !/^hello,?$/i.test(line))
    .filter((line) => !/^you receive this because/i.test(line));
  const url = input.itemId
    ? `${SITE}/read/${input.itemType === "paper" ? "paper" : "resource"}/${input.itemId}`
    : `${SITE}/library`;
  return sendBranded(to, {
    subject: input.subject,
    preheader: "A new item was just added to the Find Mabuku library.",
    eyebrow: "Library alert",
    heading: title,
    paragraphs,
    cta: { label: "Read it free", url },
    manage: "You asked for these alerts. Turn them off by replying with the word STOP, or manage them in your dashboard.",
    note: MANAGE_ALERTS,
  });
}

export function sendAdminMessage(to: string, input: { subject: string; text: string; kind: "admin" | "promo" }) {
  const paragraphs = input.text
    .split(/\n{2,}/)
    .map((line) => line.trim())
    .filter(Boolean);
  const promo = input.kind === "promo";
  return sendBranded(to, {
    subject: input.subject,
    preheader: paragraphs[0]?.slice(0, 120) || input.subject,
    eyebrow: promo ? "Library update" : "Message from Find Mabuku",
    heading: input.subject,
    paragraphs,
    cta: { label: promo ? "Open Find Mabuku" : "Go to your dashboard", url: promo ? SITE : `${SITE}/dashboard` },
    note: promo
      ? "You are receiving this update because you have a Find Mabuku account or Mabuku Plus."
      : "This message was sent by a Find Mabuku administrator.",
  });
}

export function sendSupportThanks(user: { email: string; name?: string | null }, input: { amountMwk: number; reference: string }) {
  return sendBranded(user.email, {
    subject: `Thank you for supporting Find Mabuku — ${formatMwk(input.amountMwk)}`,
    preheader: "Your gift helps keep Malawi's free learning library online.",
    eyebrow: "Thank you",
    heading: `Thank you, ${firstName(user.name, user.email)}.`,
    paragraphs: [
      `Your gift of ${formatMwk(input.amountMwk)} helps keep Find Mabuku free for learners across Malawi — hosting, papers, books and the app.`,
      "This is a thank-you only. It is not a Mabuku Plus subscription. If you also want ad-free reading and downloads, you can unlock Plus from your dashboard.",
    ],
    details: [
      { label: "Amount", value: formatMwk(input.amountMwk) },
      { label: "Reference", value: input.reference },
      { label: "Date", value: formatDay(new Date()) },
    ],
    cta: { label: "Open Find Mabuku", url: SITE },
  });
}

export function sendTestEmail(to: string) {
  return sendBranded(to, {
    subject: "Find Mabuku email is live",
    preheader: "This is a branded test email from your Resend setup.",
    eyebrow: "Test email",
    heading: "Email is connected",
    paragraphs: [
      "This is what every Find Mabuku email will look like: receipts, sale notices, withdrawal updates, account messages and library alerts all use this one template.",
      "If this landed in your inbox, the Resend key is working. If it went to spam, mark it as not spam and add the sending domain to your contacts.",
    ],
    details: [
      { label: "Sender", value: ENV.mailFrom },
      { label: "Reply-to", value: ENV.mailReplyTo || "not set" },
      { label: "Site", value: SITE },
    ],
    cta: { label: "Open Find Mabuku", url: SITE },
    note: "Until a domain is verified in Resend, test emails can only be delivered to the Resend account owner's address.",
  });
}
