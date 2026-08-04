import { useState } from 'react';
import { ScanLine, X } from 'lucide-react';
import { ProfileQrHost, QrScanApprove } from '../pages/QrAuth';

export default function QrModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<'scan' | 'show'>('scan');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-4xl border border-[color:var(--border)] bg-[color:var(--card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[color:var(--border)] px-5 py-3">
          <h3 className="font-mono text-sm font-semibold text-[color:var(--foreground)]">Device QR login</h3>
          <button onClick={onClose} className="p-1 text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] hover:text-[color:var(--foreground)]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex gap-1 border-b border-[color:var(--border)] px-5 pt-3">
          <button
            type="button"
            onClick={() => setTab('scan')}
            className={`inline-flex items-center gap-1.5 rounded-t-lg px-4 py-2 text-xs font-mono ${tab === 'scan' ? 'border-b-2 border-[color:var(--primary)] text-[color:var(--foreground)]' : 'text-[color:var(--muted-foreground)]'}`}
          >
            <ScanLine className="h-3.5 w-3.5" />
            Scan QR from PC
          </button>
          <button
            type="button"
            onClick={() => setTab('show')}
            className={`inline-flex items-center gap-1.5 rounded-t-lg px-4 py-2 text-xs font-mono ${tab === 'show' ? 'border-b-2 border-[color:var(--primary)] text-[color:var(--foreground)]' : 'text-[color:var(--muted-foreground)]'}`}
          >
            Show login QR
          </button>
        </div>
        <div className="max-h-[85vh] overflow-y-auto p-6">
          {tab === 'scan' ? <QrScanApprove /> : <ProfileQrHost />}
        </div>
      </div>
    </div>
  );
}
