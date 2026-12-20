import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ModalShell } from "@/components/library/ModalShell";

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Yes, continue",
  cancelLabel = "Cancel",
  danger,
  pending,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <ModalShell onClose={onClose} labelledBy="confirm-dialog-title" maxWidth="max-w-md">
      <h2 id="confirm-dialog-title" className="font-display text-xl font-semibold text-ink">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-muted">{description}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={pending} className="rounded-xl">{cancelLabel}</Button>
        <Button
          type="button"
          onClick={onConfirm}
          disabled={pending}
          className={danger ? "rounded-xl bg-red-600 text-white hover:bg-red-700" : "rounded-xl bg-green text-white hover:bg-green/90"}
        >
          {pending ? <Loader2 size={15} className="animate-spin" /> : null}
          {confirmLabel}
        </Button>
      </div>
    </ModalShell>
  );
}
