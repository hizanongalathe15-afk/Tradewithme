import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  LifeBuoy,
  Plug,
  Search,
  Settings2,
  ShieldCheck,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import Logo from '../components/Logo';
import ThemeToggle from '../components/ThemeToggle';
import SiteFooter from '../components/SiteFooter';
import { useAuth } from '../lib/AuthContext';

interface Article {
  category: string;
  icon: typeof Plug;
  title: string;
  summary: string;
}

const articles: Article[] = [
  { category: 'Getting Started', icon: Plug, title: 'Create an MT5 connection', summary: 'Generate a Connection ID and API key, then configure the TradeWithMe expert advisor.' },
  { category: 'Getting Started', icon: Plug, title: 'Sync your full history on launch', summary: 'The EA sends complete account history on start and stays idempotent — no duplicates.' },
  { category: 'Getting Started', icon: Plug, title: 'Enable Algo Trading in MT5', summary: 'You must enable Algo Trading and allow WebRequest for the dashboard URL.' },
  { category: 'Connections', icon: Wrench, title: 'Rotate a compromised key', summary: 'Instantly invalidate a stolen or leaked API key and get a fresh one.' },
  { category: 'Connections', icon: Plug, title: 'Why no heartbeat?', summary: 'Debug connection status, IP, EA version, and the 30-second heartbeat lifecycle.' },
  { category: 'Connections', icon: ShieldCheck, title: 'Account verification & binding', summary: 'The first verified heartbeat binds your MT5 account; mismatched accounts are blocked.' },
  { category: 'Analytics', icon: TrendingUp, title: 'Understand your win rate', summary: 'Win rate, profit factor, expectancy, and how they are calculated from closed positions.' },
  { category: 'Analytics', icon: TrendingUp, title: 'Explaining drawdown & recovery', summary: 'Max drawdown, recovery factor, and how the equity curve is constructed.' },
  { category: 'Analytics', icon: TrendingUp, title: 'Read your risk metrics', summary: 'Value at Risk, exposure, risk per trade, and max theoretical loss explained.' },
  { category: 'Notifications', icon: ShieldCheck, title: 'Set up desktop alerts', summary: 'Grant browser permission and receive trade, drawdown, and margin alerts instantly.' },
  { category: 'Notifications', icon: Settings2, title: 'Configure alert thresholds', summary: 'Daily loss limit, equity drop %, margin warning, quiet hours, and channels.' },
  { category: 'Settings', icon: Settings2, title: 'Update your profile & timezone', summary: 'Display name and timezone used across the dashboard and reports.' },
  { category: 'Troubleshooting', icon: Wrench, title: 'MT5 WebRequest not allowed', summary: 'Fix error 4014 by whitelisting your dashboard URL in Tools > Options > Expert Advisors.' },
  { category: 'Troubleshooting', icon: Wrench, title: 'No deals appearing', summary: 'Check connection status, key inputs, Algo Trading toggle, and heartbeats.' },
  { category: 'Troubleshooting', icon: Wrench, title: 'Trades not syncing live', summary: 'Connectivity, whitelist, EA version, and the 10-second dashboard refresh explained.' },
];

const faqs = [
  { q: 'How do I get my first trades to appear?', a: 'Create a connection, copy the ID + key into the EA inputs, attach TradeWithMe.mq5 to a chart, and enable Algo Trading. History syncs on launch and live deals stream immediately after.' },
  { q: 'Is my API key safe in MT5?', a: 'Yes. Keys are transmitted over HTTPS, stored only as a SHA-256 hash on the server, and can be rotated or revoked anytime from the Connections page.' },
  { q: 'Can I use multiple brokers or accounts?', a: 'Yes — create one connection per terminal. Each is verified and bound to its account login, so a leaked key can’t be replayed on another account.' },
{ q: 'How often does data refresh?', a: 'The dashboard polls every 5 seconds, so new alerts and connection changes appear quickly as they happen.' },
];

const categories = ['All', 'Getting Started', 'Connections', 'Analytics', 'Notifications', 'Settings', 'Troubleshooting'];

