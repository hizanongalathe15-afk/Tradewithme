import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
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
  ChevronRight,
  CircleDollarSign,
  Download,
  Link2,
  Radio,
  RefreshCw,
  ShieldAlert,
  Target,
  Wallet,
} from 'lucide-react';
import api from '../lib/api';
import { apiUrl } from '../lib/config';
import type { AccountInfo, Deal, LiveStatus, Mt5Connection, RiskMetrics, Summary } from '../lib/types';
import { useAuth } from '../lib/AuthContext';
import { useNotifications } from '../lib/NotificationContext';
import Logo from '../components/Logo';
import { formatWithTimezone, getPreferredTimeZone, setPreferredTimeZone } from '../lib/timezone';

const money = (value = 0) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value);
const clock = (time?: number | null, timezone?: string | null) =>
  time
    ? formatWithTimezone(time * 1000, { hour: '2-digit', minute: '2-digit', second: '2-digit' }, timezone)
    : 'Waiting for MT5';
const date = (time: number, timezone?: string | null) =>
  formatWithTimezone(time * 1000, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }, timezone);

export default function Dashboard() {
  const { user } = useAuth();
  const { unreadCount: unread } = useNotifications();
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

   const refresh = useCallback(async (silent = false) => {
     if (!silent) setLoading(true);
     try {
       const [summaryRes, dealsRes, statusRes, riskRes, connectionsRes, accountRes, unreadRes] = await Promise.all([
         api.summary(),
         api.deals({ from: 0, to: 9999999999 }),
         api.liveStatus(),
         api.riskMetrics(),
         api.listConnections(),
         api.accountInfo(),
         api.me(),
       ]);
       const nextTimezone = unreadRes.profile?.timezone || null;
       setProfileTimezone(nextTimezone);
       if (nextTimezone) setPreferredTimeZone(nextTimezone);
       setSummary(summaryRes);
       setDeals(dealsRes);
       setStatus(statusRes);
        setRisk(riskRes);
        setConnections(connectionsRes.connections);
        setAccount(accountRes);
       setLastRefresh(new Date());
       setNotice(
        statusRes.connected
          ? 'MT5 is connected and trade data is syncing live.'
          : 'Live monitoring is ready. Attach the MT5 expert to begin sync.'
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not refresh live data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = window.setInterval(() => refresh(true), 10000);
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

  return (
    <div>
      {/* Header */}
      <header className="mb-7 flex flex-col gap-4 rounded-2xl border border-white/10 bg-slate-950/55 px-5 py-4 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Logo size={40} />
          <div>
            <div className="font-semibold tracking-tight">
              Welcome, {user?.email?.split('@')[0] || 'Trader'}
            </div>
            <div className="text-xs text-slate-400">Your private MetaTrader 5 intelligence workspace · {getPreferredTimeZone(profileTimezone)}</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
              connected
                ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                : 'border-amber-400/30 bg-amber-400/10 text-amber-200'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-300'}`} />
            {connected ? 'MT5 connected' : 'Awaiting MT5'}
          </span>
          <Link
            to="/notifications"
            className="relative rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/10"
            title="Alerts"
          >
            <Bell className="h-4 w-4" />
            {unread > 0 && (
              <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                {unread}
              </span>
            )}
          </Link>
          <button
            onClick={requestNotifications}
            className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/10"
            title="Enable desktop notifications"
          >
            <Bell className="h-4 w-4" />
          </button>
          <Link
            to="/settings"
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10"
            title="Share your trading journey"
          >
            <Link2 className="h-3.5 w-3.5" />
            Share
          </Link>
          <button
            onClick={() => refresh()}
            className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-100"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </header>

      {/* Live account — real balance & equity from MT5 heartbeats */}
      <section className="mb-6 rounded-2xl border border-white/10 bg-slate-950/60 p-5 shadow-2xl shadow-black/20 backdrop-blur-xl">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Live account</h2>
            <p className="mt-1 text-xs text-slate-400">Real-time balance and equity reported by your MT5 terminal every 30 seconds</p>
          </div>
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
              connected
                ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                : 'border-amber-400/30 bg-amber-400/10 text-amber-200'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-300'}`} />
            {connected ? 'Live' : 'Awaiting MT5'}
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <AccountCard
            icon={Wallet}
            label="Balance"
            value={account?.connections?.[0]?.balance ?? null}
            currency={account?.connections?.[0]?.account_currency || 'USD'}
            detail={
              account?.connections?.[0]?.lastUpdate
                ? `Updated ${clock(account.connections[0].lastUpdate, profileTimezone)}`
                : 'Waiting for first MT5 heartbeat'
            }
          />
          <AccountCard
            icon={Activity}
            label="Equity"
            value={account?.connections?.[0]?.equity ?? null}
            currency={account?.connections?.[0]?.account_currency || 'USD'}
            detail={`${account?.openPositions ?? 0} open positions`}
          />
          <AccountCard
            icon={CircleDollarSign}
            label="Free margin"
            value={account?.connections?.[0]?.marginFree ?? null}
            currency={account?.connections?.[0]?.account_currency || 'USD'}
            detail={
              account?.connections?.[0]?.margin != null
                ? `${money(account.connections[0].margin)} in use`
                : 'Waiting for MT5'
            }
          />
          <AccountCard
            icon={ShieldAlert}
            label="Margin level"
            value={account?.connections?.[0]?.marginLevel ?? null}
            currency={account?.connections?.[0]?.account_currency || 'USD'}
            suffix="%"
            detail={connected ? 'Live from MT5' : 'Awaiting MT5 heartbeat'}
          />
        </div>
      </section>

      <section className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[.2em] text-cyan-600 dark:text-cyan-300">Command center</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Your trading, in real time.</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{notice}</p>
        </div>
        <div className="text-sm text-slate-500 dark:text-slate-400">
          Last refresh <span className="text-slate-800 dark:text-slate-200">{lastRefresh ? formatWithTimezone(lastRefresh, { hour: '2-digit', minute: '2-digit', second: '2-digit' }, profileTimezone) : '—'}</span>
        </div>
      </section>

      {/* Metrics */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={CircleDollarSign} label="Net P&L" value={money(summary?.netProfit)} detail={`${summary?.closedTrades || 0} closed positions`} positive={pnlPositive} />
        <Metric icon={Target} label="Win rate" value={`${(summary?.winRatePct || 0).toFixed(1)}%`} detail={`${summary?.profitFactor?.toFixed(2) || '0.00'} profit factor`} positive={(summary?.winRatePct || 0) >= 50} />
        <Metric icon={Wallet} label="Exposure" value={`${(risk?.totalExposure || 0).toFixed(2)} lots`} detail={`${money(risk?.totalRisk)} realized risk`} positive />
        <Metric icon={ShieldAlert} label="Value at risk" value={money(risk?.var95)} detail={`Expectancy ${money(summary?.expectancy)}/trade`} positive={false} />
      </section>

      {/* Equity + Sync pulse */}
      <section className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,.7fr)]">
        <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-5 shadow-2xl shadow-black/20 backdrop-blur-xl">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <h2 className="font-semibold">Equity trajectory</h2>
              <p className="mt-1 text-xs text-slate-400">Cumulative net P&L from closed positions</p>
            </div>
            <div className={`flex items-center gap-1 text-sm font-semibold ${pnlPositive ? 'text-emerald-300' : 'text-rose-300'}`}>
              {pnlPositive ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
              {money(summary?.netProfit)}
            </div>
          </div>
          <div className="h-72">
            {chart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chart}>
                  <defs>
                    <linearGradient id="equity" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.42} />
                      <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#334155" strokeOpacity={0.32} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(value) => `$${value}`} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 10 }} formatter={(value) => money(Number(value))} />
                  <Area type="monotone" dataKey="equity" stroke="#22d3ee" strokeWidth={2.5} fill="url(#equity)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <Empty label="Your equity curve will appear after the first closed MT5 position syncs." />
            )}
          </div>
        </div>

        <aside className="rounded-2xl border border-white/10 bg-slate-950/60 p-5 backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Sync pulse</h2>
              <p className="mt-1 text-xs text-slate-400">Automatic MT5 connection tracking</p>
            </div>
            <Radio className={`h-5 w-5 ${connected ? 'text-emerald-300' : 'text-slate-500'}`} />
          </div>
          <div className="mt-6 space-y-4">
            <Pulse label="Terminal" value={status?.connections?.[0]?.terminal_version || 'MetaTrader 5'} />
            <Pulse label="Last heartbeat" value={clock(status?.connections?.[0]?.lastHeartbeat, profileTimezone)} />
            <Pulse label="Startup sync" value={`${status?.connections?.[0]?.synced_deals || 0} deals posted`} />
            <Pulse label="Account" value={status?.connections?.[0]?.account_login ? `#${status.connections[0].account_login}` : 'Awaiting account'} />
            <Pulse label="Server" value={status?.connections?.[0]?.account_server || '—'} />
            <Pulse label="EA version" value={status?.connections?.[0]?.ea_version || '—'} />
            <div className="rounded-xl border border-cyan-300/15 bg-cyan-300/5 p-3 text-xs leading-relaxed text-slate-300">
              Keep the TradeLogger expert attached to one MT5 chart. It syncs history once at launch, then sends live deals, account equity, and a heartbeat every 30 seconds.
            </div>
          </div>
        </aside>
      </section>

      {/* Symbols + Deals */}
      <section className="mt-6 grid gap-5 xl:grid-cols-[.8fr_1.2fr]">
        <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-5 backdrop-blur-xl">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Symbol performance</h2>
              <p className="mt-1 text-xs text-slate-400">Closed-position result by market</p>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-500" />
          </div>
          <div className="space-y-3">
            {summary?.bySymbol?.length ? (
              summary.bySymbol.slice(0, 5).map((item) => (
                <div key={item.symbol} className="flex items-center justify-between rounded-xl bg-white/[.035] px-3 py-3">
                  <div>
                    <div className="font-mono text-sm text-slate-100">{item.symbol}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      {item.trades} trades · {item.wins} winners
                    </div>
                  </div>
                  <div className={item.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{money(item.net)}</div>
                </div>
              ))
            ) : (
              <Empty label="No closed symbol data yet." />
            )}
          </div>
          {connections.length === 0 && (
            <div className="mt-4">
              <Link
                to="/connections"
                className="block rounded-xl border border-cyan-300/20 bg-cyan-300/5 p-4 text-center text-sm text-cyan-200 hover:bg-cyan-300/10"
              >
                Create your first MT5 connection to start syncing →
              </Link>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-5 backdrop-blur-xl">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Recent MT5 activity</h2>
              <p className="mt-1 text-xs text-slate-400">New data appears automatically every 10 seconds</p>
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </a>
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
                {deals.slice(0, 6).map((deal) => {
                  const net = (deal.profit || 0) + (deal.commission || 0) + (deal.swap || 0);
                  return (
                    <tr key={`${deal.ticket}-${deal.time}`} className="border-b border-white/[.06]">
                      <td className="py-3.5 font-mono text-slate-200">{deal.symbol}</td>
                      <td className="py-3.5">
                        <span
                          className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                            deal.type?.startsWith('BUY')
                              ? 'bg-emerald-400/10 text-emerald-300'
                              : deal.type?.startsWith('SELL')
                              ? 'bg-rose-400/10 text-rose-300'
                              : 'bg-slate-700/10 text-slate-300'
                          }`}
                        >
                          {deal.type || 'UNKNOWN'}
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
            {!deals.length && <Empty label="No deals received yet. Create a connection and launch MT5 with the expert enabled." />}
          </div>
        </div>
      </section>
    </div>
  );
}

function AccountCard({
  icon: Icon,
  label,
  value,
  currency,
  detail,
  suffix,
}: {
  icon: typeof Activity;
  label: string;
  value: number | null;
  currency: string;
  detail: string;
  suffix?: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[.03] p-4">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs text-slate-400">{label}</span>
        <Icon className="h-4 w-4 text-cyan-300" />
      </div>
      <div className="text-2xl font-semibold tracking-tight">
        {value != null
          ? new Intl.NumberFormat('en-US', {
              style: 'currency',
              currency: currency || 'USD',
              maximumFractionDigits: 2,
            }).format(Number(value)) + (suffix || '')
          : '—'}
      </div>
      <div className="mt-2 text-xs text-slate-500">{detail}</div>
    </div>
  );
}

function Metric({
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

function Pulse({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-white/[.07] pb-3 text-sm">
      <span className="text-slate-400">{label}</span>
      <span className="text-right text-slate-200">{value}</span>
    </div>
  );
}

function Empty({ label }: { label: string }) {
  return (
    <div className="grid min-h-28 place-items-center rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-slate-500">
      {label}
    </div>
  );
}

