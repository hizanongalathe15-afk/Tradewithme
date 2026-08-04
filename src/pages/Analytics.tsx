import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Legend,
  Label,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, CalendarDays, Clock, Gauge, TrendingDown, TrendingUp } from 'lucide-react';
import api from '../lib/api';
import { useCurrency } from '../lib/CurrencyContext';
import type { AccountInfo, AdvancedStats, RiskMetrics, SymbolAnalysis, TimeAnalysis } from '../lib/types';

const pct = (value = 0) => `${value.toFixed(1)}%`;
const chartTooltipStyle = {
  background: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  boxShadow: '0 16px 36px rgba(0,0,0,.22)',
  fontFamily: 'JetBrains Mono',
  fontSize: 12,
};

export function buildDistributionBins(values: number[]) {
  const bins = [
    { label: '< -100', min: -Infinity, max: -100, count: 0 },
    { label: '-100 to -1', min: -100, max: -1, count: 0 },
    { label: '0 to 49', min: 0, max: 49, count: 0 },
    { label: '50 to 99', min: 50, max: 99, count: 0 },
    { label: '100+', min: 100, max: Infinity, count: 0 },
  ];

  for (const value of values.filter((v) => Number.isFinite(v))) {
    const match = bins.find((bin) => value >= bin.min && value <= bin.max);
    if (match) match.count += 1;
  }

  return bins;
}

