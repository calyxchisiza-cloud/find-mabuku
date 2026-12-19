import { useState } from "react";
import { Loader2, MessageCircle } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { PublisherAvatar } from "@/components/library/PublisherAvatar";
import { trpc } from "@/lib/trpc";

export function BookComments({ itemType, itemId }: { itemType: "paper" | "resource"; itemId: number }) {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const comments = trpc.comments.list.useQuery({ itemType, itemId }, { retry: false });
  const [message, setMessage] = useState("");
  const [displayName, setDisplayName] = useState("");
  const add = trpc.comments.add.useMutation({
    onSuccess: () => {
      setMessage("");
      toast.success("Comment posted");
      void utils.comments.list.invalidate({ itemType, itemId });
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <section className="mt-10 rounded-3xl border border-border bg-white p-6 sm:p-8">
      <p className="eyebrow">Comments</p>
      <h2 className="mt-2 font-display text-2xl font-semibold text-ink">What do you think of this book?</h2>
      <p className="mt-2 max-w-xl text-sm leading-6 text-muted">Say if it helped, what was clear, or what could be better. Your email is never shown.</p>

      <form
        className="mt-5 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (message.trim().length < 3) return;
          add.mutate({ itemType, itemId, message: message.trim(), displayName: displayName.trim() || undefined });
        }}
      >
        {!user && (
          <label className="field-label">Your name <span className="font-normal text-muted">(optional)</span>
            <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={60} placeholder="e.g. Chisomo" />
          </label>
        )}
        <label className="field-label">Comment
          <textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={800} rows={3} placeholder="This book is good because..." />
        </label>
        <Button type="submit" disabled={add.isPending || message.trim().length < 3} className="bg-green text-white hover:bg-green/90">
          {add.isPending ? <Loader2 size={15} className="animate-spin" /> : <MessageCircle size={15} />} Post comment
        </Button>
      </form>

      <div className="mt-6 space-y-4">
        {(comments.data ?? []).map((comment) => (
          <article key={comment.id} className="flex gap-3 border-t border-border pt-4">
            <PublisherAvatar name={comment.name} src={comment.avatarUrl} size="sm" />
            <div>
              <p className="text-sm font-semibold text-ink">{comment.name}</p>
              <p className="mt-1 text-sm leading-6 text-ink/80">{comment.message}</p>
              <p className="mt-1 text-xs text-muted">{new Date(comment.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
            </div>
          </article>
        ))}
        {!comments.isLoading && (comments.data?.length ?? 0) === 0 && <p className="text-sm text-muted">No comments yet. Be the first to say how this book helped.</p>}
      </div>
      {!user && <p className="mt-4 text-xs text-muted"><Link href="/signin" className="font-semibold text-green">Sign in</Link> to comment with your account name and picture.</p>}
    </section>
  );
}
