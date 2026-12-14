/** Shared promotional copy for web toasts and (mirrored) mobile local notifications.
 * Rotate through these for anyone who opts in — guests and signed-in learners alike. */
export type PromoMessage = {
  id: string;
  title: string;
  body: string;
  href: string;
  cta: string;
};

export const PROMO_MESSAGES: PromoMessage[] = [
  {
    id: "support",
    title: "Keep the library free",
    body: "A small gift — even MK 500 — helps pay for hosting, past papers and the Mabuku app.",
    href: "/support",
    cta: "Buy us a coffee",
  },
  {
    id: "new-books",
    title: "Fresh material just landed",
    body: "New past papers, textbooks and revision notes are on the shelf. Open the library and keep revising.",
    href: "/library",
    cta: "Browse the library",
  },
  {
    id: "plus",
    title: "Go ad-free with Mabuku Plus",
    body: "Unlock downloads, remove ads and support the library with a short Plus plan. Code MABUKU20 takes 20% off.",
    href: "/signin?returnTo=%2Fdashboard%3Ftab%3Dmoney%26money%3Dplan%26code%3DMABUKU20",
    cta: "See Mabuku Plus",
  },
  {
    id: "msce",
    title: "MSCE past papers, ready to revise",
    body: "Practice with MANEB-style papers by subject and year — free to read on Find Mabuku.",
    href: "/msce-past-papers",
    cta: "Open MSCE papers",
  },
  {
    id: "share",
    title: "Know someone revising?",
    body: "Share Find Mabuku with a classmate. The more learners who use it, the stronger the free library stays.",
    href: "/how-it-works#share",
    cta: "How sharing works",
  },
  {
    id: "ai-lab",
    title: "Stuck on a topic?",
    body: "Try the AI study lab for quick explanations while you work through notes and papers.",
    href: "/ai-lab",
    cta: "Open the study lab",
  },
];

export const PROMO_INTERVAL_MS = 6 * 60 * 60 * 1000; // every six hours
export const PROMO_FIRST_DELAY_MS = 12_000; // first nudge soon after opt-in
