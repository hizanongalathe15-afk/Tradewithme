import { X } from 'lucide-react';
import { ProfileQrHost } from '../pages/QrAuth';

export default function QrModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-4xl border border-[color:var(--border)] bg-[color:var(--card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[color:var(--border)] px-5 py-3">
          <h3 className="font-mono text-sm font-semibold text-[color:var(--foreground)]">Device login QR</h3>
          <button onClick={onClose} className="p-1 text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] hover:text-[color:var(--foreground)]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[85vh] overflow-y-auto p-6">
          <ProfileQrHost />
        </div>
      </div>
    </div>
  );
}
