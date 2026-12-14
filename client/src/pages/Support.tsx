import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SupportCoffee } from "@/components/site/SupportCoffee";
import { useSeo } from "@/lib/seo";

export default function SupportPage() {
  useSeo({
    title: "Support Find Mabuku — buy the library a coffee",
    description:
      "Help keep Find Mabuku free for Malawi's learners. Give any amount with Airtel Money or TNM Mpamba through PayChangu.",
    canonicalPath: "/support",
  });

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        <section className="page-hero">
          <div className="container">
            <p className="eyebrow">Support</p>
            <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">
              Keep the library free.
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">
              Find Mabuku stays free to read. If it has helped you revise, a small gift helps pay for hosting, past papers and the app. Share this page with anyone who wants to contribute:
            </p>
            <p className="mt-3 font-mono text-sm font-semibold text-green break-all">https://findmabuku.online/support</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild className="h-11 rounded-lg bg-green px-6 text-white hover:bg-ink">
                <a href="#support">Give now</a>
              </Button>
              <Button asChild variant="outline" className="h-11 rounded-lg border-ink/20">
                <Link href="/library">Browse the library</Link>
              </Button>
            </div>
          </div>
        </section>

        <SupportCoffee />
      </main>
      <SiteFooter />
    </div>
  );
}
