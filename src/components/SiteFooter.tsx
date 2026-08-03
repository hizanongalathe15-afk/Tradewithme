import { Link } from 'react-router-dom';
import {
  Facebook,
  Github,
  Instagram,
  Linkedin,
  Send,
  Twitter,
  Youtube,
} from 'lucide-react';
import Logo from './Logo';
import { useAuth } from '../lib/AuthContext';

const columns = [
  {
    title: 'Product',
    links: [
      { label: 'Features', to: '/features' },
      { label: 'How it works', to: '/how-it-works' },
      { label: 'Pricing', to: '/pricing' },
      { label: 'Changelog', to: '/changelog' },
      { label: 'Downloads', to: '/downloads' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', to: '/about' },
      { label: 'Customers', to: '/customers' },
      { label: 'Careers', to: '/careers' },
      { label: 'Contact us', to: '/contact' },
      { label: 'Status', to: '/status' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Help center', to: '/help' },
      { label: 'Security', to: '/security' },
      { label: 'API docs', to: '/api-docs' },
      { label: 'Release notes', to: '/release-notes' },
      { label: 'FAQ', to: '/faq' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy policy', to: '/privacy' },
      { label: 'Terms of service', to: '/terms' },
      { label: 'Cookie policy', to: '/cookies' },
      { label: 'Data processing', to: '/data-processing' },
    ],
  },
];

const socials = [
  { label: 'X', icon: Twitter },
  { label: 'YouTube', icon: Youtube },
  { label: 'Instagram', icon: Instagram },
  { label: 'Facebook', icon: Facebook },
  { label: 'LinkedIn', icon: Linkedin },
  { label: 'GitHub', icon: Github },
];

export default function SiteFooter() {
  const { user } = useAuth();

  return (
    <footer className="relative overflow-hidden border-t border-[color:var(--border)] bg-[color:var(--background)] text-[color:var(--muted-foreground)]">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-64 w-[36rem] -translate-x-1/2 rounded-full bg-[color:var(--primary)]/10 blur-[120px]" />

      <div className="relative mx-auto max-w-7xl px-4 pt-16 pb-8 sm:px-6 lg:px-10">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_2fr]">
          <div className="space-y-6">
            <Link to={user ? '/dashboard' : '/'} className="inline-flex items-center gap-3">
              <Logo size={40} />
              <div>
                <div className="font-mono text-lg font-semibold tracking-tight text-[color:var(--foreground)]">
                  TradeLogger
                </div>
                <div className="text-xs font-mono text-[color:var(--muted-foreground)]">
                  MT5 intelligence workspace
                </div>
              </div>
            </Link>
            <p className="max-w-sm text-sm leading-6">
              Capture every trade from your MetaTrader 5 terminals, understand what moves your
              account, and get alerted the moment risk goes wrong.
            </p>

            <form
              onSubmit={(e) => e.preventDefault()}
              className="flex max-w-sm items-center gap-2 border border-[color:var(--border)] bg-[color:var(--card)] p-1.5"
            >
              <input
                type="email"
                required
                placeholder="you@example.com"
                className="min-w-0 flex-1 bg-transparent px-3 py-1.5 text-sm text-[color:var(--foreground)] outline-none placeholder:text-[color:var(--muted-foreground)]"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 bg-[color:var(--primary)] px-3.5 py-2 text-xs font-mono text-[color:var(--primary-foreground)] hover:opacity-90"
              >
                <Send className="h-3.5 w-3.5" />
                Subscribe
              </button>
            </form>

            <div className="flex items-center gap-2">
              {socials.map(({ label, icon: Icon }) => (
                <a
                  key={label}
                  href="#"
                  aria-label={label}
                  title={label}
                  className="grid h-9 w-9 place-items-center border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--muted-foreground)] transition hover:border-[color:var(--primary)] hover:text-[color:var(--primary)]"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {columns.map((col) => (
              <div key={col.title}>
                <h2 className="mb-4 text-xs font-mono uppercase tracking-[0.18em] text-[color:var(--foreground)]">
                  {col.title}
                </h2>
                <ul className="space-y-2.5">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        to={link.to}
                        className="text-sm transition hover:text-[color:var(--primary)]"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-14 flex flex-col items-center gap-4 border-t border-[color:var(--border)] pt-6 text-center text-xs font-mono text-[color:var(--muted-foreground)] sm:flex-row sm:justify-between sm:text-left">
          <p>© {new Date().getFullYear()} TradeLogger. All rights reserved.</p>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 border border-[color:var(--profit)]/30 bg-[color:var(--profit)]/10 px-2.5 py-1 text-[11px] font-mono text-[color:var(--profit)]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[color:var(--profit)]" />
              All systems operational
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
