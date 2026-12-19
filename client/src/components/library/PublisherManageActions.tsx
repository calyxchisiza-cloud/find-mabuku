import { Archive, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";

export type ManagedKind = "resource" | "paper" | "listing" | "bookSubmission";

export function PublisherManageActions({
  kind,
  id,
  archived,
  canArchive,
  onChanged,
}: {
  kind: ManagedKind;
  id: number;
  archived?: boolean;
  canArchive?: boolean;
  onChanged?: () => void;
}) {
  const utils = trpc.useUtils();
  const refresh = async () => {
    await Promise.all([
      utils.publishers.managed.invalidate(),
      utils.publishers.managed.refetch(),
      utils.submissions.mine.invalidate(),
      utils.resources.list.invalidate(),
      utils.papers.list.invalidate(),
      utils.marketplace.list.invalidate(),
    ]);
    onChanged?.();
  };
  const archive = trpc.publishers.archive.useMutation({
    onSuccess: () => { toast.success("Archived. Learners can no longer see it."); void refresh(); },
    onError: (error) => toast.error(error.message),
  });
  const restore = trpc.publishers.restore.useMutation({
    onSuccess: () => { toast.success("Restored to the library."); void refresh(); },
    onError: (error) => toast.error(error.message),
  });
  const remove = trpc.publishers.remove.useMutation({
    onSuccess: (result) => {
      toast.success(result.deleted ? "Deleted." : result.message ?? "Archived.");
      void refresh();
    },
    onError: (error) => toast.error(error.message),
  });
  const busy = archive.isPending || restore.isPending || remove.isPending;
  const restoreKind = kind === "bookSubmission" ? null : kind;

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {archived && restoreKind ? (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => restore.mutate({ kind: restoreKind, id })}>
          {restore.isPending ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} Restore
        </Button>
      ) : canArchive ? (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => archive.mutate({ kind, id })}>
          {archive.isPending ? <Loader2 size={14} className="animate-spin" /> : <Archive size={14} />} Archive
        </Button>
      ) : null}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={busy}
        onClick={() => {
          if (!window.confirm("Delete this book from your shelf? This cannot be undone.")) return;
          remove.mutate({ kind, id });
        }}
      >
        {remove.isPending ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Delete
      </Button>
    </div>
  );
}
