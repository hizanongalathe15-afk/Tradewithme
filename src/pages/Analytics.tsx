import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, CalendarDays, Clock, Gauge, TrendingDown, TrendingUp } from 'lucide-react';
import api from '../lib/api';
import type { AdvancedStats, RiskMetrics, SymbolAnalysis, TimeAnalysis } from '../lib/types';

const money = (value = 0) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value);
const pct = (value = 0) => `${value.toFixed(1)}%`;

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
  const [advanced, setAdvanced] = useState<AdvancedStats | null>(null);
  const [time, setTime] = useState<TimeAnalysis | null>(null);
  const [symbols, setSymbols] = useState<SymbolAnalysis | null>(null);
  const [risk, setRisk] = useState<RiskMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [a, t, s, r] = await Promise.all([
          api.advancedStats(),
          api.timeAnalysis(),
          api.symbolAnalysis(),
          api.riskMetrics(),
        ]);
        if (!mounted) return;
        setAdvanced(a);
        setTime(t);
        setSymbols(s);
        setRisk(r);
      } catch (err) {
        if (mounted) setError(err instanceof Error ? err.message : 'Could not load analytics');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const dailyData = useMemo(() => time?.daily || [], [time]);
  const hourlyData = useMemo(() => time?.hourly || [], [time]);
  const monthlyData = useMemo(() => time?.monthly || [], [time]);
  const dayOfWeek = useMemo(() => time?.dayOfWeek || [], [time]);
  const symbolPie = useMemo(
    () => (symbols?.symbols || []).map((s) => ({ name: s.symbol, value: Math.max(0, s.net) })),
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

  if (loading) {
    return <div className="grid min-h-[60vh] place-items-center text-slate-400">Loading analytics…</div>;
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</div>
    );
  }

  return (
    <div>
      <header className="mb-7">
        <p className="mb-1 text-xs font-semibold uppercase tracking-[.2em] text-cyan-600 dark:text-cyan-300">Analytics</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Deep performance insights</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Advanced statistics, time-based analysis, symbols, and risk.</p>
      </header>

      {/* Advanced metric cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Activity} label="Closed trades" value={String(advanced?.closedTrades || 0)} sub={`${advanced?.wins || 0}W / ${advanced?.losses || 0}L / ${advanced?.breakeven || 0}BE`} />
        <StatCard icon={TrendingUp} label="Max drawdown" value={money(advanced?.maxDrawdown)} sub={`Recovery factor ${(advanced?.recoveryFactor || 0).toFixed(2)}`} positive={false} />
        <StatCard icon={TrendingDown} label="Best / worst trade" value={money(advanced?.bestTrade)} sub={`${money(advanced?.worstTrade)} worst`} />
        <StatCard icon={Clock} label="Avg duration" value={`${(advanced?.avgDurationMin || 0).toFixed(0)} min`} sub={`Sharpe ${(advanced?.sharpeRatio || 0).toFixed(2)}`} />
      </section>

      <section className="mt-6 grid gap-5 xl:grid-cols-2">
        {/* Daily P/L */}
        <ChartCard title="Daily P/L" subtitle="Net profit per day" icon={CalendarDays}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={dailyData}>
              <CartesianGrid stroke="#334155" strokeOpacity={0.32} vertical={false} />
              <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={30} />
              <YAxis tickFormatter={(v) => `$${v}`} tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} width={60} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 10 }} formatter={(v) => money(Number(v))} />
              <Bar dataKey="profit" radius={[4, 4, 0, 0]}>
                {dailyData.map((d, i) => (
                  <Cell key={i} fill={d.profit >= 0 ? '#10b981' : '#f43f5e'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Monthly P/L */}
        <ChartCard title="Monthly performance" subtitle="Month-by-month breakdown" icon={Gauge}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={monthlyData}>
              <CartesianGrid stroke="#334155" strokeOpacity={0.32} vertical={false} />
              <XAxis dataKey="month" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={20} />
              <YAxis tickFormatter={(v) => `$${v}`} tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} width={60} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 10 }} formatter={(v) => money(Number(v))} />
              <Bar dataKey="profit" radius={[4, 4, 0, 0]}>
                {monthlyData.map((d, i) => (
                  <Cell key={i} fill={d.profit >= 0 ? '#22d3ee' : '#fb7185'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Hourly heatmap-ish bars */}
        <ChartCard title="Best hours" subtitle="Profit by hour of day (UTC)" icon={Clock}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={hourlyData}>
              <CartesianGrid stroke="#334155" strokeOpacity={0.32} vertical={false} />
              <XAxis dataKey="hour" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => `$${v}`} tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} width={60} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 10 }} formatter={(v) => money(Number(v))} />
              <Bar dataKey="profit" radius={[4, 4, 0, 0]}>
                {hourlyData.map((d, i) => (
                  <Cell key={i} fill={d.profit >= 0 ? '#22d3ee' : '#fb7185'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Day of week */}
        <ChartCard title="Day of week" subtitle="Profit by weekday" icon={CalendarDays}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={dayOfWeek}>
              <CartesianGrid stroke="#334155" strokeOpacity={0.32} vertical={false} />
              <XAxis dataKey="day" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => `$${v}`} tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} width={60} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 10 }} formatter={(v) => money(Number(v))} />
              <Bar dataKey="profit" radius={[4, 4, 0, 0]}>
                {dayOfWeek.map((d, i) => (
                  <Cell key={i} fill={d.profit >= 0 ? '#10b981' : '#f43f5e'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </section>

      <section className="mt-6 grid gap-5 xl:grid-cols-2">
        {/* Symbol pie */}
        <ChartCard title="Profit by symbol" subtitle="Net profit distribution">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={symbolPie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={(e) => e.name}>
                  {symbolPie.map((_, i) => (
                    <Cell key={i} fill={['#22d3ee', '#a78bfa', '#34d399', '#fbbf24', '#f472b6', '#60a5fa'][i % 6]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 10 }} formatter={(v) => money(Number(v))} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        {/* Symbol table */}
        <ChartCard title="Symbol breakdown" subtitle="Performance by market">
          <div className="space-y-2">
            {(symbols?.symbols || []).length === 0 && (
              <div className="grid min-h-28 place-items-center rounded-xl border border-dashed border-white/10 text-sm text-slate-500">
                No closed trades yet.
              </div>
            )}
            {(symbols?.symbols || []).slice(0, 8).map((s) => (
              <div key={s.symbol} className="flex items-center justify-between rounded-lg bg-white/[.03] px-3 py-2.5">
                <div>
                  <div className="font-mono text-sm text-slate-100">{s.symbol}</div>
                  <div className="text-xs text-slate-500">
                    {s.trades} trades · {s.wins}W {s.losses}L · {s.totalVolume.toFixed(2)} lots
                  </div>
                </div>
                <div className={s.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{money(s.net)}</div>
              </div>
            ))}
          </div>
        </ChartCard>
      </section>

      {/* Risk section */}
      <section className="mt-6 grid gap-5 xl:grid-cols-2">
        <ChartCard title="Equity progression" subtitle="Cumulative daily P/L from the last closed sessions" icon={TrendingUp}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={equityTrend}>
                <CartesianGrid stroke="#334155" strokeOpacity={0.32} vertical={false} />
                <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={20} />
                <YAxis tickFormatter={(v) => `$${v}`} tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} width={60} />
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 10 }} formatter={(v) => money(Number(v))} />
                <Line type="monotone" dataKey="cumulative" stroke="#22d3ee" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Monthly contribution" subtitle="Bar and cumulative trend for each month" icon={Gauge}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlyContribution}>
                <CartesianGrid stroke="#334155" strokeOpacity={0.32} vertical={false} />
                <XAxis dataKey="month" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={20} />
                <YAxis tickFormatter={(v) => `$${v}`} tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} width={60} />
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 10 }} formatter={(v) => money(Number(v))} />
                <Bar dataKey="delta" radius={[4, 4, 0, 0]}>
                  {monthlyContribution.map((item, index) => (
                    <Cell key={index} fill={item.delta >= 0 ? '#10b981' : '#f43f5e'} />
                  ))}
                </Bar>
                <Line type="monotone" dataKey="cumulative" stroke="#f59e0b" strokeWidth={2.5} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </section>

      <section className="mt-6 grid gap-5 xl:grid-cols-2">
        <ChartCard title="Risk/reward profile" subtitle="Volume vs. realized profit by symbol" icon={Activity}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart>
                <CartesianGrid stroke="#334155" strokeOpacity={0.32} vertical={false} />
                <XAxis type="number" dataKey="risk" name="Volume" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis type="number" dataKey="reward" name="Profit" tickFormatter={(v) => `$${v}`} tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} width={60} />
                <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 10 }} formatter={(value, name) => (name === 'reward' ? money(Number(value)) : value)} />
                <Scatter name="Symbols" data={riskRewardBubble} fill="#22d3ee" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="P/L distribution" subtitle="Daily performance clusters" icon={CalendarDays}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distributionData}>
                <CartesianGrid stroke="#334155" strokeOpacity={0.32} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} width={40} />
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 10 }} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} fill="#8b5cf6" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </section>

      <section className="mt-6 rounded-2xl border border-white/10 bg-slate-950/60 p-5 backdrop-blur-xl">
        <div className="mb-4">
          <h2 className="font-semibold">Risk metrics</h2>
          <p className="mt-1 text-xs text-slate-400">Value at Risk, exposure, and risk per trade</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
    <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-5 backdrop-blur-xl">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-sm text-slate-400">{label}</span>
        <Icon className={`h-4 w-4 ${positive ? 'text-cyan-300' : 'text-amber-300'}`} />
      </div>
      <div className="text-2xl font-semibold tracking-tight">{value}</div>
      <div className="mt-2 text-xs text-slate-500">{sub}</div>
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
    <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-5 backdrop-blur-xl">
      <div className="mb-4 flex items-center gap-2">
        {Icon && <Icon className="h-4 w-4 text-cyan-300" />}
        <div>
          <h2 className="font-semibold">{title}</h2>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

function RiskCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[.03] p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-semibold text-slate-100">{value}</div>
    </div>
  );
}

