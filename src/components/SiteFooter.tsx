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
import { apiUrl } from '../lib/config';

const columns = [
  {
    title: 'Product',
    links: [
      { label: 'Features', to: '/#features' },
      { label: 'How it works', to: '/#how-it-works' },
      { label: 'Pricing', to: '/#pricing' },
      { label: 'Changelog', to: '/help' },
      { label: 'Downloads', to: '/help' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', to: '/help' },
      { label: 'Customers', to: '/#testimonials' },
      { label: 'Careers', to: '/help' },
      { label: 'Contact us', to: '/contact' },
      { label: 'Status', to: apiUrl('/api/health') },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Help center', to: '/help' },
      { label: 'Security', to: '/help' },
      { label: 'API docs', to: '/help' },
      { label: 'Release notes', to: '/help' },
      { label: 'FAQ', to: '/#faq' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy policy', to: '/help' },
      { label: 'Terms of service', to: '/help' },
      { label: 'Cookie policy', to: '/help' },
      { label: 'Data processing', to: '/help' },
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
  return (
    <footer className="relative overflow-hidden border-t border-slate-200 bg-slate-50/80 text-slate-600 dark:border-white/10 dark:bg-[#05060a] dark:text-slate-400">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-64 w-[36rem] -translate-x-1/2 rounded-full bg-cyan-400/10 blur-[120px]" />

      <div className="relative mx-auto max-w-7xl px-6 pt-16 pb-8 sm:px-8 lg:px-10">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_2fr]">
          {/* Brand + newsletter + socials */}
          <div className="space-y-6">
            <Link to="/" className="inline-flex items-center gap-3">
              <Logo size={40} />
              <div>
                <div className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                  TradeLogger
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-500">
                  MT5 intelligence workspace
                </div>
              </div>
            </Link>
            <p className="max-w-sm text-sm leading-6">
              Capture every trade from your MetaTrader 5 terminals, understand what moves your
              account, and get alerted the moment risk goes wrong.
            </p>

            {/* Newsletter */}
            <form
              onSubmit={(e) => e.preventDefault()}
              className="flex max-w-sm items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm dark:border-white/10 dark:bg-white/5"
            >
              <input
                type="email"
                required
                placeholder="you@example.com"
                className="min-w-0 flex-1 bg-transparent px-3 py-1.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-cyan-500 dark:bg-white dark:text-slate-900 dark:hover:bg-cyan-200"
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
                  className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-cyan-400/40 hover:text-cyan-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-400 dark:hover:text-cyan-300"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>

          {/* Link columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {columns.map((col) => (
              <div key={col.title}>
                <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-slate-800 dark:text-slate-200">
                  {col.title}
                </h2>
                <ul className="space-y-2.5">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      {link.to.startsWith('http') ? (
                        <a
                          href={link.to}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm transition hover:text-cyan-600 dark:hover:text-cyan-300"
                        >
                          {link.label}
                        </a>
                      ) : (
                        <Link to={link.to} className="text-sm transition hover:text-cyan-600 dark:hover:text-cyan-300">
                          {link.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-14 flex flex-col items-center gap-4 border-t border-slate-200 pt-6 text-center text-xs text-slate-500 dark:border-white/10 sm:flex-row sm:justify-between sm:text-left">
          <p>© {new Date().getFullYear()} TradeLogger. All rights reserved.</p>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              All systems operational
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}

