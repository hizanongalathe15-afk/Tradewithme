import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  Gauge,
  LineChart,
  Lock,
  Menu,
  PieChart,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import Logo from '../components/Logo';
import ThemeToggle from '../components/ThemeToggle';
import SearchDialog, { useSearchShortcut } from '../components/SearchDialog';
import SiteFooter from '../components/SiteFooter';

const VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260717_120352_eb988725-1351-43b3-8095-16e4a1005e3d.mp4';

const features = [
  { icon: Zap, title: 'Live trade capture', body: 'Every deal from your MT5 terminals streams in real time — no spreadsheets, no manual entry.' },
  { icon: LineChart, title: 'Equity curve', body: 'See your account trajectory with drawdown shading and recovery analytics built in.' },
  { icon: PieChart, title: 'Symbol breakdown', body: 'Know exactly which markets make you money with per-symbol P&L, volume, and win rate.' },
  { icon: Bell, title: 'Smart alerts', body: 'Desktop, email, and Telegram alerts for daily loss, drawdown, margin, and disconnect events.' },
  { icon: Gauge, title: 'Risk metrics', body: 'Value at Risk, exposure, risk per trade, and max theoretical loss — always visible.' },
  { icon: Radio, title: 'Live sync', body: 'Heartbeat every 30s, connection status, and account binding to prevent key misuse.' },
  { icon: Target, title: 'Win-rate insights', body: 'Profit factor, expectancy, streaks, best hours, and best days to sharpen your edge.' },
  { icon: ShieldCheck, title: 'Bank-grade security', body: 'Row-level security, hashed API keys, rate limiting, and audit logs on every action.' },
  { icon: BarChart3, title: 'Time analysis', body: 'Daily, weekly, monthly, and hourly performance heatmaps to find your alpha.' },
  { icon: Activity, title: 'Advanced stats', body: 'Sharpe ratio, recovery factor, max consecutive wins/losses, and avg duration.' },
  { icon: Wallet, title: 'Exposure tracking', body: 'Total lots, correlated positions, and floating risk all in one glance.' },
  { icon: Lock, title: 'Multi-user private', body: 'Every trader gets isolated data with RLS. Your journal stays yours.' },
];

const steps = [
  { n: '01', title: 'Create your workspace', body: 'Sign up in seconds. Your private journal is provisioned instantly with defaults already tuned.' },
  { n: '02', title: 'Generate connection keys', body: 'One click creates a unique Connection ID + API key. Copy them into the TradeWithMe MT5 expert.' },
  { n: '03', title: 'Watch it stream live', body: 'Attach to a chart, enable Algo Trading, and every historical + new trade syncs automatically.' },
];

const testimonials = [
  { quote: 'I stopped using three different spreadsheets. TradeWithMe gives me my full edge in one live dashboard.', name: 'Alex R.', role: 'Full-time FX trader' },
  { quote: 'The drawdown and risk metrics alone are worth it. I caught a big hole in my strategy within a week.', name: 'Maria K.', role: 'Gold & indices trader' },
  { quote: 'Setup took five minutes. The MT5 expert just works — history sync, live deals, alerts on my phone.', name: 'Daniel O.', role: 'Prop-firm candidate' },
];

const plans = [
  {
    name: 'Starter',
    price: '$0',
    period: '/mo',
    desc: 'For trying out a smarter journal.',
    features: ['1 MT5 connection', 'Unlimited trades', 'Core analytics', 'In-app alerts'],
    cta: 'Start free',
    highlight: false,
  },
  {
    name: 'Pro',
    price: '$12',
    period: '/mo',
    desc: 'For serious traders who want the full edge.',
    features: ['Unlimited connections', 'Advanced risk analytics', 'Desktop + Telegram alerts', 'Email summaries', 'Priority support'],
    cta: 'Go Pro',
    highlight: true,
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    period: '',
    desc: 'For teams, funds, and prop firms.',
    features: ['Everything in Pro', 'SSO & audit exports', 'Dedicated account manager', 'Custom integrations'],
    cta: 'Contact sales',
    highlight: false,
  },
];

