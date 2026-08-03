import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onClick={onCancel}>
      <div
        className="w-full max-w-md border border-[color:var(--border)] bg-[color:var(--card)] p-6 shadow-2xl shadow-black/40"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <span
              className={`grid h-10 w-10 place-items-center ${
                danger ? 'bg-[color:var(--loss)]/15 text-[color:var(--loss)]' : 'bg-[color:var(--primary)]/15 text-[color:var(--primary)]'
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </span>
            <h2 className="text-lg font-semibold text-[color:var(--foreground)]">{title}</h2>
          </div>
          <button onClick={onCancel} className="p-1 text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] hover:text-[color:var(--foreground)]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mb-6 text-sm leading-relaxed text-[color:var(--muted-foreground)]">{message}</p>
        <div className="flex justify-end gap-3">
          <button
            onClick={onCancel}
            className="border border-[color:var(--border)] px-4 py-2 text-sm font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            className={`px-4 py-2 text-sm font-mono text-white ${
              danger ? 'bg-[color:var(--loss)] hover:opacity-90' : 'bg-[color:var(--primary)] hover:opacity-90'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}