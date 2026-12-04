import type { ReactNode } from "react";

export function ModalShell({ children, onClose, labelledBy, maxWidth = "max-w-2xl" }: { children: ReactNode; onClose: () => void; labelledBy?: string; maxWidth?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="presentation" onMouseDown={onClose}>
      <div className={`modal-card max-h-[92vh] w-full overflow-y-auto ${maxWidth}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy} onMouseDown={(event) => event.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}
