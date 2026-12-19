import { useMemo } from "react";
import { ArrowUpRight } from "lucide-react";
import { Link } from "wouter";
import { publisherCardHref, rankPublishers, useLibraryCatalog, useMarketplaceItems } from "@/components/library/catalog";
import { PublisherAvatar } from "@/components/library/PublisherAvatar";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { useSeo } from "@/lib/seo";

function compact(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}m`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(value);
}

export default function PublishersPage() {
  useSeo({
    title: "Publishers — Find Mabuku",
    description: "Browse Malawi textbooks and papers by the person or collection that published them. Publishers are ranked by views, downloads and sales.",
    canonicalPath: "/publishers",
  });
  const catalog = useLibraryCatalog();
  const marketplace = useMarketplaceItems();
  const items = useMemo(() => [...catalog.items, ...marketplace.items], [catalog.items, marketplace.items]);
  const publishers = useMemo(() => rankPublishers(items), [items]);
  const people = publishers.filter((entry) => entry.kind === "person");
  const sources = publishers.filter((entry) => entry.kind === "source");

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        <section className="page-hero">
          <div className="container">
            <p className="eyebrow">Publishers</p>
            <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Find books by who published them.</h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">Each book shows the person who published it. Website collections such as NotesShare, Wikibooks and OpenStax stay grouped so you can open only those titles. Publishers with more views, downloads and sales appear first.</p>
          </div>
        </section>

        <section className="container pb-20 pt-10">
          <h2 className="font-display text-2xl font-semibold text-ink">People</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {people.map((publisher, index) => (
              <Link key={`person-${publisher.userId ?? publisher.name}`} href={publisherCardHref(publisher)} className="rounded-2xl border border-border bg-white p-5 transition hover:border-green/40">
                <div className="flex items-start gap-3">
                  <PublisherAvatar name={publisher.name} src={publisher.avatarUrl} />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted">#{index + 1} · {publisher.itemCount} titles</p>
                    <p className="mt-1 font-display text-xl font-semibold text-ink">{publisher.name}</p>
                    <p className="mt-2 text-xs text-muted">{compact(publisher.views)} views · {compact(publisher.downloads)} downloads{publisher.sales ? ` · ${compact(publisher.sales)} sales` : ""}</p>
                  </div>
                </div>
                <p className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-green">Open profile <ArrowUpRight size={14} /></p>
              </Link>
            ))}
            {people.length === 0 && <p className="text-sm text-muted">{catalog.isLoading ? "Loading publishers…" : "No named publishers yet."}</p>}
          </div>

          <h2 className="mt-12 font-display text-2xl font-semibold text-ink">Collections &amp; websites</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sources.map((publisher) => (
              <Link key={`source-${publisher.name}`} href={publisherCardHref(publisher)} className="rounded-2xl border border-border bg-white p-5 transition hover:border-green/40">
                <div className="flex items-start gap-3">
                  <PublisherAvatar name={publisher.name} />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted">{publisher.itemCount} titles</p>
                    <p className="mt-1 font-display text-xl font-semibold text-ink">{publisher.name}</p>
                    <p className="mt-2 text-xs text-muted">{compact(publisher.views)} views · {compact(publisher.downloads)} downloads</p>
                  </div>
                </div>
                <p className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-green">Open collection <ArrowUpRight size={14} /></p>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
