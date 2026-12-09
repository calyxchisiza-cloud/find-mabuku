import { Link } from "wouter";
import { Lock } from "lucide-react";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { useSeo } from "@/lib/seo";

const sections = [
  {
    title: "Who we are",
    body: [
      "Find Mabuku is a free learning library for Malawi. This policy explains what information the website and mobile app collect, why we collect it, and the choices you have.",
      "Questions about your data can be sent to calyxchisiza@gmail.com.",
    ],
  },
  {
    title: "Information we collect",
    body: [
      "Account details: your name, email address and sign-in method when you create an account. Passwords are handled by our authentication provider and are never seen by us.",
      "Library activity: which resources you open, download or save, how far you have read in a document, and the study material you generate or save in the AI study lab. Signed-out visits are counted without linking them to a person.",
      "Submissions: the files, links and descriptions you upload when contributing material, plus moderator notes about the review.",
      "Technical data: standard server logs such as IP address, browser type and error reports, used for security and reliability.",
      "Device and security details: every visit records a random identifier kept in your browser, the type of device (phone, tablet or laptop), the browser, the IP address and what you viewed or downloaded, whether you are signed in or not. Where an account is signed in, the visit is linked to it so the owner can see misuse such as scraping or bulk downloading and block a device or network when needed. You can clear the identifier at any time by clearing this site's data in your browser.",
    ],
  },
  {
    title: "How we use it",
    body: [
      "To run the library: show the catalogue, open documents, keep your saved items and reading progress, and power the AI study lab.",
      "To review contributions and protect the service from abuse, scraping and unauthorised access.",
      "To understand which resources are useful so we can improve the catalogue. We do not sell your personal information.",
    ],
  },
  {
    title: "Cookies and advertising",
    body: [
      "We use an essential cookie to keep you signed in. Signing out or clearing cookies removes it.",
      "The website and app show advertising through Google AdSense and Google AdMob to keep the library free. Google and its partners may use cookies, device identifiers and similar technologies to serve and measure ads, including ads based on your previous visits to this and other sites.",
      "You can control personalised advertising at adssettings.google.com and learn more at policies.google.com/technologies/ads. Where required by law, Google shows a consent message before using cookies for ads.",
    ],
  },
  {
    title: "Who we share data with",
    body: [
      "Supabase provides accounts and file storage. Vercel hosts the website and processes requests. Google provides the AI study lab (your prompts are sent to Google Gemini for processing) and advertising.",
      "These providers may process data outside Malawi. We do not share your information with anyone else except where the law requires it.",
    ],
  },
  {
    title: "How long we keep it",
    body: [
      "Account data and saved work stay until you ask us to delete them. Activity records are kept in summary form for analytics. Device and activity details are kept for 90 days, then deleted automatically. Catalogue backups are kept for up to ten daily copies, then deleted automatically.",
    ],
  },
  {
    title: "Your choices",
    body: [
      "You can browse and download without an account. Signed in, you can remove saved items and saved AI work at any time.",
      "To ask for a copy of your data or to delete your account, email calyxchisiza@gmail.com and we will act on the request.",
    ],
  },
  {
    title: "Children",
    body: [
      "Find Mabuku is made for secondary school learners and is not directed at children under 13. If you are under 13, please use the library with a parent or guardian, and ask them to contact us before creating an account.",
    ],
  },
  {
    title: "Copyright and takedown",
    body: [
      "We host only material that has passed a rights review. If you believe something on the site infringes your rights, email calyxchisiza@gmail.com with the link and details, and we will review it promptly.",
    ],
  },
  {
    title: "Changes to this policy",
    body: [
      "We may update this policy as the library changes. The date below shows the latest revision.",
    ],
  },
];

export default function PrivacyPage() {
  useSeo({
    title: "Privacy Policy — Find Mabuku",
    description:
      "What Find Mabuku collects, why, and the choices you have over accounts, saved books, uploads, AI study activity and advertising.",
    canonicalPath: "/privacy",
  });
  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        <section className="page-hero">
          <div className="container">
            <span className="kicker"><Lock size={14} /> Your data, plainly explained</span>
            <h1 className="mt-5 max-w-3xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">Privacy policy</h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">What Find Mabuku collects, why, and how to control it. Last updated 4 December 2026.</p>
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
            See also <Link href="/how-it-works#rights" className="font-semibold text-green underline underline-offset-4">rights &amp; licensing</Link>.
          </p>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