const faqs = [
  { q: 'How does the MT5 integration work?', a: 'Our MetaTrader 5 expert advisor (TradeWithMe.mq5) runs on a chart and posts every deal plus a heartbeat to our API. You authenticate with a unique Connection ID and API key generated in your dashboard.' },
  { q: 'Will it sync my full history?', a: 'Yes — on launch the EA sends your complete account history. The sync is idempotent, so duplicates are never created even if it reconnects.' },
  { q: 'Is my trading data private?', a: 'Absolutely. Row-level security means each user can only access their own records. API keys are hashed, all traffic is HTTPS, and nothing is ever shared.' },
  { q: 'What alerts can I set up?', a: 'New trades, closed positions, daily-loss limits, equity drawdown, margin warnings, big trades, and MT5 disconnects — via in-app, desktop, email, or Telegram.' },
  { q: 'Can I use multiple MT5 accounts?', a: 'Yes. Create a separate connection for each terminal, each with its own key. The first verified heartbeat binds that account to the connection to prevent misuse.' },
  { q: 'What is my API key used for?', a: 'Only the EA uses it when posting to /api/deal and /api/heartbeat. It is shown once at creation, and you can rotate or revoke it at any time.' },
];

const marqueeLogos = ['FX Markets', 'Gold Traders', 'Prop Desk', 'Algo Studio', 'QuantLab', 'MetaDesk', 'EdgeTraders', 'Volt Capital'];

