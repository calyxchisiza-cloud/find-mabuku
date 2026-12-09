import { ArrowRight } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Stars } from "@/components/library/Stars";
import { trpc } from "@/lib/trpc";

function shortDate(value: Date | string) {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// Public social proof. Hidden until the first rating lands, so the landing page
// never shows an empty testimonial band.
export function RatingShowcase() {
  const { data, isLoading } = trpc.ratings.summary.useQuery(undefined, { staleTime: 60_000 });
  if (isLoading || !data || data.count === 0) return null;

  const max = Math.max(1, ...data.distribution.map((row) => row.count));
  const withComments = data.recent.filter((row) => row.message);
  const cards = (withComments.length ? withComments : data.recent).slice(0, 4);

  return (
    <section className="border-y border-border/60 bg-cream/70 py-16 sm:py-20">
      <div className="container">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="eyebrow">Learner ratings</p>
            <h2 className="section-title mt-2">Rated by the people who use it.</h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-ink/60">Ratings come from readers after they use the library. One rating per device and per account keeps the score honest.</p>
          </div>
          <Button asChild variant="outline" className="h-10 rounded-lg border-ink/20"><Link href="/library">Read and rate a book <ArrowRight size={15} /></Link></Button>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-[.85fr_1.4fr]">
          <div className="rounded-3xl border border-border bg-white p-7">
            <div className="flex items-end gap-3">
              <p className="font-display text-5xl font-semibold leading-none text-ink">{data.average.toFixed(1)}</p>
              <span className="pb-1 text-sm font-semibold text-muted">out of 5</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Stars value={data.average} size={18} />
              <span className="text-sm text-muted">{data.count} rating{data.count === 1 ? "" : "s"}</span>
            </div>
            <div className="mt-6 space-y-2">
              {data.distribution.map((row) => (
                <div key={row.stars} className="flex items-center gap-3 text-xs">
                  <span className="w-8 shrink-0 font-semibold text-muted">{row.stars} star</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-paper">
                    <span className="block h-full rounded-full bg-yellow" style={{ width: `${Math.round((row.count / max) * 100)}%` }} />
                  </span>
                  <span className="w-8 text-right font-semibold text-muted">{row.count}</span>
                </div>
              ))}
            </div>
            <p className="mt-5 text-xs leading-5 text-muted">Star scores are public. Email addresses and account details are never shown.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {cards.map((entry) => (
              <figure key={entry.id} className="flex flex-col rounded-2xl border border-border bg-white p-5">
                <Stars value={entry.stars} size={14} />
                {entry.message ? (
                  <blockquote className="mt-3 flex-1 text-sm leading-6 text-ink/80">“{entry.message}”</blockquote>
                ) : (
                  <p className="mt-3 flex-1 text-sm text-muted">Rated {entry.stars} out of 5.</p>
                )}
                <figcaption className="mt-4 text-xs font-semibold text-ink">{entry.name}<span className="font-normal text-muted"> · {shortDate(entry.createdAt)}</span></figcaption>
              </figure>
            ))}
            {cards.length === 0 && (
              <div className="flex flex-col justify-center rounded-2xl border border-dashed border-border bg-white/60 p-6 sm:col-span-2">
                <p className="font-display text-lg font-semibold text-ink">The first comments will appear here.</p>
                <p className="mt-2 text-sm leading-6 text-muted">Read any book or past paper, then leave a star rating at the bottom of the reader. Comments are optional.</p>
                <Button asChild variant="outline" className="mt-4 h-10 w-fit rounded-lg border-ink/20"><Link href="/library">Open the library <ArrowRight size={15} /></Link></Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
