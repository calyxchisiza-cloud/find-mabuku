import { useState } from "react";
import { Loader2, MessageSquareQuote, RefreshCw, Star, Trash2, UserCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/library/ConfirmDialog";
import { Stars } from "@/components/library/Stars";
import { trpc } from "@/lib/trpc";

function formatMoment(value: Date | string) {
  return new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function RatingsPanel() {
  const utils = trpc.useUtils();
  const ratings = trpc.admin.ratings.list.useQuery(undefined, { retry: false, refetchOnWindowFocus: true });
  const [pendingId, setPendingId] = useState<number | null>(null);
  const remove = trpc.admin.ratings.remove.useMutation({
    onMutate: async ({ id }) => {
      await utils.admin.ratings.list.cancel();
      const previous = utils.admin.ratings.list.getData();
      utils.admin.ratings.list.setData(undefined, (current) => current ? { ...current, items: current.items.filter((row) => row.id !== id) } : current);
      return { previous };
    },
    onSuccess: () => {
      toast.success("Rating removed from the public page");
      void ratings.refetch();
      void utils.ratings.summary.invalidate();
    },
    onError: (error, _input, context) => {
      if (context?.previous) utils.admin.ratings.list.setData(undefined, context.previous);
      toast.error(error.message);
    },
  });

  const summary = ratings.data?.summary;
  const items = ratings.data?.items ?? [];
  const max = Math.max(1, ...(summary?.distribution ?? []).map((row) => row.count));

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="app-kpi"><span className="app-kpi-icon"><Star size={18} /></span><div><p className="app-kpi-value">{summary && summary.count ? summary.average.toFixed(1) : "—"}</p><p className="app-kpi-label">Average rating</p><p className="app-kpi-hint">out of 5 stars</p></div></div>
        <div className="app-kpi"><span className="app-kpi-icon"><MessageSquareQuote size={18} /></span><div><p className="app-kpi-value">{summary?.count ?? 0}</p><p className="app-kpi-label">Ratings received</p><p className="app-kpi-hint">{items.filter((row) => row.message).length} with a comment</p></div></div>
        <div className="app-kpi"><span className="app-kpi-icon"><UserCheck size={18} /></span><div><p className="app-kpi-value">{ratings.data?.accounts ?? 0}</p><p className="app-kpi-label">From accounts</p><p className="app-kpi-hint">one rating per account</p></div></div>
        <div className="app-kpi"><span className="app-kpi-icon"><UserRound size={18} /></span><div><p className="app-kpi-value">{ratings.data?.guests ?? 0}</p><p className="app-kpi-label">From guests</p><p className="app-kpi-hint">one rating per device</p></div></div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[.8fr_1.6fr]">
        <section className="app-panel">
          <div className="flex items-center justify-between gap-2">
            <p className="app-panel-title">Star breakdown</p>
            <Button size="sm" variant="ghost" onClick={() => void ratings.refetch()} disabled={ratings.isFetching} aria-label="Refresh ratings">
              {ratings.isFetching ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            </Button>
          </div>
          {ratings.isLoading ? (
            <div className="flex h-40 items-center justify-center text-muted"><Loader2 className="animate-spin" /></div>
          ) : (
            <>
              <div className="mt-4 flex items-end gap-3">
                <p className="font-display text-4xl font-semibold leading-none text-ink">{summary && summary.count ? summary.average.toFixed(1) : "—"}</p>
                <div className="pb-1"><Stars value={summary?.average ?? 0} size={16} /><p className="mt-1 text-xs text-muted">{summary?.count ?? 0} rating{(summary?.count ?? 0) === 1 ? "" : "s"}</p></div>
              </div>
              <div className="mt-5 space-y-2">
                {(summary?.distribution ?? []).map((row) => (
                  <div key={row.stars} className="flex items-center gap-3 text-xs">
                    <span className="w-8 shrink-0 font-semibold text-muted">{row.stars} star</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-paper"><span className="block h-full rounded-full bg-yellow" style={{ width: `${Math.round((row.count / max) * 100)}%` }} /></span>
                    <span className="w-8 text-right font-semibold text-muted">{row.count}</span>
                  </div>
                ))}
              </div>
              <p className="mt-5 rounded-xl bg-paper/70 px-3 py-2.5 text-xs leading-5 text-muted">Removing a rating takes it off the public page. The same device or account can rate again after its old rating is deleted.</p>
            </>
          )}
        </section>

        <section className="app-panel overflow-x-auto p-0">
          <div className="flex items-center justify-between gap-2 px-5 pt-4">
            <p className="app-panel-title">All ratings</p>
            <span className="text-xs text-muted">newest first</span>
          </div>
          <table className="app-table mt-2">
            <thead><tr><th>Rating</th><th>Person</th><th>Comment</th><th>Device</th><th>When</th><th className="text-right">Action</th></tr></thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id}>
                  <td><Stars value={row.stars} size={13} /><p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-muted">{row.stars}/5</p></td>
                  <td>
                    <p className="font-semibold text-ink">{row.displayName ?? row.accountName ?? (row.accountId ? `Account #${row.accountId}` : "Guest learner")}</p>
                    <p className="text-xs text-muted">{row.accountEmail ?? (row.accountId ? "Account" : "Guest device")}</p>
                  </td>
                  <td className="max-w-[260px]"><p className="text-sm leading-5 text-ink/80">{row.message ?? <span className="text-muted">No comment</span>}</p></td>
                  <td><p className="text-xs font-semibold text-ink">{row.deviceLabel ?? "Unknown device"}</p><p className="break-all font-mono text-[10px] text-muted">{row.deviceId}</p></td>
                  <td className="whitespace-nowrap text-xs text-muted">{formatMoment(row.createdAt)}</td>
                  <td><div className="flex justify-end"><Button size="sm" variant="ghost" disabled={remove.isPending} onClick={() => setPendingId(row.id)} aria-label={`Remove rating ${row.id}`}><Trash2 size={14} className="text-red-600" /></Button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!ratings.isLoading && items.length === 0 && <p className="px-5 py-10 text-center text-sm text-muted">No ratings yet. Learners see the rating card after reading any hosted book or paper.</p>}
        </section>
      </div>
      <ConfirmDialog
        open={pendingId !== null}
        title="Remove this rating?"
        description="This takes the stars and comment off the public page."
        confirmLabel="Yes, remove"
        danger
        pending={remove.isPending}
        onConfirm={() => {
          if (pendingId !== null) remove.mutate({ id: pendingId }, { onSettled: () => setPendingId(null) });
        }}
        onClose={() => { if (!remove.isPending) setPendingId(null); }}
      />
    </div>
  );
}
