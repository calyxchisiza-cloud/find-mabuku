export type PromoMessage = {
  id: string;
  title: string;
  body: string;
  href: string;
};

export const PROMO_MESSAGES: PromoMessage[] = [
  {
    id: "support",
    title: "Keep the library free",
    body: "A small gift — even MK 500 — helps pay for hosting, past papers and this app.",
    href: "https://findmabuku.online/support",
  },
  {
    id: "new-books",
    title: "Fresh material just landed",
    body: "New past papers, textbooks and revision notes are on the shelf. Keep revising.",
    href: "https://findmabuku.online/library",
  },
  {
    id: "plus",
    title: "Go ad-free with Mabuku Plus",
    body: "Unlock downloads and remove ads. Code MABUKU20 takes 20% off Plus.",
    href: "https://findmabuku.online/dashboard?tab=money&money=plan&code=MABUKU20",
  },
  {
    id: "msce",
    title: "MSCE past papers ready",
    body: "Practice by subject and year — free to read on Find Mabuku.",
    href: "https://findmabuku.online/msce-past-papers",
  },
  {
    id: "share",
    title: "Know someone revising?",
    body: "Share Find Mabuku with a classmate and keep the free library growing.",
    href: "https://findmabuku.online/how-it-works#share",
  },
  {
    id: "ai-lab",
    title: "Stuck on a topic?",
    body: "Try the AI study lab for quick explanations while you revise.",
    href: "https://findmabuku.online/ai-lab",
  },
];

export const PROMO_INTERVAL_SECONDS = 6 * 60 * 60;
export const PROMO_CHOICE_KEY = "mabuku.promo.v1";
export const PROMO_INDEX_KEY = "mabuku.promo.nextIndex";
