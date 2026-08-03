import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Search, X } from 'lucide-react';

interface SearchEntry {
  label: string;
  hint?: string;
  to: string;
  keywords: string;
}

const entries: SearchEntry[] = [
  { label: 'Dashboard', hint: 'Live metrics & equity curve', to: '/dashboard', keywords: 'home overview metrics pnl equity balance dashboard' },
  { label: 'Connections', hint: 'MT5 terminals & API keys', to: '/connections', keywords: 'mt5 terminal connection api key id rotate revoke connect' },
  { label: 'Analytics', hint: 'Deep performance insights', to: '/analytics', keywords: 'stats analytics charts win rate drawdown symbols risk' },
  { label: 'Alerts & notifications', hint: 'In-app alert history', to: '/notifications', keywords: 'alerts notifications bell trades closed margin drawdown' },
  { label: 'Settings', hint: 'Profile, thresholds, channels', to: '/settings', keywords: 'settings profile preferences thresholds quiet hours email telegram' },
  { label: 'Help center', hint: 'Guides, troubleshooting, FAQ', to: '/help', keywords: 'help support guide article troubleshooting faq howto' },
  { label: 'Contact us', hint: 'Get in touch with the team', to: '/contact', keywords: 'contact email support help message reach' },
  // Help articles
  { label: 'Help: Create an MT5 connection', hint: 'Getting started', to: '/help', keywords: 'connect mt5 connection create api key first step' },
  { label: 'Help: Sync history on EA start', hint: 'Getting started', to: '/help', keywords: 'sync history startup launch idempotent duplicate' },
  { label: 'Help: Understand your win rate', hint: 'Analytics', to: '/help', keywords: 'win rate analytics pnl profit factor expectancy' },
  { label: 'Help: Set up desktop notifications', hint: 'Notifications', to: '/help', keywords: 'desktop notification browser permission push alert' },
  { label: 'Help: Configure alert thresholds', hint: 'Settings', to: '/help', keywords: 'daily loss limit equity drop margin warning threshold' },
  { label: 'Help: Rotate a compromised key', hint: 'Connections', to: '/help', keywords: 'rotate key compromised stolen security revoke' },
  { label: 'Help: Explain drawdown & recovery', hint: 'Analytics', to: '/help', keywords: 'drawdown recovery factor max drawdown equity curve' },
  { label: 'Help: MT5 WebRequest not allowed', hint: 'Troubleshooting', to: '/help', keywords: 'webrequest 4014 whitelist url options allow expert advisors' },
  { label: 'Help: No deals appearing', hint: 'Troubleshooting', to: '/help', keywords: 'no deals empty dashboard syncing not working' },
];

export default function SearchDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries.slice(0, 6);
    return entries
      .filter((e) => (e.label + ' ' + e.hint + ' ' + e.keywords).toLowerCase().includes(q))
      .slice(0, 8);
  }, [query]);

  if (!open) return null;

  const go = (to: string) => {
    onClose();
    if (to.startsWith('/')) navigate(to);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/60 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden border border-[color:var(--border)] bg-[color:var(--card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[color:var(--border)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[color:var(--muted-foreground)]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, guides, settings…"
            className="w-full bg-transparent text-sm text-[color:var(--foreground)] outline-none placeholder:text-[color:var(--muted-foreground)]"
          />
          <button onClick={onClose} className="p-1 text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[50vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-[color:var(--muted-foreground)]">
              No results for “{query}”. Try “connections”, “drawdown”, or “notifications”.
            </div>
          ) : (
            results.map((r) => (
              <button
                key={r.label}
                onClick={() => go(r.to)}
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-[color:var(--secondary)]"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center border border-[color:var(--primary)]/30 bg-[color:var(--primary)]/10 text-[color:var(--primary)]">
                  <FileText className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-[color:var(--foreground)]">
                    {r.label}
                  </span>
                  {r.hint && (
                    <span className="block truncate text-xs text-[color:var(--muted-foreground)]">{r.hint}</span>
                  )}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center gap-4 border-t border-[color:var(--border)] px-4 py-2.5 text-[11px] font-mono text-[color:var(--muted-foreground)]">
          <span><kbd className="border border-[color:var(--border)] px-1.5">↵</kbd> open</span>
          <span><kbd className="border border-[color:var(--border)] px-1.5">esc</kbd> close</span>
          <span className="ml-auto hidden sm:inline">⌘K anywhere</span>
        </div>
      </div>
    </div>
  );
}

/** Hook: wire Cmd/Ctrl+K globally */
export function useSearchShortcut(onOpen: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onOpen]);
}