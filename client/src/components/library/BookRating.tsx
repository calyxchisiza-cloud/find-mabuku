import { useState } from "react";
import { Loader2, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Stars } from "@/components/library/Stars";
import { trpc } from "@/lib/trpc";

const RATING_WORDS = ["", "Not good", "Could be better", "Good", "Very good", "Excellent"];

export function BookRating({ itemType, itemId, itemTitle }: { itemType: "paper" | "resource"; itemId: number; itemTitle: string }) {
  const utils = trpc.useUtils();
  const summary = trpc.bookRatings.summary.useQuery({ itemType, itemId }, { retry: false });
  const mine = trpc.bookRatings.mine.useQuery({ itemType, itemId }, { retry: false });
  const [stars, setStars] = useState(0);
  const [hovered, setHovered] = useState(0);
  const submit = trpc.bookRatings.submit.useMutation({
    onSuccess: () => {
      toast.success("Thank you — your rating for this book is saved.");
      void utils.bookRatings.summary.invalidate({ itemType, itemId });
      void utils.bookRatings.mine.invalidate({ itemType, itemId });
    },
    onError: (error) => toast.error(error.message),
  });
  const current = stars || mine.data?.stars || 0;
  const shown = hovered || current;

  return (
    <section className="mt-10 rounded-3xl border border-border bg-cream/60 p-6 sm:p-8">
      <p className="eyebrow">Rate this book</p>
      <h2 className="mt-2 font-display text-2xl font-semibold text-ink">How good is {itemTitle}?</h2>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Stars value={summary.data?.average ?? 0} size={18} />
        <p className="text-sm text-muted">
          {summary.data?.count ? `${summary.data.average.toFixed(1)} out of 5 · ${summary.data.count} rating${summary.data.count === 1 ? "" : "s"}` : "No ratings yet"}
        </p>
      </div>
      <div className="mt-4 flex items-center gap-1" onMouseLeave={() => setHovered(0)}>
        {[1, 2, 3, 4, 5].map((value) => (
          <button key={value} type="button" aria-label={`${value} star${value === 1 ? "" : "s"}`} onMouseEnter={() => setHovered(value)} onClick={() => setStars(value)} className="rounded-md p-1">
            <Star size={26} className={value <= shown ? "fill-yellow text-yellow" : "text-ink/20"} />
          </button>
        ))}
        {shown > 0 && <span className="ml-2 text-sm font-semibold text-ink">{RATING_WORDS[shown]}</span>}
      </div>
      <Button type="button" className="mt-4 bg-green text-white hover:bg-green/90" disabled={!current || submit.isPending} onClick={() => submit.mutate({ itemType, itemId, stars: current })}>
        {submit.isPending ? <Loader2 size={15} className="animate-spin" /> : null} {mine.data ? "Update rating" : "Save rating"}
      </Button>
    </section>
  );
}
