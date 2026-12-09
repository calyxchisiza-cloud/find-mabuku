import { Star } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Stars } from "@/components/library/Stars";
import { trpc } from "@/lib/trpc";

const RATING_WORDS = ["", "Not good", "Could be better", "Good", "Very good", "Excellent"];

export function RatingCard({ itemTitle }: { itemTitle?: string }) {
  const utils = trpc.useUtils();
  const mine = trpc.ratings.mine.useQuery(undefined, { retry: false });
  const [stars, setStars] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [displayName, setDisplayName] = useState("");
  const [message, setMessage] = useState("");

  const submit = trpc.ratings.submit.useMutation({
    onSuccess: () => {
      toast.success("Thank you — your rating is live.");
      void utils.ratings.mine.invalidate();
      void utils.ratings.summary.invalidate();
      void utils.admin.ratings.list.invalidate();
    },
    onError: (error) => {
      toast.error(error.message);
      void utils.ratings.mine.invalidate();
    },
  });

  if (mine.isLoading) {
    return <div className="mt-10 h-40 animate-pulse rounded-3xl border border-border bg-cream/50" aria-hidden="true" />;
  }

  const existing = mine.data;
  if (existing) {
    return (
      <section className="mt-10 rounded-3xl border border-border bg-cream/60 p-6 sm:p-8">
        <p className="eyebrow">Your rating</p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Stars value={existing.stars} size={22} />
          <span className="font-display text-xl font-semibold text-ink">{existing.stars} out of 5</span>
        </div>
        {existing.message && <p className="mt-3 max-w-2xl text-sm leading-6 text-ink/75">“{existing.message}”</p>}
        <p className="mt-3 max-w-2xl text-xs leading-5 text-muted">Thank you — you have already rated Mabuku from this device or account. One rating per device and per account keeps the score honest.</p>
      </section>
    );
  }

  const active = hovered || stars;
  return (
    <section className="mt-10 rounded-3xl border border-border bg-cream/60 p-6 sm:p-8">
      <p className="eyebrow">Rate Mabuku</p>
      <h2 className="mt-2 font-display text-2xl font-semibold text-ink">How was your reading?</h2>
      <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
        {itemTitle ? `You just opened “${itemTitle}”.` : "You have just used the library."} Leave a rating so other learners know what to expect. One rating per device and per account — your email is never shown.
      </p>

      <form
        className="mt-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!stars) return;
          submit.mutate({ stars, message: message.trim() || undefined, displayName: displayName.trim() || undefined });
        }}
      >
        <div role="radiogroup" aria-label="Star rating" className="flex flex-wrap items-center gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={stars === value}
              aria-label={`${value} star${value === 1 ? "" : "s"}`}
              onMouseEnter={() => setHovered(value)}
              onMouseLeave={() => setHovered(0)}
              onFocus={() => setHovered(value)}
              onBlur={() => setHovered(0)}
              onClick={() => setStars(value)}
              className="rounded-full p-1 transition hover:scale-110 focus:outline-none focus-visible:ring-4 focus-visible:ring-green/20"
            >
              <Star size={32} className={value <= active ? "fill-yellow text-yellow" : "text-ink/20"} />
            </button>
          ))}
          <span className="ml-2 text-sm font-semibold text-ink">{active ? RATING_WORDS[active] : "Tap a star"}</span>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="field-label">
            Your name <span className="font-normal text-muted">(optional, shown publicly)</span>
            <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={60} placeholder="e.g. Chisomo" autoComplete="name" />
          </label>
          <div className="sm:col-span-2">
            <label className="field-label">
              Comment <span className="font-normal text-muted">(optional)</span>
              <textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={500} rows={3} placeholder="What helped you? What should improve?" />
            </label>
            <p className="mt-1 text-right text-[11px] text-muted">{message.length}/500</p>
          </div>
        </div>

        <Button type="submit" className="mt-2 h-11 rounded-lg bg-green px-6 text-white hover:bg-ink" disabled={!stars || submit.isPending}>
          {submit.isPending ? "Submitting…" : "Submit rating"}
        </Button>
      </form>
    </section>
  );
}