export default function Help() {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('All');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const { user } = useAuth();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => {
      const inCat = cat === 'All' || a.category === cat;
      const inQuery = !q || (a.title + ' ' + a.summary + ' ' + a.category).toLowerCase().includes(q);
      return inCat && inQuery;
    });
  }, [query, cat]);

  return (
    <div className="help-shell min-h-screen bg-[color:var(--background)] text-[color:var(--foreground)]">
      <nav className="glass-dark sticky top-0 z-50 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link to={user ? '/dashboard' : '/'} className="flex items-center gap-3">
            <Logo size={36} />
            <div className="hidden sm:block">
              <div className="font-display text-sm font-bold">TradeWithMe</div>
              <div className="text-[10px] uppercase tracking-[0.22em] text-[color:var(--muted-foreground)]">Help center</div>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link to="/contact" className="rounded-lg border border-[color:var(--border)] px-4 py-2 text-sm hover:bg-[color:var(--secondary)]">
              Contact
            </Link>
            {user ? (
              <Link to="/dashboard" className="rounded-lg bg-[color:var(--primary)] px-4 py-2 text-sm font-semibold text-[color:var(--primary-foreground)]">
                Dashboard
              </Link>
            ) : (
              <Link to="/login" className="rounded-lg bg-[color:var(--primary)] px-4 py-2 text-sm font-semibold text-[color:var(--primary-foreground)]">
                Sign in
              </Link>
            )}
          </div>
        </div>
      </nav>

      {/* Hero search */}
      <section className="relative overflow-hidden border-b border-white/5 py-20">
        <div className="entropy-orb absolute -left-16 top-0 h-64 w-64 rounded-full bg-cyan-500/15 blur-[100px]" />
        <div className="entropy-orb absolute right-0 bottom-0 h-64 w-64 rounded-full bg-violet-600/15 blur-[110px]" />
        <div className="absolute inset-0 bg-grid opacity-[0.12]" />
        <div className="relative mx-auto max-w-3xl px-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-[.26em] text-cyan-300">Help center</p>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">How can we help?</h1>
          <p className="mt-3 text-slate-400">Search guides, troubleshooting, and FAQ.</p>
          <div className="mx-auto mt-8 flex max-w-xl items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-xl focus-within:border-cyan-400/40">
            <Search className="h-5 w-5 shrink-0 text-slate-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search for “WebRequest”, “drawdown”, “notifications”…"
              className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {categories.map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  cat === c
                    ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200'
                    : 'border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Articles */}
      <section className="mx-auto max-w-7xl px-6 py-16 sm:px-8 lg:px-10">
        <h2 className="mb-6 font-display text-xl font-semibold">
          {cat === 'All' ? 'Browse all guides' : `${cat} guides`}
          <span className="ml-2 text-sm font-normal text-slate-500">{filtered.length} articles</span>
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((a) => (
            <div key={a.title} className="group rounded-2xl border border-white/10 bg-white/[.03] p-5 transition hover:-translate-y-0.5 hover:border-cyan-400/25 hover:bg-white/[.05]">
              <div className="mb-3 flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-cyan-400/10 text-cyan-300">
                  <a.icon className="h-4 w-4" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{a.category}</span>
              </div>
              <h3 className="font-medium text-white">{a.title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-slate-400">{a.summary}</p>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="col-span-full rounded-2xl border border-dashed border-white/10 px-6 py-16 text-center text-slate-500">
              No guides match “{query}”. Try a different keyword or <Link to="/contact" className="text-cyan-300 underline">contact support</Link>.
            </div>
          )}
        </div>

        {/* FAQ */}
        <div className="mt-20">
          <div className="mx-auto max-w-3xl">
            <h2 className="text-center font-display text-2xl font-semibold">Frequently asked</h2>
            <div className="mt-8 space-y-3">
              {faqs.map((f, i) => (
                <div key={f.q} className="overflow-hidden rounded-xl border border-white/10 bg-white/[.03]">
                  <button
                    onClick={() => setOpenFaq(openFaq === i ? null : i)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <span className="font-medium text-white">{f.q}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${openFaq === i ? 'rotate-180' : ''}`} />
                  </button>
                  {openFaq === i && <p className="border-t border-white/10 px-5 py-4 text-sm leading-7 text-slate-400">{f.a}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Still stuck */}
        <div className="mt-20 rounded-3xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/10 via-violet-500/10 to-fuchsia-500/10 p-10 text-center">
          <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-cyan-400/10 text-cyan-300">
            <LifeBuoy className="h-5 w-5" />
          </span>
          <h2 className="font-display text-2xl font-semibold">Still stuck?</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Our team responds within one business day. Send us a message and we’ll sort it out.
          </p>
          <Link
            to="/contact"
            className="mt-6 inline-block rounded-xl bg-white px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-cyan-200"
          >
            Contact support
          </Link>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}