export default function Analytics() {
  const { format: money } = useCurrency();
  const [advanced, setAdvanced] = useState<AdvancedStats | null>(null);
  const [time, setTime] = useState<TimeAnalysis | null>(null);
  const [symbols, setSymbols] = useState<SymbolAnalysis | null>(null);
  const [risk, setRisk] = useState<RiskMetrics | null>(null);
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const [a, t, s, r, accountInfo] = await Promise.all([
          api.advancedStats(),
          api.timeAnalysis(),
          api.symbolAnalysis(),
          api.riskMetrics(),
          api.accountInfo(),
        ]);
        if (!mounted) return;
        setAdvanced(a);
        setTime(t);
        setSymbols(s);
        setRisk(r);
        setAccount(accountInfo);
      } catch (err) {
        if (mounted) setError(err instanceof Error ? err.message : 'Could not load analytics');
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    // Keep visualisations aligned with new deals and the current MT5 snapshot
    // without requiring the trader to reload the analytics page.
    const interval = window.setInterval(load, 15000);
    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, []);

  const dailyData = useMemo(() => time?.daily || [], [time]);
  const hourlyData = useMemo(() => time?.hourly || [], [time]);
  const monthlyData = useMemo(() => time?.monthly || [], [time]);
  const dayOfWeek = useMemo(() => time?.dayOfWeek || [], [time]);
  const symbolPie = useMemo(
    () => (symbols?.symbols || []).filter((s) => s.net !== 0).map((s) => ({ name: s.symbol, value: Math.abs(s.net), net: s.net })),
    [symbols]
  );
  const equityTrend = useMemo(() => {
    let running = 0;
    return dailyData.map((day) => {
      running += day.profit;
      return { ...day, cumulative: running };
    });
  }, [dailyData]);
  const monthlyContribution = useMemo(() => {
    let running = 0;
    return monthlyData.map((month) => {
      const delta = Number(month.profit || 0);
      running += delta;
      return { ...month, delta, cumulative: running };
    });
  }, [monthlyData]);
  const riskRewardBubble = useMemo(
    () =>
      (symbols?.symbols || []).map((s) => ({
        name: s.symbol,
        risk: Math.max(1, s.totalVolume),
        reward: s.net,
        size: Math.max(6, Math.min(24, s.trades * 2 + 4)),
      })),
    [symbols]
  );
  const distributionData = useMemo(() => buildDistributionBins(dailyData.map((day) => day.profit)), [dailyData]);
  const liveAccount = account?.connections?.[0];
  const accountCurrency = liveAccount?.account_currency || 'USD';
  const initialDeposit = Number(liveAccount?.initialBalance || 0);
  const currentBalance = Number(liveAccount?.balance || 0);
  const balanceDelta = useMemo(() => currentBalance - initialDeposit, [currentBalance, initialDeposit]);
  const fmtDollar = (n: number) => `${n >= 0 ? '+' : ''}${money(Math.abs(n))}`;
  const fmtAccountPnl = (n: number) => `${n >= 0 ? '+' : '-'}${money(Math.abs(n), { fromCurrency: accountCurrency })}`;

  if (loading) {
    return <div className="grid min-h-[60vh] place-items-center font-mono text-[color:var(--muted-foreground)]">Loading analytics…</div>;
  }

  if (error) {
    return (
      <div className="border border-[color:var(--loss)]/30 bg-[color:var(--loss)]/10 px-4 py-3 text-sm text-[color:var(--loss)]">{error}</div>
    );
  }

  return (
    <div>
      <header className="mb-7">
        <p className="mb-1 text-xs font-mono uppercase tracking-[.2em] text-[color:var(--primary)]">Analytics</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl text-[color:var(--foreground)]">Deep performance insights</h1>
        <p className="mt-2 text-sm text-[color:var(--muted-foreground)]">Advanced statistics, time-based analysis, symbols, and risk.</p>
      </header>

      <section className="mb-6 grid gap-3 lg:grid-cols-3">
        <div className="border border-[color:var(--border)] bg-[color:var(--card)] p-5">
          <div className="text-xs font-mono uppercase tracking-widest text-[color:var(--muted-foreground)]">Initial deposit</div>
          <div className="mt-2 text-2xl font-semibold tracking-tight font-mono text-[color:var(--foreground)]">{money(initialDeposit, { fromCurrency: accountCurrency })}</div>
          <div className="mt-1 text-xs text-[color:var(--muted-foreground)]">First funding amount captured from MT5</div>
        </div>
        <div className="border border-[color:var(--border)] bg-[color:var(--card)] p-5">
          <div className="text-xs font-mono uppercase tracking-widest text-[color:var(--muted-foreground)]">Current balance</div>
          <div className="mt-2 text-2xl font-semibold tracking-tight font-mono text-[color:var(--profit)]">{money(currentBalance, { fromCurrency: accountCurrency })}</div>
          <div className="mt-1 text-xs text-[color:var(--muted-foreground)]">Current balance reported by MT5</div>
        </div>
        <div className="border border-[color:var(--border)] bg-[color:var(--card)] p-5">
          <div className="text-xs font-mono uppercase tracking-widest text-[color:var(--muted-foreground)]">Net change</div>
          <div className={`mt-2 text-2xl font-semibold tracking-tight font-mono ${balanceDelta >= 0 ? 'text-[color:var(--profit)]' : 'text-[color:var(--loss)]'}`}>{fmtAccountPnl(balanceDelta)}</div>
          <div className="mt-1 text-xs text-[color:var(--muted-foreground)]">Difference between your deposit and current balance</div>
        </div>
      </section>

      {/* Advanced metric cards */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Activity} label="Closed trades" value={String(advanced?.closedTrades || 0)} sub={`${advanced?.wins || 0}W / ${advanced?.losses || 0}L / ${advanced?.breakeven || 0}BE`} />
        <StatCard icon={TrendingUp} label="Max drawdown" value={money(advanced?.maxDrawdown)} sub={`Recovery factor ${(advanced?.recoveryFactor || 0).toFixed(2)}`} positive={false} />
        <StatCard icon={TrendingDown} label="Best / worst trade" value={fmtDollar(advanced?.bestTrade || 0)} sub={`${money(advanced?.worstTrade)} worst`} />
        <StatCard icon={Clock} label="Avg duration" value={`${(advanced?.avgDurationMin || 0).toFixed(0)} min`} sub={`Sharpe ${(advanced?.sharpeRatio || 0).toFixed(2)}`} />
      </section>

      <section className="mt-6 grid gap-3 xl:grid-cols-2">
        {/* Daily P/L */}
        <ChartCard title="Daily P/L" subtitle="Net profit per day" icon={CalendarDays}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={dailyData}>
              <defs>
                <linearGradient id="daily-profit" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#5eead4" /><stop offset="1" stopColor="#059669" /></linearGradient>
                <linearGradient id="daily-loss" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fb7185" /><stop offset="1" stopColor="#e11d48" /></linearGradient>
              </defs>
              <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" vertical={false} />
              <XAxis dataKey="date" tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} minTickGap={30} />
              <YAxis tickFormatter={(v) => `$${v}`} tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} width={60} />
              <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.65} />
              <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'var(--secondary)' }} formatter={(v) => money(Number(v))} />
              <Bar dataKey="profit" radius={[6, 6, 2, 2]} maxBarSize={42}>
                {dailyData.map((d, i) => (
                  <Cell key={i} fill={d.profit >= 0 ? 'url(#daily-profit)' : 'url(#daily-loss)'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Monthly P/L */}
        <ChartCard title="Monthly performance" subtitle="Month-by-month breakdown" icon={Gauge}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={monthlyData}>
              <defs>
                <linearGradient id="monthly-profit" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#a78bfa" /><stop offset="1" stopColor="#6d28d9" /></linearGradient>
                <linearGradient id="monthly-loss" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fb7185" /><stop offset="1" stopColor="#e11d48" /></linearGradient>
              </defs>
              <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" vertical={false} />
              <XAxis dataKey="month" tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} minTickGap={20} />
              <YAxis tickFormatter={(v) => `$${v}`} tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} width={60} />
              <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.65} />
              <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'var(--secondary)' }} formatter={(v) => money(Number(v))} />
              <Bar dataKey="profit" radius={[6, 6, 2, 2]} maxBarSize={54}>
                {monthlyData.map((d, i) => (
                  <Cell key={i} fill={d.profit >= 0 ? 'url(#monthly-profit)' : 'url(#monthly-loss)'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Hourly heatmap-ish bars */}
        <ChartCard title="Best hours" subtitle="Profit by hour of day (UTC)" icon={Clock}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={hourlyData}>
              <defs><linearGradient id="hourly-profit" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#60a5fa"/><stop offset="1" stopColor="#2563eb"/></linearGradient><linearGradient id="hourly-loss" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fb7185"/><stop offset="1" stopColor="#e11d48"/></linearGradient></defs>
              <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" vertical={false} />
              <XAxis dataKey="hour" tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => `$${v}`} tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} width={60} />
              <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.65} />
              <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'var(--secondary)' }} formatter={(v) => money(Number(v))} />
              <Bar dataKey="profit" radius={[5, 5, 2, 2]} maxBarSize={28}>
                {hourlyData.map((d, i) => (
                  <Cell key={i} fill={d.profit >= 0 ? 'url(#hourly-profit)' : 'url(#hourly-loss)'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Day of week */}
        <ChartCard title="Day of week" subtitle="Profit by weekday" icon={CalendarDays}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={dayOfWeek}>
              <defs><linearGradient id="weekday-profit" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#5eead4"/><stop offset="1" stopColor="#0891b2"/></linearGradient><linearGradient id="weekday-loss" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fb7185"/><stop offset="1" stopColor="#be123c"/></linearGradient></defs>
              <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" vertical={false} />
              <XAxis dataKey="day" tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => `$${v}`} tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} width={60} />
              <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.65} />
              <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'var(--secondary)' }} formatter={(v) => money(Number(v))} />
              <Bar dataKey="profit" radius={[6, 6, 2, 2]} maxBarSize={46}>
                {dayOfWeek.map((d, i) => (
                  <Cell key={i} fill={d.profit >= 0 ? 'url(#weekday-profit)' : 'url(#weekday-loss)'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </section>

      <section className="mt-6 grid gap-3 xl:grid-cols-2">
        {/* Symbol pie */}
        <ChartCard title="Profit by symbol" subtitle="Net profit distribution">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <defs>
                  <filter id="pie-depth" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="8" floodOpacity="0.32" /></filter>
                  <linearGradient id="pie-primary" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#22d3ee" /><stop offset="1" stopColor="#4c8ef7" /></linearGradient>
                  <linearGradient id="pie-purple" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#a78bfa" /><stop offset="1" stopColor="#7c3aed" /></linearGradient>
                  <linearGradient id="pie-profit" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#34d399" /><stop offset="1" stopColor="#059669" /></linearGradient>
                  <linearGradient id="pie-amber" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fbbf24" /><stop offset="1" stopColor="#d97706" /></linearGradient>
                  <linearGradient id="pie-pink" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f472b6" /><stop offset="1" stopColor="#db2777" /></linearGradient>
                  <linearGradient id="pie-blue" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#60a5fa" /><stop offset="1" stopColor="#2563eb" /></linearGradient>
                </defs>
                <Pie data={symbolPie} dataKey="value" nameKey="name" cx="42%" cy="50%" innerRadius={62} outerRadius={98} paddingAngle={3} cornerRadius={8} stroke="var(--card)" strokeWidth={3} filter="url(#pie-depth)">
                  {symbolPie.map((_, i) => (
                    <Cell key={i} fill={['url(#pie-primary)', 'url(#pie-purple)', 'url(#pie-profit)', 'url(#pie-amber)', 'url(#pie-pink)', 'url(#pie-blue)'][i % 6]} />
                  ))}
                  <Label
                    value={symbolPie.length ? `${symbolPie.length}` : '0'}
                    position="center"
                    fill="var(--foreground)"
                    fontSize={30}
                    fontWeight={700}
                    fontFamily="DM Sans"
                  />
                  <Label
                    value="symbols"
                    position="center"
                    dy={22}
                    fill="var(--muted-foreground)"
                    fontSize={10}
                    fontWeight={500}
                    fontFamily="DM Sans"
                    letterSpacing={2}
                  />
                </Pie>
                <Tooltip
                  contentStyle={chartTooltipStyle}
                  formatter={(_v, _name, item) => {
                    const net = Number(item?.payload?.net ?? 0);
                    const total = symbolPie.reduce((sum, s) => sum + Math.abs(s.value), 0) || 1;
                    const share = ((Math.abs(net) / total) * 100).toFixed(1);
                    return [`${money(net)} · ${share}%`, item?.payload?.name];
                  }}
                />
                <Legend
                  layout="vertical"
                  verticalAlign="middle"
                  align="right"
                  iconType="circle"
                  iconSize={9}
                  wrapperStyle={{ fontSize: 11, fontFamily: 'DM Sans', maxWidth: '42%', paddingLeft: 8 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        {/* Symbol table */}
        <ChartCard title="Symbol breakdown" subtitle="Performance by market">
          <div className="space-y-2">
            {(symbols?.symbols || []).length === 0 && (
              <div className="grid min-h-28 place-items-center border border-dashed border-[color:var(--border)] text-sm text-[color:var(--muted-foreground)]">
                No closed trades yet.
              </div>
            )}
            {(symbols?.symbols || []).slice(0, 8).map((s) => (
              <div key={s.symbol} className="flex items-center justify-between border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2.5 hover:bg-[color:var(--secondary)] transition-colors">
                <div>
                  <div className="font-mono text-sm text-[color:var(--foreground)]">{s.symbol}</div>
                  <div className="text-xs font-mono text-[color:var(--muted-foreground)]">
                    {s.trades} trades · {s.wins}W {s.losses}L · {s.totalVolume.toFixed(2)} lots
                  </div>
                </div>
                <div className={`font-mono font-semibold ${s.net >= 0 ? 'text-[color:var(--profit)]' : 'text-[color:var(--loss)]'}`}>{fmtDollar(s.net)}</div>
              </div>
            ))}
          </div>
        </ChartCard>
      </section>

      {/* Risk section */}
      <section className="mt-6 grid gap-3 xl:grid-cols-2">
        <ChartCard title="Equity progression" subtitle="Cumulative daily P/L from the last closed sessions" icon={TrendingUp}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={equityTrend}>
                <defs>
                  <linearGradient id="equity-depth" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#8b5cf6" stopOpacity={0.42}/><stop offset="1" stopColor="#8b5cf6" stopOpacity={0}/></linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} minTickGap={20} />
                <YAxis tickFormatter={(v) => `$${v}`} tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} width={60} />
                <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.65} />
                <Tooltip contentStyle={chartTooltipStyle} cursor={{ stroke: 'var(--primary)', strokeDasharray: '3 3' }} formatter={(v) => money(Number(v))} />
                <Area type="monotone" dataKey="cumulative" stroke="#8b5cf6" strokeWidth={2.5} fill="url(#equity-depth)" dot={false} activeDot={{ r: 5, strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Monthly contribution" subtitle="Bar and cumulative trend for each month" icon={Gauge}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlyContribution}>
                <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} minTickGap={20} />
                <YAxis tickFormatter={(v) => `$${v}`} tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} width={60} />
                <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.65} />
                <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 2, fontFamily: 'JetBrains Mono', fontSize: 12 }} formatter={(v) => money(Number(v))} />
                <Bar dataKey="delta" radius={[1, 1, 0, 0]}>
                  {monthlyContribution.map((item, index) => (
                    <Cell key={index} fill={item.delta >= 0 ? 'var(--profit)' : 'var(--loss)'} />
                  ))}
                </Bar>
                <Line type="monotone" dataKey="cumulative" stroke="#f59e0b" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </section>

      <section className="mt-6 grid gap-3 xl:grid-cols-2">
        <ChartCard title="Risk/reward profile" subtitle="Volume vs. realized profit by symbol" icon={Activity}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart>
                <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" vertical={false} />
                <XAxis type="number" dataKey="risk" name="Volume" tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                <YAxis type="number" dataKey="reward" name="Profit" tickFormatter={(v) => `$${v}`} tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} width={60} />
                <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 2, fontFamily: 'JetBrains Mono', fontSize: 12 }} formatter={(value, name) => (name === 'reward' ? money(Number(value)) : value)} />
                <Scatter name="Symbols" data={riskRewardBubble} fill="var(--primary)" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="P/L distribution" subtitle="Daily performance clusters" icon={CalendarDays}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distributionData}>
                <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="2 4" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} width={40} />
                <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 2, fontFamily: 'JetBrains Mono', fontSize: 12 }} />
                <Bar dataKey="count" radius={[1, 1, 0, 0]} fill="#8b5cf6" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </section>

      <section className="mt-6 border border-[color:var(--border)] bg-[color:var(--card)] p-5">
        <div className="mb-4">
          <h2 className="font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">Risk metrics</h2>
          <p className="mt-1 text-xs text-[color:var(--muted-foreground)]">Value at Risk, exposure, and risk per trade</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <RiskCard label="Total exposure" value={`${(risk?.totalExposure || 0).toFixed(2)} lots`} />
          <RiskCard label="Realized risk" value={money(risk?.totalRisk)} />
          <RiskCard label="VaR (95%)" value={money(risk?.var95)} />
          <RiskCard label="VaR (99%)" value={money(risk?.var99)} />
          <RiskCard label="Max theoretical loss" value={money(risk?.maxTheoreticalLoss)} />
          <RiskCard label="Risk per trade" value={pct(risk?.riskPerTrade)} />
          <RiskCard label="Avg trade risk" value={money(risk?.avgTradeRisk)} />
          <RiskCard label="Open positions" value={String(risk?.openPositions || 0)} />
        </div>
      </section>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  positive = true,
}: {
  icon: typeof Activity;
  label: string;
  value: string;
  sub: string;
  positive?: boolean;
}) {
  return (
    <div className="border border-[color:var(--border)] bg-[color:var(--card)] p-4 flex flex-col gap-3 hover:border-[color:var(--primary)] transition-colors duration-150">
      <div className="flex items-center justify-between">
        <span className="text-xs font-mono uppercase tracking-widest text-[color:var(--muted-foreground)]">{label}</span>
        <Icon className={`h-4 w-4 ${positive ? 'text-[color:var(--profit)]' : 'text-[color:var(--loss)]'}`} />
      </div>
      <div>
        <div className="text-2xl font-semibold tracking-tight font-mono text-[color:var(--foreground)]">{value}</div>
        <div className="text-xs font-mono text-[color:var(--muted-foreground)] mt-0.5">{sub}</div>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  icon: Icon,
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: typeof Activity;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-[color:var(--border)] bg-[color:var(--card)]">
      <div className="flex items-center gap-2 border-b border-[color:var(--border)] px-4 py-3">
        {Icon && <Icon className="h-4 w-4 text-[color:var(--primary)]" />}
        <div>
          <h2 className="font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">{title}</h2>
          {subtitle && <p className="text-xs text-[color:var(--muted-foreground)]">{subtitle}</p>}
        </div>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function RiskCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-[color:var(--border)] bg-[color:var(--background)] p-4">
      <div className="text-xs font-mono uppercase tracking-widest text-[color:var(--muted-foreground)]">{label}</div>
      <div className="mt-1 text-lg font-semibold font-mono text-[color:var(--foreground)]">{value}</div>
    </div>
  );
}
