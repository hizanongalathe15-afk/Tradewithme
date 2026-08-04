import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Filter,
  Link2,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import api from '../lib/api';
import type { Deal } from '../lib/types';
import ConfirmDialog from '../components/ConfirmDialog';
import { formatWithTimezone } from '../lib/timezone';

const money = (value = 0) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value);
const fmtDollar = (n: number) => `${n >= 0 ? '+' : ''}${money(Math.abs(n))}`;
const dateTime = (time: number, timezone?: string | null) =>
  formatWithTimezone(time * 1000, { dateStyle: 'medium', timeStyle: 'medium' }, timezone);

type SideFilter = 'ALL' | 'BUY' | 'SELL';
type EntryFilter = 'ALL' | 'IN' | 'OUT' | 'INOUT' | 'OUT_BY';
type PnlFilter = 'ALL' | 'WIN' | 'LOSS';
type PeriodFilter = 'ALL' | 'DAY' | 'WEEK' | 'MONTH';

function toCsv(rows: Deal[]): string {
  const cols = ['id', 'ticket', 'time', 'symbol', 'type', 'entry', 'volume', 'price', 'profit', 'swap', 'commission', 'reason', 'comment', 'magic', 'position_id'];
  const lines = [cols.join(',')];
  for (const r of rows) {
    lines.push(
      cols
        .map((c) => {
          const raw = (r as unknown as Record<string, unknown>)[c];
          const v = raw === null || raw === undefined ? '' : String(raw).replace(/"/g, '""');
          return /[,"\n]/.test(v) ? `"${v}"` : v;
        })
        .join(',')
    );
  }
  return lines.join('\n');
}

function downloadCsv(rows: Deal[], filename = 'tradelog_activity.csv') {
  const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Try to share via the Web Share API (WhatsApp, Telegram, etc.), fall back to clipboard. */
async function shareUrl(url: string, title: string): Promise<'shared' | 'copied'> {
  if (typeof navigator !== 'undefined' && 'share' in navigator) {
    try {
      await navigator.share({ title, url });
      return 'shared';
    } catch {
      // user cancelled or share failed — fall through to clipboard
    }
  }
  await navigator.clipboard.writeText(url);
  return 'copied';
}

export default function Activity() {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [profileTimezone, setProfileTimezone] = useState<string | null>(null);

  // Search & filters
  const [search, setSearch] = useState('');
  const [side, setSide] = useState<SideFilter>('ALL');
  const [entry, setEntry] = useState<EntryFilter>('ALL');
  const [pnl, setPnl] = useState<PnlFilter>('ALL');
  const [period, setPeriod] = useState<PeriodFilter>('ALL');
  const [showFilters, setShowFilters] = useState(false);

  // Selection
  const [selected, setSelected] = useState<Set<number>>(new Set());

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [total, setTotal] = useState(0);

  // Share
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [shareEnabled, setShareEnabled] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  // Comment editor
  const [commentDeal, setCommentDeal] = useState<Deal | null>(null);
  const [commentText, setCommentText] = useState('');
  const [commentSaving, setCommentSaving] = useState(false);
  const [commentSaved, setCommentSaved] = useState(false);

  // Dialogs
  const [confirmMarkAll, setConfirmMarkAll] = useState(false);
  const [confirmDeleteSelected, setConfirmDeleteSelected] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [confirmRevokeShare, setConfirmRevokeShare] = useState(false);
  const [confirmDeleteComment, setConfirmDeleteComment] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const [dealsData, shareData, me] = await Promise.allSettled([
        api.deals({ from: 0, to: 9999999999 }),
        api.getShare(),
        api.me(),
      ]);
      if (dealsData.status === 'fulfilled') {
        setDeals(dealsData.value);
        setTotal(dealsData.value.length);
      }
      if (shareData.status === 'fulfilled') {
        setShareToken(shareData.value.shareToken);
        setShareEnabled(shareData.value.shareEnabled);
      }
      if (me.status === 'fulfilled' && me.value.profile?.timezone) {
        setProfileTimezone(me.value.profile.timezone);
      }
      setError(null);
      setLastRefresh(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load activity');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = window.setInterval(() => load(true), 10000);
    return () => window.clearInterval(id);
  }, [load]);

  // Filter + search locally for instant UX (we already loaded all deals)
  const filtered = useMemo(() => {
    let rows = deals;
    const q = search.trim().toLowerCase();
    if (q) {
      rows = rows.filter(
        (d) =>
          String(d.symbol || '').toLowerCase().includes(q) ||
          String(d.ticket || '').toLowerCase().includes(q) ||
          String(d.comment || '').toLowerCase().includes(q) ||
          String(d.type || '').toLowerCase().includes(q) ||
          String(d.reason || '').toLowerCase().includes(q)
      );
    }
    if (side === 'BUY') rows = rows.filter((d) => d.type?.startsWith('BUY'));
    if (side === 'SELL') rows = rows.filter((d) => d.type?.startsWith('SELL'));
    if (entry !== 'ALL') rows = rows.filter((d) => d.entry === entry);
    if (pnl !== 'ALL') {
      rows = rows.filter((d) => {
        const net = (d.profit || 0) + (d.commission || 0) + (d.swap || 0);
        return pnl === 'WIN' ? net >= 0 : net < 0;
      });
    }
    if (period !== 'ALL') {
      const now = Date.now() / 1000;
      const cutoff = period === 'DAY' ? now - 86400 : period === 'WEEK' ? now - 604800 : now - 2592000;
      rows = rows.filter((d) => d.time >= cutoff);
    }
    return rows;
  }, [deals, search, side, entry, pnl, period]);

  // Paginate filtered rows
  const totalFiltered = filtered.length;
  const pageCount = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize]
  );

  useEffect(() => {
    if (safePage !== page) setPage(safePage);
  }, [safePage, page]);

  // Derived stats
  const unreadCount = useMemo(() => deals.filter((d) => !d.read).length, [deals]);
  const netTotal = useMemo(
    () => deals.reduce((sum, d) => sum + (d.profit || 0) + (d.commission || 0) + (d.swap || 0), 0),
    [deals]
  );
  const selectedCount = selected.size;

  async function markAllRead() {
    setConfirmMarkAll(false);
    setBusy(true);
    try {
      await api.markDealsRead();
      setDeals((prev) => prev.map((d) => ({ ...d, read: true })));
      setSelected(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark deals as read');
    } finally {
      setBusy(false);
    }
  }

  async function markSelectedRead() {
    const ids = Array.from(selected).filter((n) => Number.isFinite(n));
    if (!ids.length) return;
    setBusy(true);
    try {
      await api.markDealsRead(ids);
      setDeals((prev) => prev.map((d) => (selected.has(Number(d.id)) ? { ...d, read: true } : d)));
      setSelected(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark deals as read');
    } finally {
      setBusy(false);
    }
  }

  async function deleteSelected() {
    setConfirmDeleteSelected(false);
    const ids = Array.from(selected).filter((n) => Number.isFinite(n));
    if (!ids.length) return;
    setBusy(true);
    try {
      await api.deleteDeals(ids);
      setDeals((prev) => prev.filter((d) => !selected.has(Number(d.id))));
      setSelected(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete deals');
    } finally {
      setBusy(false);
    }
  }

  async function deleteAll() {
    setConfirmDeleteAll(false);
    setBusy(true);
    try {
      await api.deleteDeals();
      setDeals([]);
      setSelected(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete all deals');
    } finally {
      setBusy(false);
    }
  }

  async function createShare() {
    setBusy(true);
    try {
      const share = await api.createShare();
      setShareToken(share.shareToken);
      setShareEnabled(true);
      const url = `${window.location.origin}/share/${share.shareToken}`;
      await shareUrl(url, 'TradeWithMe public share');
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create share link');
    } finally {
      setBusy(false);
    }
  }

  async function revokeShare() {
    setConfirmRevokeShare(false);
    setBusy(true);
    try {
      await api.revokeShare();
      setShareToken(null);
      setShareEnabled(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke share link');
    } finally {
      setBusy(false);
    }
  }

  async function handleShareLink() {
    if (!shareToken) return;
    const url = `${window.location.origin}/share/${shareToken}`;
    try {
      await shareUrl(url, 'TradeWithMe public share');
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  async function copyShareLink() {
    if (!shareToken) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/share/${shareToken}`);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  function exportCurrent() {
    downloadCsv(filtered, `tradelog_activity_${new Date().toISOString().slice(0, 10)}.csv`);
  }

  function exportSelected() {
    const rows = deals.filter((d) => selected.has(Number(d.id)));
    downloadCsv(rows.length ? rows : filtered);
  }

  function toggleAll() {
    if (selected.size === pageRows.length && pageRows.length > 0) {
      setSelected(new Set());
    } else {
      const ids = pageRows.map((d) => Number(d.id)).filter((n) => Number.isFinite(n));
      setSelected(new Set(ids));
    }
  }

  function toggleOne(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function openCommentEditor(deal: Deal) {
    setCommentDeal(deal);
    setCommentText(deal.comment || '');
    setCommentSaved(false);
  }

  async function saveComment() {
    if (!commentDeal) return;
    setCommentSaving(true);
    try {
      const comment = commentText.trim();
      await api.updateDealComment(commentDeal.id!, comment);
      setDeals((prev) => prev.map((d) => (Number(d.id) === Number(commentDeal.id) ? { ...d, comment } : d)));
      setCommentSaved(true);
      setTimeout(() => {
        setCommentDeal(null);
        setCommentText('');
        setCommentSaved(false);
      }, 800);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update comment');
    } finally {
      setCommentSaving(false);
    }
  }

  async function clearComment() {
    if (!commentDeal) return;
    setConfirmDeleteComment(false);
    setCommentSaving(true);
    try {
      await api.updateDealComment(commentDeal.id!, '');
      setDeals((prev) => prev.map((d) => (Number(d.id) === Number(commentDeal.id) ? { ...d, comment: '' } : d)));
      setCommentDeal(null);
      setCommentText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clear comment');
    } finally {
      setCommentSaving(false);
    }
  }

  const hasFilters = search || side !== 'ALL' || entry !== 'ALL' || pnl !== 'ALL' || period !== 'ALL';

  return (
    <div>
      {/* Header */}
      <header className="mb-7">
        <p className="mb-1 text-xs font-mono uppercase tracking-[.2em] text-[color:var(--primary)]">Trade log</p>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl text-[color:var(--foreground)]">Activity</h1>
            <p className="mt-2 text-sm text-[color:var(--muted-foreground)]">
              Every MT5 deal, in full detail — search, filter, select, mark read, delete, share and export.
            </p>
          </div>
          <div className="text-sm font-mono text-[color:var(--muted-foreground)]">
            Last refresh{' '}
            <span className="text-[color:var(--foreground)]">
              {lastRefresh ? formatWithTimezone(lastRefresh, { hour: '2-digit', minute: '2-digit', second: '2-digit' }, profileTimezone) : '—'}
            </span>
            <span className="ml-2 inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${refreshing ? 'bg-[color:var(--primary)] animate-pulse' : 'bg-[color:var(--profit)]'}`} />
              {refreshing ? 'Syncing' : 'Auto-sync on'}
            </span>
          </div>
        </div>
      </header>

      {/* Stat strip */}
      <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Total deals" value={String(total)} />
        <Stat label="Unread" value={String(unreadCount)} accent={unreadCount > 0 ? 'loss' : 'default'} />
        <Stat label="Net P&L" value={fmtDollar(netTotal)} accent={netTotal >= 0 ? 'profit' : 'loss'} />
        <Stat label="Selected" value={String(selectedCount)} accent={selectedCount > 0 ? 'primary' : 'default'} />
      </section>

      {/* Toolbar */}
      <section className="mb-4 border border-[color:var(--border)] bg-[color:var(--card)]">
        <div className="flex flex-col gap-3 p-3 lg:flex-row lg:items-center">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--muted-foreground)]" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search symbol, ticket, comment, type…"
              className="w-full border border-[color:var(--border)] bg-[color:var(--background)] py-2 pl-9 pr-9 text-sm text-[color:var(--foreground)] placeholder:text-[color:var(--muted-foreground)] focus:border-[color:var(--primary)] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            {/* Toggle filters */}
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={`inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-mono ${
                hasFilters
                  ? 'border-[color:var(--primary)] bg-[color:var(--primary)]/10 text-[color:var(--primary)]'
                  : 'border-[color:var(--border)] text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]'
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              Filter
              {hasFilters && <span className="grid h-4 w-4 place-items-center bg-[color:var(--primary)] text-[10px] font-bold text-white">!</span>}
            </button>

            {/* Refresh */}
            <button
              type="button"
              onClick={() => load()}
              disabled={refreshing}
              className="inline-flex items-center justify-center gap-1.5 border border-[color:var(--border)] px-3 py-2 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] disabled:opacity-40"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            {/* Mark all read */}
            <button
              type="button"
              onClick={() => setConfirmMarkAll(true)}
              disabled={unreadCount === 0 || busy}
              className="inline-flex items-center justify-center gap-1.5 border border-[color:var(--border)] px-3 py-2 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] disabled:opacity-40"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>

            {/* Delete all */}
            <button
              type="button"
              onClick={() => setConfirmDeleteAll(true)}
              disabled={total === 0 || busy}
              className="inline-flex items-center justify-center gap-1.5 border border-[color:var(--loss)]/40 px-3 py-2 text-xs font-mono text-[color:var(--loss)] hover:bg-[color:var(--loss)]/10 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete all
            </button>

            {/* Share */}
            {shareEnabled && shareToken ? (
              <button
                type="button"
                onClick={() => setConfirmRevokeShare(true)}
                disabled={busy}
                className="inline-flex items-center justify-center gap-1.5 border border-[color:var(--profit)]/40 px-3 py-2 text-xs font-mono text-[color:var(--profit)] hover:bg-[color:var(--profit)]/10 disabled:opacity-40"
              >
                <EyeOff className="h-3.5 w-3.5" />
                Revoke share
              </button>
            ) : (
              <button
                type="button"
                onClick={createShare}
                disabled={busy}
                className="inline-flex items-center justify-center gap-1.5 bg-[color:var(--primary)] px-3 py-2 text-xs font-mono text-[color:var(--primary-foreground)] hover:opacity-90 disabled:opacity-40"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share
              </button>
            )}

            {/* Export */}
            <button
              type="button"
              onClick={exportCurrent}
              disabled={!filtered.length || busy}
              className="inline-flex items-center justify-center gap-1.5 border border-[color:var(--border)] px-3 py-2 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>

            {selectedCount > 0 && (
              <>
                <button
                  type="button"
                  onClick={markSelectedRead}
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1.5 border border-[color:var(--border)] px-3 py-2 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] disabled:opacity-40"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark {selectedCount} read
                </button>
                <button
                  type="button"
                  onClick={exportSelected}
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1.5 border border-[color:var(--border)] px-3 py-2 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export selected
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteSelected(true)}
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1.5 bg-[color:var(--loss)] px-3 py-2 text-xs font-mono text-white hover:opacity-90 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete selected
                </button>
              </>
            )}
          </div>
        </div>

        {/* Share link row */}
        {shareEnabled && shareToken && (
          <div className="flex flex-col gap-2 border-t border-[color:var(--border)] p-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-xs font-mono text-[color:var(--muted-foreground)]">
              <Link2 className="h-3.5 w-3.5 text-[color:var(--profit)]" />
              Public share link:
            </div>
            <code className="flex-1 truncate border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-1.5 text-xs font-mono text-[color:var(--foreground)]">
              {window.location.origin}/share/{shareToken}
            </code>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShareLink}
                className="inline-flex items-center gap-1.5 border border-[color:var(--border)] px-3 py-1.5 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]"
              >
                {shareCopied ? <Check className="h-3 w-3 text-[color:var(--profit)]" /> : <Share2 className="h-3 w-3" />}
                {shareCopied ? 'Done!' : 'Share'}
              </button>
              <button
                type="button"
                onClick={copyShareLink}
                className="inline-flex items-center gap-1.5 border border-[color:var(--border)] px-3 py-1.5 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]"
              >
                {shareCopied ? <CheckCheck className="h-3 w-3 text-[color:var(--profit)]" /> : <Copy className="h-3 w-3" />}
                {shareCopied ? 'Copied!' : 'Copy'}
              </button>
              <a
                href={`/share/${shareToken}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 border border-[color:var(--border)] px-3 py-1.5 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]"
              >
                <ExternalLink className="h-3 w-3" />
                Open
              </a>
            </div>
          </div>
        )}

        {/* Advanced filters */}
        {showFilters && (
          <div className="border-t border-[color:var(--border)] p-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FilterSelect label="Side" value={side} onChange={(v) => { setSide(v as SideFilter); setPage(1); }} options={[
                ['ALL', 'All sides'],
                ['BUY', 'Buy'],
                ['SELL', 'Sell'],
              ]} />
              <FilterSelect label="Entry" value={entry} onChange={(v) => { setEntry(v as EntryFilter); setPage(1); }} options={[
                ['ALL', 'All entries'],
                ['IN', 'In'],
                ['OUT', 'Out'],
                ['INOUT', 'In/Out'],
                ['OUT_BY', 'Out by'],
              ]} />
              <FilterSelect label="Result" value={pnl} onChange={(v) => { setPnl(v as PnlFilter); setPage(1); }} options={[
                ['ALL', 'All results'],
                ['WIN', 'Winners'],
                ['LOSS', 'Losers'],
              ]} />
              <FilterSelect label="Period" value={period} onChange={(v) => { setPeriod(v as PeriodFilter); setPage(1); }} options={[
                ['ALL', 'All time'],
                ['DAY', 'Last 24h'],
                ['WEEK', 'Last 7 days'],
                ['MONTH', 'Last 30 days'],
              ]} />
            </div>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSide('ALL');
                  setEntry('ALL');
                  setPnl('ALL');
                  setPeriod('ALL');
                  setPage(1);
                }}
                className="mt-3 inline-flex items-center gap-1.5 border border-[color:var(--border)] px-3 py-1.5 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]"
              >
                <X className="h-3 w-3" />
                Clear all filters
              </button>
            )}
          </div>
        )}
      </section>

      {error && (
        <div className="mb-5 border border-[color:var(--loss)]/30 bg-[color:var(--loss)]/10 px-4 py-3 text-sm text-[color:var(--loss)]">
          {error}
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="grid min-h-40 place-items-center border border-[color:var(--border)] bg-[color:var(--card)] font-mono text-sm text-[color:var(--muted-foreground)]">
          <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
          Loading activity…
        </div>
      ) : filtered.length === 0 ? (
        <div className="grid min-h-48 place-items-center border border-dashed border-[color:var(--border)] bg-[color:var(--card)] p-8 text-center">
          <div>
            <div className="mx-auto mb-3 grid h-12 w-12 place-items-center border border-[color:var(--border)] bg-[color:var(--background)]">
              <Eye className="h-5 w-5 text-[color:var(--muted-foreground)]" />
            </div>
            <p className="font-mono text-sm text-[color:var(--muted-foreground)]">
              {hasFilters ? 'No deals match your current filters.' : 'No deals received yet. Create a connection and launch MT5 with the expert enabled.'}
            </p>
            <button
              type="button"
              onClick={() => load()}
              className="mt-4 inline-flex items-center gap-1.5 border border-[color:var(--border)] px-4 py-2 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh now
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto border border-[color:var(--border)] bg-[color:var(--card)]">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-[color:var(--border)] bg-[color:var(--card)] text-xs font-mono uppercase tracking-wider text-[color:var(--muted-foreground)]">
                <tr>
                  <th className="w-10 px-3 py-3">
                    <input
                      type="checkbox"
                      checked={selected.size === pageRows.length && pageRows.length > 0}
                      onChange={toggleAll}
                      className="h-4 w-4 accent-[color:var(--primary)]"
                      aria-label="Select all on page"
                    />
                  </th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">Market</th>
                  <th className="px-3 py-3 font-medium">Side</th>
                  <th className="px-3 py-3 font-medium">Entry</th>
                  <th className="px-3 py-3 text-right font-medium">Volume</th>
                  <th className="px-3 py-3 text-right font-medium">Price</th>
                  <th className="px-3 py-3 text-right font-medium">P&L</th>
                  <th className="px-3 py-3 font-medium">Time</th>
                  <th className="px-3 py-3 font-medium">Comment</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((deal) => {
                  const id = Number(deal.id);
                  const isSelected = selected.has(id);
                  const net = (deal.profit || 0) + (deal.commission || 0) + (deal.swap || 0);
                  const isBuy = deal.type?.startsWith('BUY');
                  const isSell = deal.type?.startsWith('SELL');
                  return (
                    <tr
                      key={deal.ticket + '-' + deal.time}
                      className={`border-b border-[color:var(--border)] transition-colors ${isSelected ? 'bg-[color:var(--primary)]/10' : 'hover:bg-[color:var(--secondary)]'}`}
                    >
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleOne(id)}
                            onClick={(e) => e.stopPropagation()}
                            className="h-4 w-4 accent-[color:var(--primary)]"
                            aria-label={`Select deal ${deal.ticket}`}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-block h-1.5 w-1.5 rounded-full ${
                              deal.read === false ? 'bg-[color:var(--primary)]' : 'bg-[color:var(--border)]'
                            }`}
                            title={deal.read === false ? 'Unread' : 'Read'}
                          />
                          <span className="text-[10px] font-mono text-[color:var(--muted-foreground)]">
                            {deal.read === false ? 'NEW' : 'READ'}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-[color:var(--foreground)]">{deal.symbol || '—'}</td>
                      <td className="px-3 py-3">
                        <span
                          className={`border px-1.5 py-0.5 text-xs font-mono ${
                            isBuy
                              ? 'border-[color:var(--profit)] text-[color:var(--profit)]'
                              : isSell
                              ? 'border-[color:var(--loss)] text-[color:var(--loss)]'
                              : 'border-[color:var(--muted-foreground)] text-[color:var(--muted-foreground)]'
                          }`}
                        >
                          {deal.type || '—'}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono text-[color:var(--muted-foreground)]">{deal.entry || '—'}</td>
                      <td className="px-3 py-3 text-right font-mono text-[color:var(--foreground)]">{deal.volume ?? '—'}</td>
                      <td className="px-3 py-3 text-right font-mono text-[color:var(--foreground)]">{deal.price != null ? deal.price.toFixed(2) : '—'}</td>
                      <td className={`px-3 py-3 text-right font-mono font-semibold ${net >= 0 ? 'text-[color:var(--profit)]' : 'text-[color:var(--loss)]'}`}>
                        <span className="inline-flex items-center justify-end gap-1">
                          {net >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                          {fmtDollar(net)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs font-mono text-[color:var(--muted-foreground)] whitespace-nowrap">
                        {dateTime(deal.time, profileTimezone)}
                      </td>
                      <td className="max-w-[190px] px-3 py-3">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); openCommentEditor(deal); }}
                          className="group flex w-full items-center gap-1.5 text-left"
                          title={deal.comment ? 'Edit saved journal note' : 'Add a journal note'}
                        >
                          <MessageSquare className="h-3 w-3 shrink-0 text-[color:var(--muted-foreground)] opacity-60 group-hover:text-[color:var(--primary)]" />
                          <span className={`block truncate text-xs ${deal.comment ? 'text-[color:var(--foreground)] group-hover:text-[color:var(--primary)]' : 'text-[color:var(--muted-foreground)] group-hover:text-[color:var(--primary)]'}`}>
                            {deal.comment || 'Add journal note'}
                          </span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="mt-3 flex flex-col gap-3 border border-[color:var(--border)] bg-[color:var(--card)] p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs font-mono text-[color:var(--muted-foreground)]">
              Showing <span className="text-[color:var(--foreground)]">{pageRows.length}</span> of{' '}
              <span className="text-[color:var(--foreground)]">{totalFiltered}</span> deals
              {totalFiltered !== total && (
                <span className="ml-1">(filtered from {total})</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="border border-[color:var(--border)] bg-[color:var(--background)] px-2 py-1 text-xs font-mono text-[color:var(--foreground)]"
              >
                {[25, 50, 100, 250, 500].map((n) => (
                  <option key={n} value={n}>{n} per page</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="border border-[color:var(--border)] px-3 py-1 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] disabled:opacity-40"
              >
                ←
              </button>
              <span className="text-xs font-mono text-[color:var(--muted-foreground)]">
                Page <span className="text-[color:var(--foreground)]">{safePage}</span> / {pageCount}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                disabled={safePage >= pageCount}
                className="border border-[color:var(--border)] px-3 py-1 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] disabled:opacity-40"
              >
                →
              </button>
            </div>
          </div>
        </>
      )}

      {/* Comment editor modal */}
      {commentDeal && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => !commentSaving && setCommentDeal(null)}>
          <div
            className="w-full max-w-md border border-[color:var(--border)] bg-[color:var(--card)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
                <MessageSquare className="h-4 w-4 text-[color:var(--primary)]" />
                {commentDeal.comment ? 'Edit comment' : 'Add comment'}
              </h3>
              <button
                type="button"
                onClick={() => setCommentDeal(null)}
                disabled={commentSaving}
                className="p-1 text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)] disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mb-4 text-xs font-mono text-[color:var(--muted-foreground)]">
              {commentDeal.symbol} · {commentDeal.type} · {commentDeal.entry} · {fmtDollar((commentDeal.profit || 0) + (commentDeal.commission || 0) + (commentDeal.swap || 0))}
            </div>
            <textarea
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              autoFocus
              rows={4}
              maxLength={500}
              placeholder="Add a note about this trade…"
              className="w-full border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2.5 text-sm text-[color:var(--foreground)] outline-none focus:border-[color:var(--primary)]"
            />
            <div className="mt-1 text-right text-[10px] font-mono text-[color:var(--muted-foreground)]">
              {commentText.length}/500
            </div>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={saveComment}
                disabled={commentSaving}
                className="inline-flex items-center gap-2 bg-[color:var(--primary)] px-4 py-2 text-sm font-mono text-[color:var(--primary-foreground)] hover:opacity-90 disabled:opacity-50"
              >
                {commentSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {commentSaving ? 'Saving…' : commentSaved ? 'Saved!' : 'Save comment'}
              </button>
              {commentDeal.comment && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteComment(true)}
                  disabled={commentSaving}
                  className="inline-flex items-center gap-2 border border-[color:var(--loss)]/30 bg-[color:var(--loss)]/10 px-4 py-2 text-sm font-mono text-[color:var(--loss)] hover:bg-[color:var(--loss)]/20 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setCommentDeal(null)}
                disabled={commentSaving}
                className="ml-auto border border-[color:var(--border)] px-4 py-2 text-sm font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm dialogs */}
      <ConfirmDialog
        open={confirmMarkAll}
        title="Mark all deals as read?"
        message={`This will mark all ${unreadCount} unread deals as read. Continue?`}
        confirmLabel="Mark all read"
        onConfirm={markAllRead}
        onCancel={() => setConfirmMarkAll(false)}
      />
      <ConfirmDialog
        open={confirmDeleteSelected}
        title={`Delete ${selectedCount} selected deal${selectedCount === 1 ? '' : 's'}?`}
        message={`This permanently deletes ${selectedCount} deal${selectedCount === 1 ? '' : 's'} from your trade log. This cannot be undone. Continue?`}
        confirmLabel="Delete selected"
        danger
        onConfirm={deleteSelected}
        onCancel={() => setConfirmDeleteSelected(false)}
      />
      <ConfirmDialog
        open={confirmDeleteAll}
        title="Delete ALL deals?"
        message={`This permanently deletes all ${total} deals from your trade log. This cannot be undone. Continue?`}
        confirmLabel="Delete everything"
        danger
        onConfirm={deleteAll}
        onCancel={() => setConfirmDeleteAll(false)}
      />
      <ConfirmDialog
        open={confirmRevokeShare}
        title="Revoke public share link?"
        message="Your public trading page will stop working immediately. Anyone with the link will lose access. Continue?"
        confirmLabel="Revoke share"
        danger
        onConfirm={revokeShare}
        onCancel={() => setConfirmRevokeShare(false)}
      />
      <ConfirmDialog
        open={confirmDeleteComment}
        title="Clear this comment?"
        message={`This removes the comment from ${commentDeal?.symbol || 'this deal'}. Continue?`}
        confirmLabel="Clear comment"
        danger
        onConfirm={clearComment}
        onCancel={() => setConfirmDeleteComment(false)}
      />

      {busy && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 backdrop-blur-sm">
          <div className="flex items-center gap-3 border border-[color:var(--border)] bg-[color:var(--card)] px-6 py-4 text-sm font-mono text-[color:var(--foreground)]">
            <Loader2 className="h-5 w-5 animate-spin text-[color:var(--primary)]" />
            Working…
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, accent = 'default' }: { label: string; value: string; accent?: 'default' | 'profit' | 'loss' | 'primary' }) {
  const color =
    accent === 'profit'
      ? 'text-[color:var(--profit)]'
      : accent === 'loss'
      ? 'text-[color:var(--loss)]'
      : accent === 'primary'
      ? 'text-[color:var(--primary)]'
      : 'text-[color:var(--foreground)]';
  return (
    <div className="border border-[color:var(--border)] bg-[color:var(--card)] p-4">
      <div className="text-xs font-mono uppercase tracking-widest text-[color:var(--muted-foreground)]">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tracking-tight font-mono ${color}`}>{value}</div>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-mono uppercase tracking-wider text-[color:var(--muted-foreground)]">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2 text-sm text-[color:var(--foreground)] focus:border-[color:var(--primary)] focus:outline-none"
      >
        {options.map(([v, labelText]) => (
          <option key={v} value={v}>{labelText}</option>
        ))}
      </select>
    </label>
  );
}
