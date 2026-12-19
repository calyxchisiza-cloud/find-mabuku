import { useMemo } from "react";
import { Link, useParams, useRoute } from "wouter";
import { BookCard } from "@/components/library/BookCard";
import { collectionMatches, useLibraryCatalog, useMarketplaceItems, type LibraryItem } from "@/components/library/catalog";
import { PublisherAvatar } from "@/components/library/PublisherAvatar";
import { ShareDialog } from "@/components/library/ShareDialog";
import { useBookActions } from "@/components/library/useBookActions";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { trpc } from "@/lib/trpc";
import { useSeo } from "@/lib/seo";

function commentDate(value: Date | string) {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function catalogIds(items: LibraryItem[]) {
  const paperIds = items.filter((item) => item.itemType === "paper" && !item.listingId).map((item) => item.id).slice(0, 250);
  const resourceIds = items.filter((item) => item.itemType === "resource" && !item.listingId).map((item) => item.id).slice(0, 250);
  return { paperIds, resourceIds };
}

export default function PublisherProfilePage() {
  const params = useParams();
  const [isPerson] = useRoute("/publishers/u/:id");
  const userId = isPerson ? Number(params.id) : 0;
  const collectionName = !isPerson ? decodeURIComponent(params.name ?? "") : "";
  const personQuery = trpc.publishers.profile.useQuery(
    { userId },
    { enabled: isPerson && Number.isInteger(userId) && userId > 0, retry: false },
  );
  const catalog = useLibraryCatalog();
  const marketplace = useMarketplaceItems();
  const { savedKeys, handleToggleSave, openItem, shareItem, setShareItem } = useBookActions();
  const items = useMemo(() => {
    const pool = [...catalog.items, ...marketplace.items];
    if (isPerson && Number.isInteger(userId) && userId > 0) {
      return pool.filter((item) => item.uploaderUserId === userId || item.sellerUserId === userId);
    }
    if (collectionName) return pool.filter((item) => collectionMatches(item, collectionName));
    return [];
  }, [catalog.items, marketplace.items, collectionName, isPerson, userId]);
  const ids = useMemo(() => catalogIds(items), [items]);
  const collectionComments = trpc.comments.forItems.useQuery(ids, {
    enabled: !isPerson && Boolean(collectionName) && (ids.paperIds.length > 0 || ids.resourceIds.length > 0),
    retry: false,
  });
  const titles = useMemo(() => new Map(items.filter((item) => !item.listingId).map((item) => [`${item.itemType}:${item.id}`, item.title])), [items]);
  const comments = isPerson
    ? (personQuery.data?.comments ?? [])
    : (collectionComments.data ?? []).map((comment) => ({ ...comment, itemTitle: titles.get(`${comment.itemType}:${comment.itemId}`) ?? comment.itemTitle }));
  const books = items.filter((item) => item.category !== "papers");
  const papers = items.filter((item) => item.category === "papers");
  const name = personQuery.data?.name ?? (collectionName || items[0]?.uploaderName || items[0]?.publisher || "Publisher");
  const avatarUrl = personQuery.data?.avatarUrl ?? items.find((item) => item.uploaderAvatarUrl)?.uploaderAvatarUrl ?? null;
  const catalogLoading = catalog.isLoading || marketplace.isLoading;
  const missing = isPerson
    ? (!personQuery.isLoading && !personQuery.data && !catalogLoading && items.length === 0)
    : (!catalogLoading && Boolean(collectionName) && items.length === 0);

  useSeo({
    title: `${name} — Publisher on Find Mabuku`,
    description: `Books, past papers and comments for ${name} on Find Mabuku.`,
    canonicalPath: isPerson ? `/publishers/u/${params.id ?? ""}` : `/publishers/c/${encodeURIComponent(collectionName)}`,
  });

  if ((isPerson && (!Number.isInteger(userId) || userId <= 0)) || (!isPerson && !collectionName) || missing) {
    return (
      <div className="min-h-screen bg-paper text-ink">
        <SiteHeader />
        <main className="container py-20 text-center">
          <h1 className="font-display text-3xl font-semibold">Publisher not found</h1>
          <Link href="/publishers" className="mt-4 inline-block text-sm font-semibold text-green">Back to publishers</Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        <section className="page-hero">
          <div className="container flex flex-col gap-5 sm:flex-row sm:items-center">
            <PublisherAvatar name={name} src={avatarUrl} size="lg" />
            <div>
              <p className="eyebrow">{isPerson ? "Publisher profile" : "Collection"}</p>
              <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">{name}</h1>
              <p className="mt-3 text-sm text-muted">{catalogLoading ? "Loading titles…" : `${items.length} titles · ${books.length} books and guides · ${papers.length} past papers`}</p>
            </div>
          </div>
        </section>

        <section className="container py-10">
          <h2 className="font-display text-2xl font-semibold text-ink">Books and guides</h2>
          <div className="book-grid mt-5">
            {books.map((item) => (
              <BookCard key={item.key} item={item} saved={savedKeys.has(item.key)} onOpen={openItem} onToggleSave={handleToggleSave} onShare={() => setShareItem(item)} />
            ))}
          </div>
          {books.length === 0 && <p className="mt-4 text-sm text-muted">No books on this profile yet.</p>}

          <h2 className="mt-12 font-display text-2xl font-semibold text-ink">Past papers</h2>
          <div className="book-grid mt-5">
            {papers.map((item) => (
              <BookCard key={item.key} item={item} saved={savedKeys.has(item.key)} onOpen={openItem} onToggleSave={handleToggleSave} onShare={() => setShareItem(item)} />
            ))}
          </div>
          {papers.length === 0 && <p className="mt-4 text-sm text-muted">No past papers on this profile yet.</p>}

          <h2 className="mt-12 font-display text-2xl font-semibold text-ink">Comments on their books</h2>
          <div className="mt-5 space-y-4">
            {comments.map((comment) => (
              <article key={comment.id} className="rounded-2xl border border-border bg-white p-4">
                <div className="flex items-center gap-3">
                  <PublisherAvatar name={comment.name} src={comment.avatarUrl} size="sm" />
                  <div>
                    <p className="text-sm font-semibold text-ink">{comment.name}</p>
                    <Link href={`/read/${comment.itemType}/${comment.itemId}`} className="text-xs font-semibold text-green">{comment.itemTitle}</Link>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-6 text-ink/80">{comment.message}</p>
                <p className="mt-2 text-xs text-muted">{commentDate(comment.createdAt)}</p>
              </article>
            ))}
            {comments.length === 0 && !personQuery.isLoading && !collectionComments.isLoading && (
              <p className="text-sm text-muted">No comments yet. Open one of these books to leave the first one.</p>
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
      {shareItem && <ShareDialog item={shareItem} onClose={() => setShareItem(null)} />}
    </div>
  );
}
