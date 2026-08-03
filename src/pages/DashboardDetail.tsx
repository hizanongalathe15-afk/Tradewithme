import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BarChart3, CircleDollarSign, DollarSign, RefreshCw, ShieldAlert, TrendingUp, Wallet } from 'lucide-react';
import api from '../lib/api';
import { formatCurrencyWithConversion, getStoredDisplayCurrency, setStoredDisplayCurrency, normalizeCurrencyCode } from '../lib/currency';
import { useCurrency } from '../lib/CurrencyContext';
import CurrencyPicker from '../components/CurrencyPicker';
import type { AccountInfo, Deal, LiveStatus, RiskMetrics, Summary } from '../lib/types';
import { formatWithTimezone, getPreferredTimeZone } from '../lib/timezone';

const money = (value = 0, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);

const fmtDollar = (n: number, currency = 'USD') => `${n >= 0 ? '+' : ''}${money(Math.abs(n), currency)}`;

const date = (time: number, timezone?: string | null) =>
  formatWithTimezone(time * 1000, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }, timezone);

export default function DashboardDetail() {
  const { view } = useParams<{ view: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const [risk, setRisk] = useState<RiskMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileTimezone, setProfileTimezone] = useState<string | null>(null);
  const [displayCurrency, setDisplayCurrency] = useState(getStoredDisplayCurrency('USD'));
  const { currency: ctxCurrency, setCurrency } = useCurrency();
  useEffect(() => {
    setDisplayCurrency(ctxCurrency);
  }, [ctxCurrency]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [summaryRes, dealsRes, statusRes, riskRes, accountRes, meRes] = await Promise.all([
          api.summary(),
          api.deals({ from: 0, to: 9999999999 }),
          api.liveStatus(),
          api.riskMetrics(),
          api.accountInfo(),
          api.me(),
        ]);
        if (!mounted) return;
        setSummary(summaryRes);
        setDeals(dealsRes);
        setStatus(statusRes);
        setRisk(riskRes);
        setAccount(accountRes);
        setProfileTimezone(meRes.profile.timezone || null);
      } catch (error) {
        console.error(error);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const liveAccount = account?.connections?.[0];
  const floatingPl = liveAccount?.floatingPl ?? null;
  const title = useMemo(() => {
    const map: Record<string, string> = {
      balance: 'Balance detail',
      equity: 'Equity detail',
      margin: 'Free margin detail',
      marginLevel: 'Margin level detail',
      pnl: 'Net P&L detail',
      winrate: 'Win-rate detail',
      exposure: 'Exposure detail',
      var: 'Value at risk detail',
      performance: 'Performance breakdown',
    };
    return map[view || 'performance'] || 'Dashboard detail';
  }, [view]);

  const subtitle = useMemo(() => {
    const map: Record<string, string> = {
      balance: 'Live account balance from MT5 plus the equivalent in your preferred currency.',
      equity: 'Live equity including floating P&L and the live FX conversion.',
      margin: 'Available margin and the amount still protected by your account buffer.',
      marginLevel: 'Margin pressure indicator from the terminal with conversion context.',
      pnl: 'Net and realized performance across your complete trade history.',
      winrate: 'Closed-trade quality and statistical performance in your chosen display currency.',
      exposure: 'Current risk exposure and the live notional impact on your account.',
      var: 'Current downside-risk estimate with conversion to your display currency.',
      performance: 'A full breakdown of recent momentum, symbols, and winners.',
    };
    return map[view || 'performance'] || 'Full dashboard insight';
  }, [view]);

  const baseCurrency = normalizeCurrencyCode(liveAccount?.account_currency || 'USD');
  const displayInfo = formatCurrencyWithConversion(
    view === 'balance'
      ? liveAccount?.balance
      : view === 'equity'
        ? liveAccount?.equity
        : view === 'margin'
          ? liveAccount?.marginFree
          : view === 'marginLevel'
            ? liveAccount?.marginLevel
            : view === 'pnl'
              ? summary?.netProfit
              : view === 'winrate'
                ? summary?.winRatePct
                : view === 'exposure'
                  ? risk?.totalExposure
                  : view === 'var'
                    ? risk?.var95
                    : summary?.netProfit,
    baseCurrency,
    displayCurrency
  );

  const details = useMemo(() => {
    const base = [
      { label: 'Account currency', value: baseCurrency },
      { label: 'Display currency', value: displayCurrency },
      { label: 'FX rate', value: `${displayInfo.rate.toFixed(2)} ${displayCurrency}/${baseCurrency}` },
      { label: 'Opened trades', value: String(account?.openPositions || 0) },
      { label: 'Pending orders', value: String(account?.pendingOrders || 0) },
      { label: 'MT5 heartbeat', value: status?.connected ? 'Connected' : 'Awaiting heartbeat' },
    ];

    if (view === 'pnl') {
      return [
        ...base,
        { label: 'Net P&L', value: fmtDollar(summary?.netProfit || 0, displayCurrency) },
        { label: 'Largest win', value: fmtDollar(summary?.largestWin || 0, displayCurrency) },
        { label: 'Largest loss', value: fmtDollar(summary?.largestLoss || 0, displayCurrency) },
      ];
    }

    if (view === 'winrate') {
      return [
        ...base,
        { label: 'Win rate', value: `${(summary?.winRatePct || 0).toFixed(1)}%` },
        { label: 'Profit factor', value: (summary?.profitFactor || 0).toFixed(2) },
        { label: 'Closed trades', value: String(summary?.closedTrades || 0) },
      ];
    }

    if (view === 'exposure') {
      return [
        ...base,
        { label: 'Exposure', value: `${(risk?.totalExposure || 0).toFixed(2)} lots` },
        { label: 'Realized risk', value: money(risk?.totalRisk || 0, displayCurrency) },
        { label: 'Max theoretical loss', value: money(risk?.maxTheoreticalLoss || 0, displayCurrency) },
      ];
    }

    if (view === 'var') {
      return [
        ...base,
        { label: 'VaR 95%', value: money(risk?.var95 || 0, displayCurrency) },
        { label: 'VaR 99%', value: money(risk?.var99 || 0, displayCurrency) },
        { label: 'Risk per trade', value: money(risk?.riskPerTrade || 0, displayCurrency) },
      ];
    }

    return [
      ...base,
      { label: 'Balance', value: money(liveAccount?.balance || 0, displayCurrency) },
      { label: 'Equity', value: money(liveAccount?.equity || 0, displayCurrency) },
      { label: 'Floating P&L', value: money(floatingPl || 0, displayCurrency) },
      { label: 'Margin free', value: money(liveAccount?.marginFree || 0, displayCurrency) },
    ];
  }, [account, baseCurrency, displayCurrency, displayInfo.rate, floatingPl, risk, status, summary, view]);

  const recentDeals = useMemo(() => [...deals].slice(0, 8), [deals]);

  const handleCurrencyChange = (currency: string) => {
    setDisplayCurrency(currency);
    setStoredDisplayCurrency(currency);
    setCurrency(currency);
  };

  return (
    <div className="space-y-6">
      <header className="border border-[color:var(--border)] bg-[color:var(--card)] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <button type="button" onClick={() => navigate('/dashboard')} className="rounded-full border border-[color:var(--border)] p-2 text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]">
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.28em] text-[color:var(--primary)]">Dashboard detail</div>
              <h1 className="mt-1 text-2xl font-semibold text-[color:var(--foreground)]">{title}</h1>
              <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">{subtitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CurrencyPicker />
            <select value={displayCurrency} onChange={(event) => handleCurrencyChange(event.target.value)} className="border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2 text-sm text-[color:var(--foreground)] sr-only" aria-hidden>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
              <option value="KES">KES</option>
            </select>
            <button type="button" onClick={() => navigate('/analytics')} className="inline-flex items-center gap-2 border border-[color:var(--border)] px-3 py-2 text-sm font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]">
              <BarChart3 className="h-4 w-4" />
              Full analytics
            </button>
            <Link to="/activity" className="inline-flex items-center gap-2 border border-[color:var(--border)] px-3 py-2 text-sm font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]">
              <TrendingUp className="h-4 w-4" />
              Activity log
            </Link>
          </div>
        </div>
      </header>

      <section className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="border border-[color:var(--border)] bg-[color:var(--card)] p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.24em] text-[color:var(--muted-foreground)]">Live value</div>
              <div className="mt-2 text-3xl font-semibold text-[color:var(--foreground)]">{displayInfo.formatted}</div>
              <div className="mt-2 text-sm text-[color:var(--muted-foreground)]">{displayInfo.originalFormatted} in {baseCurrency}</div>
            </div>
            <div className="rounded-2xl border border-[color:var(--primary)]/30 bg-[color:var(--primary)]/10 p-3 text-[color:var(--primary)]">
              <CircleDollarSign className="h-7 w-7" />
            </div>
          </div>
          <div className="mt-4 rounded-2xl border border-[color:var(--border)] bg-[color:var(--background)] p-4">
            <div className="text-xs font-mono uppercase tracking-[0.24em] text-[color:var(--muted-foreground)]">Conversion note</div>
            <div className="mt-2 text-sm text-[color:var(--foreground)]">{displayInfo.rateLabel} · Real-time conversion view for this account snapshot.</div>
          </div>
        </div>
        <div className="border border-[color:var(--border)] bg-[color:var(--card)] p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.24em] text-[color:var(--muted-foreground)]">Account context</div>
              <div className="mt-2 text-lg font-semibold text-[color:var(--foreground)]">MT5 live snapshot</div>
            </div>
            <div className="rounded-2xl border border-[color:var(--border)] p-3 text-[color:var(--muted-foreground)]">
              <Wallet className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4 space-y-3">
            {details.map((item) => (
              <div key={item.label} className="flex items-center justify-between border-b border-[color:var(--border)] pb-3 text-sm">
                <span className="text-[color:var(--muted-foreground)]">{item.label}</span>
                <span className="font-mono text-[color:var(--foreground)]">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[1fr_0.9fr]">
        <div className="border border-[color:var(--border)] bg-[color:var(--card)] p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.24em] text-[color:var(--muted-foreground)]">Recent deals</div>
              <div className="mt-1 text-sm text-[color:var(--muted-foreground)]">The latest trades captured from your connected MT5 account.</div>
            </div>
            <button type="button" onClick={() => navigate('/activity')} className="inline-flex items-center gap-2 border border-[color:var(--border)] px-3 py-2 text-sm font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]">
              <RefreshCw className="h-4 w-4" />
              Open activity
            </button>
          </div>
          <div className="mt-4 space-y-2">
            {recentDeals.length ? recentDeals.map((deal) => {
              const net = (deal.profit || 0) + (deal.commission || 0) + (deal.swap || 0);
              return (
                <div key={`${deal.ticket}-${deal.time}`} className="flex items-center justify-between rounded-xl border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-3">
                  <div>
                    <div className="font-mono text-sm text-[color:var(--foreground)]">{deal.symbol || '—'}</div>
                    <div className="mt-1 text-xs text-[color:var(--muted-foreground)]">{deal.type || 'UNKNOWN'} · {date(deal.time, profileTimezone)}</div>
                  </div>
                  <div className={`font-mono text-sm font-semibold ${net >= 0 ? 'text-[color:var(--profit)]' : 'text-[color:var(--loss)]'}`}>{money(net, displayCurrency)}</div>
                </div>
              );
            }) : <div className="rounded-xl border border-dashed border-[color:var(--border)] p-4 text-sm text-[color:var(--muted-foreground)]">No trades have arrived yet for this view.</div>}
          </div>
        </div>

        <div className="border border-[color:var(--border)] bg-[color:var(--card)] p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.24em] text-[color:var(--muted-foreground)]">Performance story</div>
              <div className="mt-1 text-sm text-[color:var(--muted-foreground)]">Facts that matter for this metric and how it compares to your account.</div>
            </div>
            <div className="rounded-2xl border border-[color:var(--border)] p-3 text-[color:var(--muted-foreground)]">
              <ShieldAlert className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4 space-y-3">
            <div className="rounded-xl border border-[color:var(--border)] bg-[color:var(--background)] p-3">
              <div className="text-xs font-mono uppercase tracking-[0.24em] text-[color:var(--muted-foreground)]">Converted view</div>
              <div className="mt-2 text-sm text-[color:var(--foreground)]">{displayInfo.formatted} is the same figure shown in your selected display currency.</div>
            </div>
            <div className="rounded-xl border border-[color:var(--border)] bg-[color:var(--background)] p-3">
              <div className="text-xs font-mono uppercase tracking-[0.24em] text-[color:var(--muted-foreground)]">Base account view</div>
              <div className="mt-2 text-sm text-[color:var(--foreground)]">{displayInfo.originalFormatted} remains the raw account value in {baseCurrency}.</div>
            </div>
            <div className="rounded-xl border border-[color:var(--border)] bg-[color:var(--background)] p-3">
              <div className="text-xs font-mono uppercase tracking-[0.24em] text-[color:var(--muted-foreground)]">Next action</div>
              <div className="mt-2 text-sm text-[color:var(--foreground)]">Use the currency selector to view balances and risk in KES for easier reading if you prefer Kenyan shillings.</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
