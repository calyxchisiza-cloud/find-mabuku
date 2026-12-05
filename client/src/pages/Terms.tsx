import { Link } from "wouter";
import { ScrollText } from "lucide-react";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { useSeo } from "@/lib/seo";

const sections = [
  {
    title: "Agreeing to these terms",
    body: [
      "By using Find Mabuku, the website or the mobile app, you agree to these terms. If you do not agree, please stop using the service.",
      "Reading the library does not require an account. Creating an account, subscribing, topping up a wallet or selling material means you also accept the rules below for those features.",
    ],
  },
  {
    title: "Who can use Find Mabuku",
    body: [
      "The library is made for secondary school learners, university and college students, teachers and self-learners in Malawi. It is not directed at children under 13; younger learners should use it with a parent or guardian.",
      "You need a phone, computer or tablet and a working internet connection. Mobile-money payments need an active Airtel Money or TNM Mpamba number in your name.",
    ],
  },
  {
    title: "Your account",
    body: [
      "Keep your password private and tell us straight away if you think someone else has accessed your account. You are responsible for activity under your account.",
      "We may disable or remove accounts that break these terms, abuse other members, attempt to bypass payment, or repeatedly upload material they have no right to share.",
      "You can ask us to delete your account at any time by emailing calyxchisiza@gmail.com.",
    ],
  },
  {
    title: "Free reading and Mabuku Plus",
    body: [
      "Every hosted book and past paper is free to read in the library. Free reading may show advertising.",
      "Mabuku Plus costs MK 5,000 for 30 days. It removes ads and unlocks downloads of free material for offline study. Each payment covers one 30-day period; we do not keep your mobile money on file and we do not auto-charge you. You renew by paying again when you choose.",
      "The price may change. Any change applies to your next payment, never to a period you have already paid for.",
    ],
  },
  {
    title: "Wallet, selling and commission",
    body: [
      "You can sell books, pamphlets, notes and papers that you wrote or are authorised to sell. You keep 90% of the sale price; Find Mabuku keeps 10% to run the marketplace and payments.",
      "You must own the rights to every file you sell. Do not upload someone else's copyrighted book, a scanned publisher copy, or material you were not given permission to distribute. You are responsible for any claim arising from a file you sell.",
      "Buyers pay from their wallet. Sales earnings appear in your wallet, and you can request a withdrawal to your mobile money number from MK 5,000. Withdrawals are checked and sent by an administrator; we may ask for details before releasing a payout.",
      "We may remove or unlist a listing that breaks these terms, and we may hold or reverse earnings linked to fraud, chargebacks or rights complaints.",
    ],
  },
  {
    title: "Payments",
    body: [
      "Mobile-money payments are collected by PayChangu. The charge appears on the number you enter, and you approve it with your mobile-money PIN. Find Mabuku never sees your PIN.",
      "If a payment fails or is reversed, the related wallet credit, sale or subscription may be adjusted or cancelled. Contact us if you believe a charge is wrong and we will check it with PayChangu.",
      "Payments already used for a subscription period or a purchase are not normally refunded, but we will look at genuine mistakes and failed deliveries case by case.",
    ],
  },
  {
    title: "Uploads to the free library",
    body: [
      "When you contribute a book, paper or link to the free library, you confirm you have the right to share it and you allow us to store, review and publish it for free reading. Every contribution is checked for rights and file safety before it goes live.",
      "We may reject, edit the description of, or remove any contribution. Submitting material does not create a payment obligation, and free contributions do not earn commission.",
      "If you believe something on Find Mabuku infringes your rights, email calyxchisiza@gmail.com with the link and details and we will review it promptly.",
    ],
  },
  {
    title: "Acceptable use",
    body: [
      "Do not scrape or bulk-download the catalogue, attempt to break or bypass security or payment checks, upload malware, impersonate someone else, or use the service to break the law.",
      "Do not resell or redistribute free library files as your own, and do not use the AI study lab to generate material that is abusive, hateful or unlawful.",
      "We may rate-limit or block access to protect the library and its members.",
    ],
  },
  {
    title: "Ads, cookies and alerts",
    body: [
      "The free version shows advertising through Google and Monetag, and may use cookies and device identifiers to serve and measure ads. Our cookie banner lets you accept or decline non-essential cookies; you can change your choice at any time from the footer.",
      "Mabuku Plus members and administrators do not see website ads. Some pages, such as the dashboard and admin console, never show ads.",
      "If you turn on library alerts, we email you when new books or past papers match the level, form, programme or subjects you chose. You can switch alerts off from your dashboard at any time.",
    ],
  },
  {
    title: "AI study lab",
    body: [
      "The AI study lab generates practice questions and study guidance using Google Gemini. Output is a study aid, not an official answer key or syllabus document. It can be wrong or incomplete, so check it against your textbook and teacher.",
      "Please do not paste personal or confidential information into the AI study lab.",
    ],
  },
  {
    title: "Availability and changes",
    body: [
      "We work to keep the library online and fast, but the service is provided as it is. Files, links and features may change, and maintenance or provider outages can interrupt access.",
      "We may update these terms as the library changes. The date below shows the latest revision, and continuing to use the service after a change means you accept the updated terms.",
    ],
  },
  {
    title: "Liability",
    body: [
      "Find Mabuku is a study tool, not an exam board, school or publisher. We are not responsible for exam results, decisions made from library content, or material uploaded by other members.",
      "To the extent the law allows, our responsibility for any claim connected to the service is limited to the amount you paid us in the three months before the claim.",
      "Nothing in these terms removes rights you have under Malawi law that cannot be excluded.",
    ],
  },
  {
    title: "Contact",
    body: [
      "Questions about these terms, payments, rights or your account: calyxchisiza@gmail.com.",
      "These terms are governed by the laws of Malawi.",
    ],
  },
];

export default function TermsPage() {
  useSeo({
    title: "Terms & Conditions — Find Mabuku",
    description:
      "The rules for using Find Mabuku: free reading, Mabuku Plus subscriptions, wallet payments, selling with 90% commission, uploads, ads and acceptable use.",
    canonicalPath: "/terms",
  });
  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        <section className="page-hero">
          <div className="container">
            <span className="kicker"><ScrollText size={14} /> The rules, in plain language</span>
            <h1 className="mt-5 max-w-3xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">Terms &amp; conditions</h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">Using Find Mabuku, subscribing, paying with mobile money or selling material means you accept these terms. Last updated 5 December 2026.</p>
          </div>
        </section>

        <article className="container max-w-3xl py-14 sm:py-16">
          <div className="space-y-10">
            {sections.map((section) => (
              <section key={section.title}>
                <h2 className="font-display text-2xl font-semibold tracking-tight">{section.title}</h2>
                <div className="mt-3 space-y-3">
                  {section.body.map((paragraph) => (
                    <p key={paragraph} className="text-sm leading-7 text-muted">{paragraph}</p>
                  ))}
                </div>
              </section>
            ))}
          </div>
          <p className="mt-12 border-t border-border pt-6 text-sm text-muted">
            See also the <Link href="/privacy" className="font-semibold text-green underline underline-offset-4">privacy policy</Link> and{" "}
            <Link href="/how-it-works#rights" className="font-semibold text-green underline underline-offset-4">rights &amp; licensing</Link>.
          </p>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
