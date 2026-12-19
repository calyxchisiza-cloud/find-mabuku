import { useState } from "react";
import { Archive, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/library/ConfirmDialog";
import { trpc } from "@/lib/trpc";

export type ManagedKind = "resource" | "paper" | "listing" | "bookSubmission";

type PendingAction = "archive" | "restore" | "delete" | null;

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
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const refresh = async () => {
    await Promise.all([
      utils.publishers.managed.invalidate(),
      utils.publishers.managed.refetch(),
      utils.publishers.progress.invalidate(),
      utils.submissions.mine.invalidate(),
      utils.resources.list.invalidate(),
      utils.papers.list.invalidate(),
      utils.marketplace.list.invalidate(),
    ]);
    onChanged?.();
  };
  const patchShelf = (updater: (item: NonNullable<ReturnType<typeof utils.publishers.managed.getData>>[number]) => NonNullable<ReturnType<typeof utils.publishers.managed.getData>>[number] | null) => {
    utils.publishers.managed.setData(undefined, (current) => {
      if (!current) return current;
      return current.flatMap((item) => {
        if (item.kind !== kind || item.id !== id) return [item];
        const next = updater(item);
        return next ? [next] : [];
      });
    });
  };
  const archive = trpc.publishers.archive.useMutation({
    onMutate: async () => {
      await utils.publishers.managed.cancel();
      const previous = utils.publishers.managed.getData();
      patchShelf((item) => ({ ...item, archived: true, live: false, status: "archived" }));
      return { previous };
    },
    onSuccess: () => { toast.success("Archived. Learners can no longer see it."); void refresh(); },
    onError: (error, _input, context) => {
      if (context?.previous) utils.publishers.managed.setData(undefined, context.previous);
      toast.error(error.message);
    },
  });
  const restore = trpc.publishers.restore.useMutation({
    onMutate: async () => {
      await utils.publishers.managed.cancel();
      const previous = utils.publishers.managed.getData();
      patchShelf((item) => ({ ...item, archived: false, live: true, status: "published" }));
      return { previous };
    },
    onSuccess: () => { toast.success("Restored to the library."); void refresh(); },
    onError: (error, _input, context) => {
      if (context?.previous) utils.publishers.managed.setData(undefined, context.previous);
      toast.error(error.message);
    },
  });
  const remove = trpc.publishers.remove.useMutation({
    onMutate: async () => {
      await utils.publishers.managed.cancel();
      const previous = utils.publishers.managed.getData();
      patchShelf(() => null);
      return { previous };
    },
    onSuccess: (result) => {
      toast.success(result.deleted ? "Deleted." : result.message ?? "Archived.");
      void refresh();
    },
    onError: (error, _input, context) => {
      if (context?.previous) utils.publishers.managed.setData(undefined, context.previous);
      toast.error(error.message);
    },
  });
  const busy = archive.isPending || restore.isPending || remove.isPending;
  const restoreKind = kind === "bookSubmission" ? null : kind;

  const runPending = () => {
    const done = { onSettled: () => setPendingAction(null) };
    if (pendingAction === "archive") archive.mutate({ kind, id }, done);
    if (pendingAction === "restore" && restoreKind) restore.mutate({ kind: restoreKind, id }, done);
    if (pendingAction === "delete") remove.mutate({ kind, id }, done);
  };

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {archived && restoreKind ? (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setPendingAction("restore")}>
          {restore.isPending ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} Restore
        </Button>
      ) : canArchive ? (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setPendingAction("archive")}>
          {archive.isPending ? <Loader2 size={14} className="animate-spin" /> : <Archive size={14} />} Archive
        </Button>
      ) : null}
      <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setPendingAction("delete")}>
        {remove.isPending ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Delete
      </Button>
      <ConfirmDialog
        open={pendingAction !== null}
        title={pendingAction === "delete" ? "Delete this book?" : pendingAction === "archive" ? "Archive this book?" : "Restore this book?"}
        description={
          pendingAction === "delete"
            ? "This removes it from your shelf. This cannot be undone."
            : pendingAction === "archive"
              ? "Learners will no longer see it. You can restore it later from your dashboard."
              : "This puts the book back on the public shelf."
        }
        confirmLabel={pendingAction === "delete" ? "Yes, delete" : pendingAction === "archive" ? "Yes, archive" : "Yes, restore"}
        danger={pendingAction === "delete"}
        pending={busy}
        onConfirm={runPending}
        onClose={() => { if (!busy) setPendingAction(null); }}
      />
    </div>
  );
}
