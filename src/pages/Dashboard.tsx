import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  Label,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  CircleDollarSign,
  Download,
  Link2,
  Radio,
  RefreshCw,
  ShieldAlert,
  Target,
  Wallet,
  X,
  Maximize2,
} from 'lucide-react';
import api from '../lib/api';
import { apiUrl } from '../lib/config';
import type { AccountInfo, Deal, LiveStatus, Mt5Connection, RiskMetrics, Summary } from '../lib/types';
import { useAuth } from '../lib/AuthContext';
import { useNotifications } from '../lib/NotificationContext';
import Logo from '../components/Logo';
import ChartModal from '../components/ChartModal';
import { formatWithTimezone, getPreferredTimeZone, setPreferredTimeZone } from '../lib/timezone';
import { useCurrency } from '../lib/CurrencyContext';
import { convertAmount } from '../lib/currency';

const clock = (time?: number | null, timezone?: string | null) =>
  time
    ? formatWithTimezone(time * 1000, { hour: '2-digit', minute: '2-digit', second: '2-digit' }, timezone)
    : 'Waiting for MT5';
const date = (time: number, timezone?: string | null) =>
  formatWithTimezone(time * 1000, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }, timezone);

type Filter = 'ALL' | 'BUY' | 'SELL';

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { unreadCount: unread } = useNotifications();
  const { format: moneyFmt, currency: displayCurrency } = useCurrency();
  const money = (value = 0, fromCurrency = 'USD') => moneyFmt(value, { fromCurrency });
  const fmtDollar = (n: number, fromCurrency = 'USD') => `${n >= 0 ? '+' : ''}${money(Math.abs(n), fromCurrency)}`;
  const [profileTimezone, setProfileTimezone] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const [connections, setConnections] = useState<Mt5Connection[]>([]);
  const [risk, setRisk] = useState<RiskMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [notice, setNotice] = useState('Loading your trading data…');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [activityView, setActivityView] = useState<'active' | 'history'>('active');
  const [pnlChartType, setPnlChartType] = useState<'bar' | 'area'>('bar');
  const [chartModal, setChartModal] = useState<{ open: boolean; title: string; content: React.ReactNode }>({ open: false, title: '', content: null });

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const settled = await Promise.allSettled([
      api.summary(),
      api.deals({ from: 0, to: 9999999999 }),
      api.liveStatus(),
      api.riskMetrics(),
      api.listConnections(),
      api.accountInfo(),
      api.me(),
    ]);

    const failures = settled.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    const summaryRes = settled[0].status === 'fulfilled' ? settled[0].value : null;
    const dealsRes = settled[1].status === 'fulfilled' ? settled[1].value : null;
    const statusRes = settled[2].status === 'fulfilled' ? settled[2].value : null;
    const riskRes = settled[3].status === 'fulfilled' ? settled[3].value : null;
    const connectionsRes = settled[4].status === 'fulfilled' ? settled[4].value : null;
    const accountRes = settled[5].status === 'fulfilled' ? settled[5].value : null;
    const unreadRes = settled[6].status === 'fulfilled' ? settled[6].value : null;

    if (unreadRes?.profile?.timezone) {
      setProfileTimezone(unreadRes.profile.timezone);
      setPreferredTimeZone(unreadRes.profile.timezone);
    }
    if (summaryRes) setSummary(summaryRes);
    if (dealsRes) setDeals(dealsRes);
    if (statusRes) setStatus(statusRes);
    if (riskRes) setRisk(riskRes);
    if (connectionsRes?.connections) setConnections(connectionsRes.connections);
    if (accountRes) setAccount(accountRes);
    setLastRefresh(new Date());

    if (failures.length === 0) {
      setNotice(
        statusRes?.connected
          ? 'MT5 is connected and trade data is syncing live.'
          : 'Live monitoring is ready. Attach the MT5 expert to begin sync.'
      );
    } else if (failures.length < settled.length) {
      const msgs = failures.map((f) => f.reason?.message || 'request failed');
      setNotice(`Partial update: ${msgs.join('; ')}`);
    } else {
      setNotice('Could not refresh live data. Please try again.');
    }

    if (!silent) setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
    const id = window.setInterval(() => refresh(true), 5000);
    return () => {
      window.clearInterval(id);
    };
  }, [refresh]);

  const requestNotifications = async () => {
    if ('Notification' in window) {
      const permission = await Notification.requestPermission();
      setNotice(permission === 'granted' ? 'Desktop alerts enabled.' : 'Notifications were not enabled.');
    }
  };

  const chart = useMemo(
    () =>
      (summary?.equityCurve || []).map((point) => ({
        ...point,
        label: formatWithTimezone(point.time * 1000, { month: 'short', day: 'numeric' }, profileTimezone),
      })),
    [summary]
  );
  const pnlPositive = (summary?.netProfit || 0) >= 0;
  const connected = status?.connected ?? false;

  const openPositionIds = useMemo(() => {
    const closingEntries = new Set(['OUT', 'OUT_BY']);
    const positionGroups = new Map<number | null, boolean>();
    for (const d of deals) {
      if (d.position_id == null) continue;
      if (!positionGroups.has(d.position_id)) {
        positionGroups.set(d.position_id, false);
      }
      if (closingEntries.has(d.entry || '')) {
        positionGroups.set(d.position_id, true);
      }
    }
    const openIds = new Set<number>();
    for (const [posId, isClosed] of positionGroups.entries()) {
      if (!isClosed && posId != null) openIds.add(posId);
    }
    return openIds;
  }, [deals]);

  // The account endpoint receives the live heartbeat count.  Deal history is
  // also useful during a heartbeat update, so never show fewer positions than
  // the positions already known from the current MT5 sync.
  const openPositionCount = Math.max(account?.openPositions ?? 0, openPositionIds.size);

  const liveAccount = account?.connections?.[0];
  const activePositions = liveAccount?.positions ?? [];
  const mt5Currency = liveAccount?.account_currency || 'USD';
  // MT5 trade rows must show the terminal's native account amount exactly.
  // They must not be converted into the dashboard's display currency.
  const fmtMt5Pnl = (value = 0) => {
    const amount = Number(value) || 0;
    const formatted = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: mt5Currency,
      maximumFractionDigits: 2,
    }).format(Math.abs(amount));
    return `${amount >= 0 ? '+' : '-'}${formatted}`;
  };
  const floatingPl = useMemo(() => {
    const fb = liveAccount?.floatingPl;
    const bal = liveAccount?.balance;
    const eq = liveAccount?.equity;
    if (fb != null && fb !== 0) return fb;
    if (bal != null && eq != null) return Math.round((eq - bal) * 100) / 100;
    return fb;
  }, [liveAccount]);
  const isDealOpen = (d: Deal) =>
    (d.entry === 'IN' || d.entry === 'INOUT') && d.position_id != null && openPositionIds.has(d.position_id);

  // Build daily P&L from deals for the bar chart
  const dailyPnl = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const d of deals) {
      if (d.profit == null) continue;
      const day = formatWithTimezone(d.time * 1000, { month: 'short', day: 'numeric' }, profileTimezone);
      byDay.set(day, (byDay.get(day) || 0) + (d.profit || 0) + (d.commission || 0) + (d.swap || 0));
    }
    return Array.from(byDay.entries())
      .map(([date, pnl]) => ({ date, pnl }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14);
  }, [deals, profileTimezone]);

  const bestSymbol = useMemo(() => {
    return [...(summary?.bySymbol || [])].sort((a, b) => b.net - a.net)[0];
  }, [summary]);

  const worstSymbol = useMemo(() => {
    return [...(summary?.bySymbol || [])].sort((a, b) => a.net - b.net)[0];
  }, [summary]);

  const latestDeal = useMemo(() => {
    return [...deals].sort((a, b) => (b.time || 0) - (a.time || 0))[0];
  }, [deals]);

  const goToDetail = (view: string) => navigate(`/dashboard/${view}`);

  // Win/loss data for pie chart
  const wins = summary?.wins || 0;
  const losses = summary?.losses || 0;
  const winLossData = [
    { name: 'Wins', value: wins, color: 'var(--profit)' },
    { name: 'Losses', value: losses, color: 'var(--loss)' },
  ];

  // Filtered deals for trade log
  const filteredDeals = useMemo(() => {
    let d = [...deals];
    if (filter === 'BUY') d = d.filter((x) => x.type === 'BUY');
    if (filter === 'SELL') d = d.filter((x) => x.type === 'SELL');
    return d.sort((a, b) => (b.time || 0) - (a.time || 0)).slice(0, 12);
  }, [deals, filter]);

  return (
    <>
      <div>
        {/* Header */}

      {/* Header follows */}

      {/* Live account — real balance & equity from MT5 heartbeats */}
      <section className="workspace-surface mb-6 p-5">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">Live account</h2>
              <p className="mt-1 text-xs text-[color:var(--muted-foreground)]">Real-time balance and equity reported by your MT5 terminal every 5 seconds</p>
          </div>
          <span
            className={`inline-flex items-center gap-2 border px-3 py-1.5 text-xs font-mono ${
              connected
                ? 'border-[color:var(--profit)] text-[color:var(--profit)]'
                : 'border-[color:var(--loss)] text-[color:var(--loss)]'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${connected ? 'bg-[color:var(--profit)] animate-pulse' : 'bg-[color:var(--loss)]'}`} />
            {connected ? 'Live' : 'Awaiting MT5'}
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <AccountCard
            icon={Wallet}
            label="Initial deposit"
            value={liveAccount?.initialBalance ?? null}
            currency={displayCurrency}
            fromCurrency={liveAccount?.account_currency || 'USD'}
            detail={liveAccount?.initialBalanceAt ? `Recorded ${date(liveAccount.initialBalanceAt, profileTimezone)}` : 'Waiting for first MT5 account snapshot'}
            onClick={() => goToDetail('balance')}
          />
          <AccountCard
            icon={Wallet}
            label="Balance"
            value={account?.connections?.[0]?.balance ?? null}
            currency={displayCurrency}
            fromCurrency={account?.connections?.[0]?.account_currency || 'USD'}
            detail={
              account?.connections?.[0]?.lastUpdate
                ? `Updated ${clock(account.connections[0].lastUpdate, profileTimezone)}`
                : 'Waiting for first MT5 heartbeat'
            }
            onClick={() => goToDetail('balance')}
          />
          <AccountCard
            icon={Activity}
            label="Equity"
            value={account?.connections?.[0]?.equity ?? null}
            currency={displayCurrency}
            fromCurrency={account?.connections?.[0]?.account_currency || 'USD'}
            detail={`${openPositionCount} open positions${floatingPl != null ? ` · Floating P&L ${fmtMt5Pnl(floatingPl)}` : ''}`}
            onClick={() => goToDetail('equity')}
          />
          <AccountCard
            icon={CircleDollarSign}
            label="Free margin"
            value={account?.connections?.[0]?.marginFree ?? null}
            currency={displayCurrency}
            fromCurrency={account?.connections?.[0]?.account_currency || 'USD'}
            detail={
              account?.connections?.[0]?.margin != null
                ? `${money(account.connections[0].margin)} in use`
                : 'Waiting for MT5'
            }
            onClick={() => goToDetail('margin')}
          />
          <AccountCard
            icon={ShieldAlert}
            label="Margin level"
            value={account?.connections?.[0]?.marginLevel ?? null}
            currency={displayCurrency}
            suffix="%"
            detail={connected ? 'Live from MT5' : 'Awaiting MT5 heartbeat'}
            onClick={() => goToDetail('marginLevel')}
          />
        </div>
      </section>

    {/* MT5 trades (moved under Live account) */}
    <section className="mt-6">
      <div className="workspace-surface workspace-tactile">
        <div className="flex items-center justify-between border-b border-[color:var(--border)] px-4 py-3">
          <div>
            <h2 className="font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">MT5 trades</h2>
            <p className="mt-1 text-xs text-[color:var(--muted-foreground)]">Live positions and completed trade history are shown separately</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex border border-[color:var(--border)] text-xs font-mono">
              <button type="button" onClick={() => setActivityView('active')} className={`px-2.5 py-2 ${activityView === 'active' ? 'bg-[color:var(--primary)] text-[color:var(--primary-foreground)]' : 'text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]'}`}>Active ({activePositions.length})</button>
              <button type="button" onClick={() => setActivityView('history')} className={`border-l border-[color:var(--border)] px-2.5 py-2 ${activityView === 'history' ? 'bg-[color:var(--primary)] text-[color:var(--primary-foreground)]' : 'text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]'}`}>History</button>
            </div>
          <a
            href={apiUrl('/api/export.csv')}
            onClick={(e) => {
              e.preventDefault();
              api.deals({ from: 0, to: 9999999999 })
                .then((d) => {
                  const cols = ['ticket', 'time', 'symbol', 'type', 'entry', 'volume', 'price', 'profit', 'swap', 'commission', 'reason', 'comment'];
                  const lines = [cols.join(',')];
                  for (const r of d) {
                    lines.push(
  cols
    .map((c) => {
      const raw = (r as unknown as Record<string, unknown>)[c];
      const v = raw === null || raw === undefined ? '' : String(raw);
      return /[,"\n]/.test(v) ? `"${v.replace(/"/g, '""') }"` : v;
    })
    .join(',')
);
                  }
                  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'tradelog_export.csv';
                  a.click();
                  URL.revokeObjectURL(url);
                })
                .catch(() => {});
            }}
            className="inline-flex items-center gap-1.5 border border-[color:var(--border)] px-3 py-2 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </a>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[550px] text-left text-sm">
            <thead className="border-b border-[color:var(--border)] text-xs font-mono uppercase tracking-wider text-[color:var(--muted-foreground)]">
              <tr>
                <th className="px-4 py-2 font-medium">Market</th>
                <th className="px-4 py-2 font-medium">Side</th>
                <th className="px-4 py-2 font-medium">Volume</th>
                <th className="px-4 py-2 font-medium">Time</th>
                <th className="px-4 py-2 text-right font-medium">P&L</th>
              </tr>
            </thead>
            <tbody>
              {activityView === 'active' ? activePositions.map((position) => {
                return (
                  <tr key={position.ticket} className="border-b border-[color:var(--border)] hover:bg-[color:var(--secondary)] transition-colors">
                    <td className="px-4 py-3 font-mono text-[color:var(--foreground)]">{position.symbol}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-mono px-1.5 py-0.5 border ${
                          position.type === 'BUY'
                            ? 'border-[color:var(--profit)] text-[color:var(--profit)]'
                            : position.type === 'SELL'
                            ? 'border-[color:var(--loss)] text-[color:var(--loss)]'
                            : 'border-[color:var(--muted-foreground)] text-[color:var(--muted-foreground)]'
                        }`}
                      >
                        {position.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[color:var(--foreground)]">{position.volume}</td>
                    <td className="px-4 py-3 text-xs font-mono text-[color:var(--muted-foreground)]">{position.time ? date(position.time, profileTimezone) : '—'}</td>
                    <td className={`px-4 py-3 text-right font-mono font-semibold ${position.profit >= 0 ? 'text-[color:var(--profit)]' : 'text-[color:var(--loss)]'}`}>{fmtMt5Pnl(position.profit)}</td>
                  </tr>
                );
              }) : filteredDeals.filter((deal) => !isDealOpen(deal)).map((deal) => {
                const displayProfit = deal.profit || 0;
                return (
                  <tr key={`${deal.ticket}-${deal.time}`} className="border-b border-[color:var(--border)] hover:bg-[color:var(--secondary)] transition-colors">
                    <td className="px-4 py-3 font-mono text-[color:var(--foreground)]">{deal.symbol}</td>
                    <td className="px-4 py-3"><span className={`text-xs font-mono px-1.5 py-0.5 border ${deal.type?.startsWith('BUY') ? 'border-[color:var(--profit)] text-[color:var(--profit)]' : 'border-[color:var(--loss)] text-[color:var(--loss)]'}`}>{deal.type || 'UNKNOWN'}</span></td>
                    <td className="px-4 py-3 font-mono text-[color:var(--foreground)]">{deal.volume}</td>
                    <td className="px-4 py-3 text-xs font-mono text-[color:var(--muted-foreground)]">{date(deal.time, profileTimezone)}</td>
                    <td className={`px-4 py-3 text-right font-mono font-semibold ${displayProfit >= 0 ? 'text-[color:var(--profit)]' : 'text-[color:var(--loss)]'}`}>{fmtMt5Pnl(displayProfit)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {activityView === 'active' && !activePositions.length && <div className="p-4"><Empty label="No active MT5 positions right now." /></div>}
          {activityView === 'history' && !deals.length && <div className="p-4"><Empty label="No historical deals received yet. MT5 will keep syncing even while this page is closed." /></div>}
        </div>
      </div>
    </section>

    <section className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1 text-xs font-mono uppercase tracking-[.2em] text-[color:var(--primary)]">Command center</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl text-[color:var(--foreground)]">Your trading, in real time.</h1>
          <p className="mt-2 text-sm text-[color:var(--muted-foreground)]">{notice}</p>
        </div>
        <div className="text-sm font-mono text-[color:var(--muted-foreground)]">
          Last refresh <span className="text-[color:var(--foreground)]">{lastRefresh ? formatWithTimezone(lastRefresh, { hour: '2-digit', minute: '2-digit', second: '2-digit' }, profileTimezone) : '—'}</span>
        </div>
      </section>

      {/* Metrics */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={CircleDollarSign} label="Net P&L" value={fmtDollar(summary?.netProfit || 0)} detail={`${summary?.closedTrades || 0} closed positions`} positive={pnlPositive} onClick={() => goToDetail('pnl')} />
        <Metric icon={Target} label="Win rate" value={`${(summary?.winRatePct || 0).toFixed(1)}%`} detail={`${summary?.profitFactor?.toFixed(2) || '0.00'} profit factor`} positive={(summary?.winRatePct || 0) >= 50} onClick={() => goToDetail('winrate')} />
        <Metric icon={Wallet} label="Exposure" value={`${(risk?.totalExposure || 0).toFixed(2)} lots`} detail={`${money(risk?.totalRisk)} realized risk`} positive onClick={() => goToDetail('exposure')} />
        <Metric icon={ShieldAlert} label="Value at risk" value={money(risk?.var95)} detail={`Expectancy ${money(summary?.expectancy)}/trade`} positive={false} onClick={() => goToDetail('var')} />
      </section>

      {/* Equity + Sync pulse */}
      <section className="mt-6 grid gap-3 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,.7fr)]">
        <div className="workspace-surface workspace-tactile">
          <div className="flex items-start justify-between border-b border-[color:var(--border)] px-4 py-3">
            <div>
              <h2 className="font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">Equity trajectory</h2>
              <p className="mt-1 text-xs text-[color:var(--muted-foreground)]">Cumulative net P&L from closed positions</p>
            </div>
            <div className={`flex items-center gap-1 text-sm font-mono font-semibold ${pnlPositive ? 'text-[color:var(--profit)]' : 'text-[color:var(--loss)]'}`}>
              {pnlPositive ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
              {money(summary?.netProfit)}
            </div>
          </div>
          <div className="p-4 cursor-pointer" style={{ height: 280 }} onClick={() => setChartModal({ open: true, title: 'Equity trajectory', content: <EquityChartExpand data={chart} /> })}>
            {chart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chart}>
                  <defs>
                    <linearGradient id="equity" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.2} />
                      <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 'auto']} tickFormatter={(value) => `$${value}`} tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 2, fontFamily: 'JetBrains Mono', fontSize: 12 }} formatter={(value) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(Number(value))} />
                  <Area type="monotone" dataKey="equity" stroke="var(--primary)" strokeWidth={2} fill="url(#equity)" isAnimationActive animationDuration={500} animationEasing="ease-out" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <Empty label="Your equity curve will appear after the first closed MT5 position syncs." />
            )}
          </div>
        </div>

        <aside className="workspace-surface workspace-tactile">
          <div className="flex items-center justify-between border-b border-[color:var(--border)] px-4 py-3">
            <div>
              <h2 className="font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">Sync pulse</h2>
              <p className="mt-1 text-xs text-[color:var(--muted-foreground)]">Automatic MT5 connection tracking</p>
            </div>
            <Radio className={`h-5 w-5 ${connected ? 'text-[color:var(--profit)]' : 'text-[color:var(--muted-foreground)]'}`} />
          </div>
          <div className="p-4 space-y-4">
            <Pulse label="Terminal" value={status?.connections?.[0]?.terminal_version || 'MetaTrader 5'} />
            <Pulse label="Last heartbeat" value={clock(status?.connections?.[0]?.lastHeartbeat, profileTimezone)} />
            <Pulse label="Startup sync" value={`${status?.connections?.[0]?.synced_deals || 0} deals posted`} />
            <Pulse label="Account" value={status?.connections?.[0]?.account_login ? `#${status.connections[0].account_login}` : 'Awaiting account'} />
            <Pulse label="Server" value={status?.connections?.[0]?.account_server || '—'} />
            <Pulse label="EA version" value={status?.connections?.[0]?.ea_version || '—'} />
            <div className="border border-[color:var(--primary)]/30 bg-[color:var(--primary)]/5 p-3 text-xs leading-relaxed text-[color:var(--muted-foreground)]">
              Keep the TradeLogger expert attached to one MT5 chart. It syncs history once at launch, then sends live deals, account equity, and a heartbeat every 5 seconds.
            </div>
          </div>
        </aside>
      </section>

      {/* P&L Performance + Win/Loss */}
      <section className="mt-6 grid gap-3 xl:grid-cols-3">
        <div className="workspace-surface workspace-tactile xl:col-span-2">
          <div className="flex items-center justify-between border-b border-[color:var(--border)] px-4 py-3">
            <span className="font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">P&L Performance</span>
            <div className="flex gap-1">
              {(['ALL', 'BUY', 'SELL'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-3 py-1 text-xs font-mono border transition-colors ${filter === f ? 'bg-[color:var(--primary)] text-[color:var(--primary-foreground)] border-[color:var(--primary)]' : 'border-[color:var(--border)] text-[color:var(--muted-foreground)] hover:border-[color:var(--primary)] hover:text-[color:var(--foreground)]'}`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div className="mb-2 flex items-center justify-between">
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">P&L Performance</span>
              <p className="text-[10px] text-[color:var(--muted-foreground)]">Daily profit/loss trend</p>
            </div>
            <div className="flex rounded-lg border border-[color:var(--border)] p-[2px]">
              <button onClick={() => setPnlChartType('bar')} className={`px-2.5 py-1 text-[11px] font-mono transition-colors ${pnlChartType === 'bar' ? 'bg-[color:var(--primary)] text-[color:var(--primary-foreground)]' : 'text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)]'}`}>Bar</button>
              <button onClick={() => setPnlChartType('area')} className={`px-2.5 py-1 text-[11px] font-mono transition-colors ${pnlChartType === 'area' ? 'bg-[color:var(--primary)] text-[color:var(--primary-foreground)]' : 'text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)]'}`}>Area</button>
            </div>
          </div>
          <div className="p-4 cursor-pointer" style={{ height: 220 }} onClick={() => setChartModal({ open: true, title: 'P&L Performance', content: <PnlChartExpand data={dailyPnl} chartType={pnlChartType} /> })}>
            {pnlChartType === 'bar' ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyPnl} margin={{ top: 4, right: 4, bottom: 0, left: -8 }}>
                  <defs><linearGradient id="dashboard-pnl-profit" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#5eead4"/><stop offset="1" stopColor="#059669"/></linearGradient><linearGradient id="dashboard-pnl-loss" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fb7185"/><stop offset="1" stopColor="#e11d48"/></linearGradient></defs>
                  <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => `$${v}`} tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 2, fontFamily: 'JetBrains Mono', fontSize: 12 }} formatter={(v) => { const n=Number(v); const a=new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(Math.abs(n)); return `${n>=0?"+":"-"}${a}`; }} />
                  <Bar dataKey="pnl" radius={[6, 6, 2, 2]} maxBarSize={42} isAnimationActive animationDuration={450} animationEasing="ease-out">
                    {dailyPnl.map((d, i) => <Cell key={i} fill={d.pnl >= 0 ? 'url(#dashboard-pnl-profit)' : 'url(#dashboard-pnl-loss)'} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyPnl}>
                  <defs>
                    <linearGradient id="pnl-area" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.2} />
                      <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => `$${v}`} tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 2, fontFamily: 'JetBrains Mono', fontSize: 12 }} formatter={(v) => { const n=Number(v); const a=new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(Math.abs(n)); return `${n>=0?"+":"-"}${a}`; }} />
                  <Area type="monotone" dataKey="pnl" stroke="var(--primary)" strokeWidth={2} fill="url(#pnl-area)" isAnimationActive animationDuration={500} animationEasing="ease-out" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="workspace-surface workspace-tactile">
            <div className="flex items-center justify-between border-b border-[color:var(--border)] px-4 py-3">
              <span className="font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">Win / Loss</span>
              <button
                type="button"
                className="text-xs font-mono text-[color:var(--primary)]"
                onClick={() =>
                  setChartModal({
                    open: true,
                    title: 'Win / Loss breakdown',
                    content: (
                      <div className="h-full w-full overflow-auto p-2">
                        <div className="mx-auto h-[320px] w-full max-w-md origin-center transition-transform hover:scale-105">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={winLossData}
                                cx="50%"
                                cy="50%"
                                innerRadius={70}
                                outerRadius={110}
                                dataKey="value"
                                paddingAngle={3}
                                isAnimationActive
                                animationDuration={800}
                                animationEasing="ease-out"
                                label={({ name, value }) => `${name} ${value}`}
                              >
                                {winLossData.map((d, i) => (
                                  <Cell key={i} fill={d.color} stroke="var(--card)" strokeWidth={2} />
                                ))}
                              </Pie>
                              <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, fontFamily: 'JetBrains Mono', fontSize: 12 }} />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                        <div className="mt-4 flex justify-center gap-6 text-sm font-mono">
                          <span className="text-[color:var(--profit)]">{wins} wins</span>
                          <span className="text-[color:var(--loss)]">{losses} losses</span>
                          <span className="text-[color:var(--muted-foreground)]">
                            {wins + losses > 0 ? `${Math.round((wins / (wins + losses)) * 100)}% win rate` : 'No closed trades'}
                          </span>
                        </div>
                      </div>
                    ),
                  })
                }
              >
                Expand
              </button>
            </div>
            <button
              type="button"
              className="w-full"
              style={{ height: 180 }}
              onClick={() =>
                setChartModal({
                  open: true,
                  title: 'Win / Loss breakdown',
                  content: (
                    <div className="h-[360px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={winLossData} cx="50%" cy="50%" innerRadius={80} outerRadius={120} dataKey="value" paddingAngle={3} isAnimationActive animationDuration={800}>
                            {winLossData.map((d, i) => (
                              <Cell key={i} fill={d.color} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  ),
                })
              }
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <defs><filter id="win-loss-depth" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="5" floodOpacity="0.28" /></filter></defs>
                  <Pie data={winLossData} cx="50%" cy="50%" innerRadius={48} outerRadius={74} dataKey="value" paddingAngle={4} cornerRadius={6} stroke="var(--card)" strokeWidth={2} filter="url(#win-loss-depth)" isAnimationActive animationDuration={650}>
                    {winLossData.map((d, i) => <Cell key={i} fill={d.color} />)}
                    <Label value={`${wins + losses}`} position="center" fill="var(--foreground)" fontSize={18} fontWeight={700} />
                  </Pie>
                  <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 2, fontFamily: 'JetBrains Mono', fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </button>
            <div className="flex justify-center gap-4 pb-3 text-xs font-mono text-[color:var(--muted-foreground)]">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 bg-[color:var(--profit)]" /> {wins}W</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 bg-[color:var(--loss)]" /> {losses}L</span>
            </div>
          </div>
          <div className="workspace-surface workspace-tactile px-4 py-3 flex items-center justify-between">
            <div>
              <div className="font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">Best Trade</div>
              <div className="font-mono font-semibold text-[color:var(--profit)] mt-0.5">{fmtDollar(summary?.largestWin || 0)}</div>
              <div className="text-xs text-[color:var(--muted-foreground)] font-mono">Largest win</div>
            </div>
            <div className="text-[color:var(--profit)] opacity-30">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>
            </div>
          </div>
        </div>
      </section>

      {/* Symbols + Deals */}
      <section className="mt-6 grid gap-3 xl:grid-cols-[.8fr_1.2fr]">
        <div className="workspace-surface workspace-tactile">
          <div className="flex items-center justify-between border-b border-[color:var(--border)] px-4 py-3">
            <div>
              <h2 className="font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">Symbol performance</h2>
              <p className="mt-1 text-xs text-[color:var(--muted-foreground)]">Closed-position result by market</p>
            </div>
          </div>
          <div style={{ height: 260 }} className="p-4">
            {summary?.bySymbol?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.bySymbol} layout="vertical" margin={{ top: 4, right: 4, bottom: 0, left: -8 }}>
                  <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" horizontal={false} />
                  <XAxis type="number" tickFormatter={(v) => `$${v}`} tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
                  <YAxis dataKey="symbol" type="category" tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} width={60} />
                  <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 2, fontFamily: 'JetBrains Mono', fontSize: 12 }} formatter={(v: any, name: any) => [name === 'net' ? fmtDollar(Number(v)) : String(v), name === 'net' ? 'Net P&L' : name]} />
                  <Bar dataKey="net" radius={[0, 2, 2, 0]} isAnimationActive animationDuration={500} animationEasing="ease-out">
                    {summary.bySymbol.map((entry) => <Cell key={entry.symbol} fill={entry.net >= 0 ? 'var(--profit)' : 'var(--loss)'} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="p-4"><Empty label="No closed symbol data yet." /></div>
            )}
          </div>
          {connections.length === 0 && (
            <div className="p-4">
              <Link
                to="/connections"
                className="block border border-[color:var(--primary)]/30 bg-[color:var(--primary)]/5 p-4 text-center text-sm text-[color:var(--primary)] hover:bg-[color:var(--primary)]/10"
              >
                Create your first MT5 connection to start syncing →
              </Link>
            </div>
          )}
        </div>

        <div className="workspace-surface workspace-tactile">
          <div className="flex items-center justify-between border-b border-[color:var(--border)] px-4 py-3">
            <div>
              <h2 className="font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">MT5 trades</h2>
              <p className="mt-1 text-xs text-[color:var(--muted-foreground)]">Live positions and completed trade history are shown separately</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex border border-[color:var(--border)] text-xs font-mono">
                <button type="button" onClick={() => setActivityView('active')} className={`px-2.5 py-2 ${activityView === 'active' ? 'bg-[color:var(--primary)] text-[color:var(--primary-foreground)]' : 'text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]'}`}>Active ({activePositions.length})</button>
                <button type="button" onClick={() => setActivityView('history')} className={`border-l border-[color:var(--border)] px-2.5 py-2 ${activityView === 'history' ? 'bg-[color:var(--primary)] text-[color:var(--primary-foreground)]' : 'text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]'}`}>History</button>
              </div>
            <a
              href={apiUrl('/api/export.csv')}
              onClick={(e) => {
                e.preventDefault();
                api.deals({ from: 0, to: 9999999999 })
                  .then((d) => {
                    const cols = ['ticket', 'time', 'symbol', 'type', 'entry', 'volume', 'price', 'profit', 'swap', 'commission', 'reason', 'comment'];
                    const lines = [cols.join(',')];
                    for (const r of d) {
                      lines.push(
  cols
    .map((c) => {
      const raw = (r as unknown as Record<string, unknown>)[c];
      const v = raw === null || raw === undefined ? '' : String(raw);
      return /[,"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
    })
    .join(',')
);
                    }
                    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'tradelog_export.csv';
                    a.click();
                    URL.revokeObjectURL(url);
                  })
                  .catch(() => {});
              }}
              className="inline-flex items-center gap-1.5 border border-[color:var(--border)] px-3 py-2 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </a>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[550px] text-left text-sm">
              <thead className="border-b border-[color:var(--border)] text-xs font-mono uppercase tracking-wider text-[color:var(--muted-foreground)]">
                <tr>
                  <th className="px-4 py-2 font-medium">Market</th>
                  <th className="px-4 py-2 font-medium">Side</th>
                  <th className="px-4 py-2 font-medium">Volume</th>
                  <th className="px-4 py-2 font-medium">Time</th>
                  <th className="px-4 py-2 text-right font-medium">P&L</th>
                </tr>
              </thead>
              <tbody>
                {activityView === 'active' ? activePositions.map((position) => {
                  return (
                    <tr key={position.ticket} className="border-b border-[color:var(--border)] hover:bg-[color:var(--secondary)] transition-colors">
                      <td className="px-4 py-3 font-mono text-[color:var(--foreground)]">{position.symbol}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs font-mono px-1.5 py-0.5 border ${
                            position.type === 'BUY'
                              ? 'border-[color:var(--profit)] text-[color:var(--profit)]'
                              : position.type === 'SELL'
                              ? 'border-[color:var(--loss)] text-[color:var(--loss)]'
                              : 'border-[color:var(--muted-foreground)] text-[color:var(--muted-foreground)]'
                          }`}
                        >
                          {position.type}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[color:var(--foreground)]">{position.volume}</td>
                      <td className="px-4 py-3 text-xs font-mono text-[color:var(--muted-foreground)]">{position.time ? date(position.time, profileTimezone) : '—'}</td>
                      <td className={`px-4 py-3 text-right font-mono font-semibold ${position.profit >= 0 ? 'text-[color:var(--profit)]' : 'text-[color:var(--loss)]'}`}>{fmtMt5Pnl(position.profit)}</td>
                    </tr>
                  );
                }) : filteredDeals.filter((deal) => !isDealOpen(deal)).map((deal) => {
                  // Trade history shows only the deal's own realized P&L.
                  const displayProfit = deal.profit || 0;
                  return (
                    <tr key={`${deal.ticket}-${deal.time}`} className="border-b border-[color:var(--border)] hover:bg-[color:var(--secondary)] transition-colors">
                      <td className="px-4 py-3 font-mono text-[color:var(--foreground)]">{deal.symbol}</td>
                      <td className="px-4 py-3"><span className={`text-xs font-mono px-1.5 py-0.5 border ${deal.type?.startsWith('BUY') ? 'border-[color:var(--profit)] text-[color:var(--profit)]' : 'border-[color:var(--loss)] text-[color:var(--loss)]'}`}>{deal.type || 'UNKNOWN'}</span></td>
                      <td className="px-4 py-3 font-mono text-[color:var(--foreground)]">{deal.volume}</td>
                      <td className="px-4 py-3 text-xs font-mono text-[color:var(--muted-foreground)]">{date(deal.time, profileTimezone)}</td>
                      <td className={`px-4 py-3 text-right font-mono font-semibold ${displayProfit >= 0 ? 'text-[color:var(--profit)]' : 'text-[color:var(--loss)]'}`}>{fmtMt5Pnl(displayProfit)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {activityView === 'active' && !activePositions.length && <div className="p-4"><Empty label="No active MT5 positions right now." /></div>}
            {activityView === 'history' && !deals.length && <div className="p-4"><Empty label="No historical deals received yet. MT5 will keep syncing even while this page is closed." /></div>}
          </div>
        </div>
      </section>
    </div>

    <ChartModal open={chartModal.open} title={chartModal.title} onClose={() => setChartModal({ ...chartModal, open: false })}>
      {chartModal.content}
    </ChartModal>
    </>
  );
}

function AccountCard({
  icon: Icon,
  label,
  value,
  currency,
  detail,
  suffix,
  onClick,
  fromCurrency = 'USD',
}: {
  icon: typeof Activity;
  label: string;
  value: number | null;
  currency: string;
  detail: string;
  suffix?: string;
  onClick?: () => void;
  fromCurrency?: string;
}) {
  const display =
    value == null
      ? '—'
      : suffix === '%'
        ? `${Number(value).toFixed(2)}%`
        : new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency || 'USD',
            maximumFractionDigits: 2,
          }).format(convertAmount(value, fromCurrency, currency));

  return (
    <button type="button" onClick={onClick} className="workspace-surface workspace-tactile w-full p-4 text-left">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-mono uppercase tracking-widest text-[color:var(--muted-foreground)]">{label}</span>
        <Icon className="h-4 w-4 text-[color:var(--primary)]" />
      </div>
      <div className="text-2xl font-semibold tracking-tight font-mono text-[color:var(--foreground)]">{display}</div>
      <div className="mt-2 text-xs font-mono text-[color:var(--muted-foreground)]">{detail}</div>
    </button>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  detail,
  positive,
  onClick,
}: {
  icon: typeof Activity;
  label: string;
  value: string;
  detail: string;
  positive: boolean;
  onClick?: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className="workspace-surface workspace-tactile flex w-full flex-col gap-3 p-4 text-left">
      <div className="flex items-center justify-between">
        <span className="text-xs font-mono uppercase tracking-widest text-[color:var(--muted-foreground)]">{label}</span>
        <Icon className={`h-4 w-4 ${positive ? 'text-[color:var(--profit)]' : 'text-[color:var(--loss)]'}`} />
      </div>
      <div>
        <div className={`text-2xl font-semibold tracking-tight font-mono ${positive ? 'text-[color:var(--profit)]' : 'text-[color:var(--loss)]'}`}>{value}</div>
        <div className="text-xs font-mono text-[color:var(--muted-foreground)] mt-0.5">{detail}</div>
      </div>
    </button>
  );
}

function Pulse({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-[color:var(--border)] pb-3 text-sm">
      <span className="text-xs font-mono uppercase tracking-widest text-[color:var(--muted-foreground)]">{label}</span>
      <span className="text-right font-mono text-[color:var(--foreground)]">{value}</span>
    </div>
  );
}

function Empty({ label }: { label: string }) {
  return (
    <div className="grid min-h-28 place-items-center border border-dashed border-[color:var(--border)] p-5 text-center text-sm text-[color:var(--muted-foreground)]">
      {label}
    </div>
  );
}

function EquityChartExpand({ data }: { data: { label: string; equity: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data}>
        <defs>
          <linearGradient id="equity-expand" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.3} />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" vertical={false} />
        <XAxis dataKey="label" tick={{ fill: 'var(--muted-foreground)', fontSize: 12, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
        <YAxis domain={[0, 'auto']} tickFormatter={(value) => `$${value}`} tick={{ fill: 'var(--muted-foreground)', fontSize: 12, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 2, fontFamily: 'JetBrains Mono', fontSize: 14 }} formatter={(value) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(Number(value))} />
        <Area type="monotone" dataKey="equity" stroke="var(--primary)" strokeWidth={2.5} fill="url(#equity-expand)" isAnimationActive animationDuration={500} animationEasing="ease-out" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function PnlChartExpand({ data, chartType = 'bar' }: { data: { date: string; pnl: number }[]; chartType?: 'bar' | 'area' }) {
  if (chartType === 'area') {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="pnl-expand" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" vertical={false} />
          <XAxis dataKey="date" tick={{ fontSize: 12, fontFamily: 'JetBrains Mono', fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={(v) => `$${v}`} tick={{ fontSize: 12, fontFamily: 'JetBrains Mono', fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 2, fontFamily: 'JetBrains Mono', fontSize: 14 }} formatter={(v) => { const n=Number(v); const a=new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(Math.abs(n)); return `${n>=0?"+":"-"}${a}`; }} />
          <Area type="monotone" dataKey="pnl" stroke="var(--primary)" strokeWidth={2.5} fill="url(#pnl-expand)" isAnimationActive animationDuration={500} animationEasing="ease-out" />
        </AreaChart>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -8 }}>
        <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" vertical={false} />
        <XAxis dataKey="date" tick={{ fontSize: 12, fontFamily: 'JetBrains Mono', fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
        <YAxis tickFormatter={(v) => `$${v}`} tick={{ fontSize: 12, fontFamily: 'JetBrains Mono', fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 2, fontFamily: 'JetBrains Mono', fontSize: 14 }} formatter={(v) => { const n=Number(v); const a=new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(Math.abs(n)); return `${n>=0?"+":"-"}${a}`; }} />
        <Bar dataKey="pnl" radius={[2, 2, 0, 0]} isAnimationActive animationDuration={500} animationEasing="ease-out">
          {data.map((d, i) => <Cell key={i} fill={d.pnl >= 0 ? 'var(--profit)' : 'var(--loss)'} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
