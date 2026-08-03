import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Activity, CircleDollarSign, Link2, Target, TrendingUp } from 'lucide-react';
import api from '../lib/api';
import type { Deal, Summary } from '../lib/types';
import Logo from '../components/Logo';
import { formatWithTimezone } from '../lib/timezone';

const money = (value = 0) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value);
const date = (time: number) =>
  formatWithTimezone(time * 1000, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function PublicShare() {
  const { token = '' } = useParams<{ token: string }>();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [trader, setTrader] = useState('');
  const [deals, setDeals] = useState<Deal[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [summaryRes, dealsRes] = await Promise.all([
        api.publicSummary(token),
        api.publicDeals(token, page, 50),
      ]);
      setSummary(summaryRes.summary);
      setTrader(summaryRes.trader);
      setDeals(dealsRes.deals);
      setTotal(dealsRes.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load shared data');
    } finally {
      setLoading(false);
    }
  }, [token, page]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-950 text-slate-400">
        <div className="text-center">
          <Logo size={48} />
          <p className="mt-4">Loading shared trading data…</p>
        </div>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-950 p-6 text-slate-400">
        <div className="max-w-md text-center">
          <Link2 className="mx-auto mb-4 h-10 w-10 text-slate-600" />
          <h1 className="mb-2 text-xl font-semibold text-slate-200">Share link unavailable</h1>
          <p className="text-sm">{error || 'This share link is invalid or has been revoked.'}</p>
        </div>
      </div>
    );
  }

  const pnlPositive = (summary.netProfit || 0) >= 0;

  return (
    <div className="public-share-shell min-h-screen bg-slate-950 text-slate-100 light:bg-[var(--background)] light:text-[var(--foreground)]">
      <div className="mx-auto max-w-6xl px-4 py-8">
        {/* Header */}
        <header className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Logo size={40} />
            <div>
              <div className="font-semibold tracking-tight">{trader || 'Trader'}</div>
              <div className="text-xs text-slate-400">Public trading journey · read-only</div>
            </div>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-300/10 px-3 py-1.5 text-xs font-medium text-cyan-200">
            <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
            Live
          </span>
        </header>

        {/* Stats */}
        <section className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat icon={CircleDollarSign} label="Net P&L" value={money(summary.netProfit)} detail={`${summary.closedTrades || 0} closed positions`} positive={pnlPositive} />
          <Stat icon={Target} label="Win rate" value={`${(summary.winRatePct || 0).toFixed(1)}%`} detail={`${summary.profitFactor?.toFixed(2) || '0.00'} profit factor`} positive={(summary.winRatePct || 0) >= 50} />
          <Stat icon={TrendingUp} label="Gross profit" value={money(summary.grossProfit)} detail={`${summary.wins || 0} winning trades`} positive />
          <Stat icon={Activity} label="Expectancy" value={money(summary.expectancy)} detail={`${summary.totalVolume?.toFixed(2) || '0.00'} lots total`} positive={(summary.expectancy || 0) >= 0} />
        </section>

        {/* Trades table */}
        <section className="rounded-2xl border border-white/10 bg-slate-950/60 p-5 backdrop-blur-xl">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Trades</h2>
              <p className="mt-1 text-xs text-slate-400">All recorded positions · {total} total</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[550px] text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="pb-3 font-medium">Market</th>
                  <th className="pb-3 font-medium">Side</th>
                  <th className="pb-3 font-medium">Volume</th>
                  <th className="pb-3 font-medium">Time</th>
                  <th className="pb-3 text-right font-medium">P&L</th>
                </tr>
              </thead>
              <tbody>
                {deals.map((deal) => {
                  const net = (deal.profit || 0) + (deal.commission || 0) + (deal.swap || 0);
                  return (
                    <tr key={`${deal.ticket}-${deal.time}`} className="border-b border-white/[.06]">
                      <td className="py-3.5 font-mono text-slate-200">{deal.symbol}</td>
                      <td className="py-3.5">
                        <span
                          className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                            deal.type === 'BUY' ? 'bg-emerald-400/10 text-emerald-300' : 'bg-rose-400/10 text-rose-300'
                          }`}
                        >
                          {deal.type}
                        </span>
                      </td>
                      <td className="py-3.5 text-slate-300">{deal.volume}</td>
                      <td className="py-3.5 text-xs text-slate-400">{date(deal.time)}</td>
                      <td className={`py-3.5 text-right font-medium ${net >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{money(net)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!deals.length && (
              <div className="grid min-h-28 place-items-center rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-slate-500">
                No trades recorded yet.
              </div>
            )}
          </div>
          {total > 50 && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 hover:bg-white/10 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-sm text-slate-400">
                Page {page} of {Math.ceil(total / 50)}
              </span>
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={page >= Math.ceil(total / 50)}
                className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 hover:bg-white/10 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </section>

        <footer className="mt-8 text-center text-xs text-slate-600">
          Shared via TradeLogger · read-only view
        </footer>
      </div>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  detail,
  positive,
}: {
  icon: typeof Activity;
  label: string;
  value: string;
  detail: string;
  positive: boolean;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-5 backdrop-blur-xl">
      <div className="mb-5 flex items-center justify-between">
        <span className="text-sm text-slate-400">{label}</span>
        <Icon className={`h-4 w-4 ${positive ? 'text-cyan-300' : 'text-amber-300'}`} />
      </div>
      <div className="text-2xl font-semibold tracking-tight">{value}</div>
      <div className="mt-2 text-xs text-slate-500">{detail}</div>
    </div>
  );
}