export default function LandingPage() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [unit, setUnit] = useState<'profit' | 'winrate'>('profit');
  useSearchShortcut(() => setSearchOpen(true));

  const liveStats = useMemo(
    () => [
      { label: 'Trades captured', value: unit === 'profit' ? '1,284' : '71%', sub: unit === 'profit' ? 'last 30 days' : 'win rate' },
      { label: 'Net P&L', value: unit === 'profit' ? '+$8,940' : '2.41', sub: unit === 'profit' ? 'all time' : 'profit factor' },
      { label: 'Max drawdown', value: '-$412', sub: '−4.2% of balance', pulse: true },
      { label: 'Margin level', value: '846%', sub: 'healthy', pulse: true },
    ],
    [unit]
  );

  return (
    <div className="landing-shell min-h-screen bg-[#05060a] text-white light:bg-[var(--background)] light:text-[var(--foreground)]">
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* ===== Nav ===== */}
      <nav className="landing-topbar glass-dark sticky top-0 z-50 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3">
            <Logo size={56} />
              <div className="hidden sm:block">
                <div className="font-display text-sm font-bold tracking-tight text-white light:text-[var(--foreground)]">TradeWithMe</div>
                <div className="text-[10px] uppercase tracking-[0.22em] text-slate-400 light:text-[var(--muted-foreground)]">MT5 intelligence</div>
              </div>
            </Link>

            <div className="hidden items-center gap-1 lg:flex">
              {[
                ['Features', '#features'],
                ['How it works', '#how-it-works'],
                ['Pricing', '#pricing'],
                ['Help', '/help'],
                ['Contact', '/contact'],
              ].map(([label, href]) =>
                href.startsWith('#') ? (
                  <a key={label} href={href} className="landing-nav-link px-3 py-2 text-sm text-slate-300 light:text-[var(--muted-foreground)]">
                    {label}
                  </a>
                ) : (
                  <Link key={label} to={href} className="landing-nav-link px-3 py-2 text-sm text-slate-300 light:text-[var(--muted-foreground)]">
                    {label}
                  </Link>
                )
              )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setSearchOpen(true)}
              className="landing-capsule landing-search hidden items-center gap-2 px-4 py-2 text-sm md:flex"
            >
              <Search className="h-3.5 w-3.5" />
              Search
              <kbd className="ml-1 hidden rounded border border-white/10 px-1.5 text-[10px] text-slate-500 lg:inline">⌘K</kbd>
            </button>
            <ThemeToggle className="landing-theme-toggle" />
            <Link to="/login" className="landing-capsule landing-capsule-secondary hidden px-4 py-2 text-sm sm:block">
              Sign in
            </Link>
            <Link to="/signup" className="landing-capsule landing-capsule-primary hidden px-4 py-2 text-sm sm:block">
              Get started
            </Link>
            <button
              onClick={() => setMobileOpen(true)}
              className="landing-capsule landing-menu-button p-2 text-slate-200 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[90] bg-slate-950/95 p-4 backdrop-blur-xl">
          <div className="mb-6 flex justify-end">
            <button onClick={() => setMobileOpen(false)} className="landing-capsule landing-menu-button p-2 text-slate-300">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-col gap-2">
            {[
              ['Features', '#features'],
              ['How it works', '#how-it-works'],
              ['Pricing', '#pricing'],
              ['Help center', '/help'],
              ['Contact us', '/contact'],
            ].map(([label, href]) =>
              href.startsWith('#') ? (
                <a key={label} href={href} onClick={() => setMobileOpen(false)} className="landing-capsule w-full bg-white/5 px-4 py-3 text-slate-200">
                  {label}
                </a>
              ) : (
                <Link key={label} to={href} onClick={() => setMobileOpen(false)} className="landing-capsule w-full bg-white/5 px-4 py-3 text-slate-200">
                  {label}
                </Link>
              )
            )}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Link to="/login" onClick={() => setMobileOpen(false)} className="landing-capsule landing-capsule-secondary px-4 py-3 text-center">
                Sign in
              </Link>
              <Link to="/signup" onClick={() => setMobileOpen(false)} className="landing-capsule landing-capsule-primary px-4 py-3 text-center">
                Get started
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* ===== Hero ===== */}
      <section className="relative h-[min(860px,94vh)] min-h-[640px] overflow-hidden bg-black">
        <video
          src={VIDEO_URL}
          autoPlay
          loop
          muted
          playsInline
          className="anim-fade absolute inset-0 h-full w-full object-cover opacity-60"
          style={{ animationDelay: '0.2s' }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-[#05060a]" />
        <div className="absolute inset-0 opacity-[0.22] bg-grid entropy-grid" />

        {/* Entropy orbs */}
        <div className="entropy-orb absolute -left-20 top-24 h-80 w-80 rounded-full bg-cyan-500/25 blur-[110px]" />
        <div className="entropy-orb absolute right-0 top-44 h-96 w-96 rounded-full bg-violet-600/25 blur-[130px]" style={{ animationDelay: '-5s' }} />
        <div className="entropy-orb absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-fuchsia-500/15 blur-[120px]" style={{ animationDelay: '-9s' }} />
        <div className="scan-line pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-transparent via-cyan-300/5 to-transparent" />

        <div className="relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-center px-6 sm:px-8 lg:px-10">
          <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_.9fr]">
            <div className="text-left">
              <div className="anim-stagger inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-4 py-1.5 text-sm text-cyan-200" style={{ animationDelay: '0.1s' }}>
                <Sparkles className="h-3.5 w-3.5" />
                Live MT5 intelligence for modern traders
              </div>
              <h1
                className="anim-stagger mt-6 font-display text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-6xl xl:text-7xl"
                style={{ animationDelay: '0.2s', textShadow: '0 2px 16px rgba(0,0,0,.35)' }}
              >
                Turn MT5 activity
                <br />
                into <span className="bg-gradient-to-r from-cyan-300 via-violet-300 to-fuchsia-300 bg-clip-text text-transparent">clear edge</span>
                <br />in real time.
              </h1>
              <p className="anim-stagger mt-6 max-w-xl text-lg text-slate-300 sm:text-xl" style={{ animationDelay: '0.32s' }}>
                TradeWithMe captures every deal, equity tick, and risk signal from your MetaTrader terminals —
                then turns it into a private, live, beautiful dashboard.
              </p>
              <div className="anim-stagger mt-8 flex flex-wrap items-center gap-4" style={{ animationDelay: '0.42s' }}>
                <Link to="/signup" className="landing-capsule landing-capsule-primary group flex items-center gap-2 px-6 py-3.5 text-sm">
                  <span>Create your account</span>
                  <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
                </Link>
                <Link to="/login" className="landing-capsule landing-capsule-secondary px-6 py-3.5 text-sm">
                  Live demo
                </Link>
              </div>
              <div className="anim-stagger mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-400" style={{ animationDelay: '0.55s' }}>
                <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-cyan-300" /> Free 14-day Pro</span>
                <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-cyan-300" /> No credit card</span>
                <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-cyan-300" /> MT5 expert included</span>
              </div>
            </div>

            {/* Dashboard mockup */}
            <div className="anim-stagger relative hidden lg:block" style={{ animationDelay: '0.5s' }}>
              <div className="animate-float relative rounded-2xl border border-white/12 bg-slate-950/80 p-4 shadow-2xl shadow-cyan-500/10 backdrop-blur-2xl">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-300/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                  </div>
                  <span className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                    ● MT5 connected
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {liveStats.map((s) => (
                    <div key={s.label} className={`landing-stat-card rounded-xl border bg-white/[.04] p-3 ${s.pulse ? 'border-emerald-400/20' : 'border-white/10'} light:bg-[var(--card)] light:border-[var(--border)]`}>
                      <div className="text-[11px] text-slate-400 light:text-[var(--muted-foreground)]">{s.label}</div>
                      <div className={`mt-1 text-lg font-semibold ${s.pulse ? 'text-emerald-300' : 'text-white light:text-[var(--foreground)]'}`}>{s.value}</div>
                      <div className="text-[10px] text-slate-500 light:text-[var(--muted-foreground)]">{s.sub}</div>
                    </div>
                  ))}
                </div>

                {/* Pseudo equity chart */}
                <div className="landing-equity-chart mt-3 rounded-xl border border-white/10 bg-white/[.03] p-3 light:border-[var(--border)] light:bg-[var(--card)]">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400 light:text-[var(--muted-foreground)]">Equity trajectory</span>
                    <span className="text-xs font-semibold text-cyan-300">+8.2%</span>
                  </div>
                  <svg viewBox="0 0 300 90" className="h-24 w-full">
                    <defs>
                      <linearGradient id="mockEq" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0%" stopColor="#22d3ee" stopOpacity=".45" />
                        <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path d="M0 78 C25 74 30 66 48 68 S78 60 92 52 S118 48 132 38 S158 34 172 40 S202 22 216 24 S246 16 260 8 S286 4 300 10 L300 90 L0 90 Z" fill="url(#mockEq)" />
                    <path d="M0 78 C25 74 30 66 48 68 S78 60 92 52 S118 48 132 38 S158 34 172 40 S202 22 216 24 S246 16 260 8 S286 4 300 10" fill="none" stroke="#22d3ee" strokeWidth="2.5" />
                  </svg>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {['EURUSD', 'GOLD', 'BTCUSD'].map((s, i) => (
                      <div key={s} className="rounded-lg bg-white/[.04] px-2 py-1.5 text-center">
                        <div className="text-[10px] text-slate-500">{s}</div>
                        <div className={`text-xs font-semibold ${['text-emerald-300', 'text-rose-300', 'text-emerald-300'][i]}`}>
                          {['+$284', '-$93', '+$512'][i]}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Floating notification */}
                <div className="animate-float absolute -bottom-6 -left-10 flex items-center gap-3 rounded-xl border border-white/10 bg-slate-900/90 px-4 py-3 shadow-xl backdrop-blur-xl light:border-[var(--border)] light:bg-[var(--card)]" style={{ animationDelay: '-3s' }}>
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-400/10 text-emerald-300">
                    <Bell className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-xs font-medium text-white light:text-[var(--foreground)]">Trade closed · EURUSD</div>
                    <div className="text-[11px] text-emerald-300">+$284.50 profit</div>
                  </div>
                </div>
              </div>

              <div className="animate-float absolute -right-6 top-10 grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-slate-900/90 shadow-xl backdrop-blur-xl" style={{ animationDelay: '-1.5s' }}>
                <TrendingUp className="h-5 w-5 text-cyan-300" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===== Trusted-by marquee ===== */}
      <section className="border-y border-white/5 bg-white/[.02] py-8">
        <p className="mb-6 text-center text-xs font-semibold uppercase tracking-[0.28em] text-slate-500">
          Trusted by traders at
        </p>
        <div className="relative overflow-hidden">
          <div className="animate-marquee flex w-max items-center gap-14 px-7">
            {[...marqueeLogos, ...marqueeLogos].map((m, i) => (
              <span key={i} className="font-display text-lg font-semibold text-slate-500 transition hover:text-slate-300">
                {m}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ===== Features ===== */}
      <section id="features" className="relative mx-auto max-w-7xl scroll-mt-24 px-6 py-24 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[.26em] text-cyan-300">Features</p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-5xl">
            Everything a modern trader needs
          </h2>
          <p className="mt-4 text-slate-400">
            From live MT5 sync to institutional-grade analytics — built to make your edge obvious.
          </p>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {features.map((f, i) => (
            <div
              key={f.title}
              className="group rounded-2xl border border-white/10 bg-white/[.03] p-6 transition duration-300 hover:-translate-y-1 hover:border-cyan-400/30 hover:bg-white/[.05] hover:shadow-xl hover:shadow-cyan-500/5"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <div className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-cyan-400/15 to-violet-500/15 text-cyan-300 transition group-hover:from-cyan-400/25 group-hover:to-violet-500/25">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="font-semibold text-white">{f.title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ===== How it works ===== */}
      <section id="how-it-works" className="relative scroll-mt-24 border-y border-white/5 bg-white/[.02] py-24">
        <div className="entropy-orb absolute left-1/2 top-0 h-64 w-[30rem] -translate-x-1/2 rounded-full bg-violet-600/10 blur-[120px]" />
        <div className="relative mx-auto max-w-7xl px-6 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[.26em] text-violet-300">How it works</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-5xl">Live in three steps</h2>
          </div>

          <div className="relative mt-16 grid gap-10 md:grid-cols-3">
            <div className="absolute left-[16%] right-[16%] top-7 hidden h-px bg-gradient-to-r from-cyan-400/40 via-violet-400/40 to-fuchsia-400/40 md:block" />
            {steps.map((s) => (
              <div key={s.n} className="relative text-center">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-cyan-400/30 bg-slate-950 font-display text-lg font-bold text-cyan-300 shadow-lg shadow-cyan-500/10">
                  {s.n}
                </div>
                <h3 className="mt-5 text-lg font-semibold text-white">{s.title}</h3>
                <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-slate-400">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===== Testimonials ===== */}
      <section id="testimonials" className="mx-auto max-w-7xl scroll-mt-24 px-6 py-24 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[.26em] text-fuchsia-300">Loved by traders</p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-5xl">Don’t just take our word</h2>
        </div>
        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {testimonials.map((t) => (
            <figure key={t.name} className="rounded-2xl border border-white/10 bg-white/[.03] p-6">
              <div className="mb-4 flex text-amber-300">★★★★★</div>
              <blockquote className="text-sm leading-7 text-slate-300">“{t.quote}”</blockquote>
              <figcaption className="mt-5 flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-cyan-400/30 to-violet-500/30 font-semibold text-cyan-200">
                  {t.name[0]}
                </span>
                <div>
                  <div className="text-sm font-medium text-white">{t.name}</div>
                  <div className="text-xs text-slate-500">{t.role}</div>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* ===== Pricing ===== */}
      <section id="pricing" className="relative scroll-mt-24 border-y border-white/5 bg-white/[.02] py-24">
        <div className="entropy-orb absolute -right-20 top-20 h-72 w-72 rounded-full bg-cyan-500/10 blur-[110px]" />
        <div className="relative mx-auto max-w-7xl px-6 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[.26em] text-cyan-300">Pricing</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-5xl">Simple, honest pricing</h2>
            <p className="mt-4 text-slate-400">Start free. Upgrade when your edge grows.</p>
          </div>

          <div className="mt-14 grid gap-6 lg:grid-cols-3">
            {plans.map((p) => (
              <div
                key={p.name}
                className={`relative rounded-2xl p-7 ${
                  p.highlight
                    ? 'border border-cyan-400/40 bg-gradient-to-b from-cyan-400/10 to-violet-500/10 shadow-xl shadow-cyan-500/10'
                    : 'border border-white/10 bg-white/[.03]'
                }`}
              >
                {p.highlight && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-cyan-400 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-black">
                    Most popular
                  </span>
                )}
                <h3 className="font-display text-lg font-semibold text-white">{p.name}</h3>
                <p className="mt-1 text-sm text-slate-400">{p.desc}</p>
                <div className="mt-5 flex items-end gap-1">
                  <span className="font-display text-4xl font-bold text-white">{p.price}</span>
                  {p.period && <span className="pb-1 text-sm text-slate-500">{p.period}</span>}
                </div>
                <ul className="mt-6 space-y-3">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-center gap-2.5 text-sm text-slate-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-cyan-300" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  to="/signup"
                  className={`mt-8 block rounded-xl px-4 py-3 text-center text-sm font-semibold transition ${
                    p.highlight
                      ? 'bg-white text-slate-950 hover:bg-cyan-200'
                      : 'border border-white/15 text-white hover:bg-white/10'
                  }`}
                >
                  {p.cta}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===== FAQ ===== */}
      <section id="faq" className="mx-auto max-w-3xl scroll-mt-24 px-6 py-24 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[.26em] text-violet-300">FAQ</p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">Questions, answered</h2>
        </div>
        <div className="mt-12 space-y-3">
          {faqs.map((f, i) => (
            <div key={f.q} className="overflow-hidden rounded-xl border border-white/10 bg-white/[.03]">
              <button
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
              >
                <span className="font-medium text-white">{f.q}</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${openFaq === i ? 'rotate-180' : ''}`} />
              </button>
              {openFaq === i && (
                <p className="border-t border-white/10 px-5 py-4 text-sm leading-7 text-slate-400">{f.a}</p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ===== CTA banner ===== */}
      <section className="mx-auto max-w-7xl px-6 pb-24 sm:px-8 lg:px-10">
        <div className="relative overflow-hidden rounded-3xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/15 via-violet-500/10 to-fuchsia-500/15 px-6 py-16 text-center sm:px-12">
          <div className="entropy-orb absolute -left-10 -top-10 h-56 w-56 rounded-full bg-cyan-400/20 blur-[90px]" />
          <div className="entropy-orb absolute -bottom-10 -right-10 h-56 w-56 rounded-full bg-fuchsia-500/20 blur-[90px]" style={{ animationDelay: '-6s' }} />
          <div className="relative">
            <h2 className="mx-auto max-w-2xl font-display text-3xl font-bold tracking-tight sm:text-5xl">
              Your trading deserves a real-time edge.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-slate-300">
              Connect your MetaTrader 5 terminal today and see your full trading picture live — metrics, risk, and analytics in one place.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link to="/signup" className="landing-capsule landing-capsule-primary px-7 py-3.5 text-sm">
                Start free
              </Link>
              <Link to="/contact" className="landing-capsule landing-capsule-secondary px-7 py-3.5 text-sm">
                Contact us
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ===== Footer ===== */}
      <SiteFooter />
    </div>
  );
}
