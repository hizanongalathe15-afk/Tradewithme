import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  MessageSquare,
  Send,
} from 'lucide-react';
import Logo from '../components/Logo';
import ThemeToggle from '../components/ThemeToggle';
import SiteFooter from '../components/SiteFooter';
import { apiUrl } from '../lib/config';
import { useAuth } from '../lib/AuthContext';

export default function Contact() {
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus('loading');
    setErrorMsg('');
    try {
      const res = await fetch(apiUrl('/api/contact'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, subject, message }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not send your message');
      setStatus('success');
      setName(''); setEmail(''); setSubject(''); setMessage('');
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Something went wrong.');
    }
  }

  return (
    <div className="contact-shell min-h-screen bg-[color:var(--background)] text-[color:var(--foreground)]">
      <nav className="glass-dark sticky top-0 z-50 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link to={user ? '/dashboard' : '/'} className="flex items-center gap-3">
            <Logo size={36} />
            <div className="hidden sm:block">
              <div className="font-display text-sm font-bold">TradeLogger</div>
              <div className="text-[10px] uppercase tracking-[0.22em] text-[color:var(--muted-foreground)]">Contact us</div>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {user ? (
              <Link to="/dashboard" className="rounded-lg bg-[color:var(--primary)] px-4 py-2 text-sm font-semibold text-[color:var(--primary-foreground)]">
                Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="rounded-lg border border-[color:var(--border)] px-4 py-2 text-sm">
                  Sign in
                </Link>
                <Link to="/signup" className="rounded-lg bg-[color:var(--primary)] px-4 py-2 text-sm font-semibold text-[color:var(--primary-foreground)]">
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-7xl px-6 py-20 sm:px-8 lg:px-10">
        <div className="grid gap-14 lg:grid-cols-[1fr_1.2fr]">
          {/* Info */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.26em] text-cyan-300">Contact us</p>
            <h1 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">We’re here to help.</h1>
            <p className="mt-4 max-w-md text-slate-400">
              Questions about connecting MT5, your subscription, analytics, or anything else — send us a
              message and the team will get back to you within one business day.
            </p>

            <div className="mt-10 space-y-4">
              <InfoCard icon={Mail} title="Email" body="support@tradelogger.app" href="mailto:support@tradelogger.app" />
              <InfoCard icon={MessageSquare} title="Live chat" body="In-app chat, Mon–Fri 9:00–18:00 UTC" />
              <InfoCard icon={Clock} title="Support hours" body="24/7 for Pro plans · replies < 24h" />
              <InfoCard icon={MapPin} title="Based in" body="Remote-first team, worldwide" />
            </div>
          </div>

          {/* Form */}
          <div className="rounded-2xl border border-white/10 bg-white/[.03] p-7 backdrop-blur-xl sm:p-9">
            {status === 'success' ? (
              <div className="grid min-h-72 place-items-center text-center">
                <div>
                  <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-emerald-400/10 text-emerald-300">
                    <CheckCircle2 className="h-7 w-7" />
                  </span>
                  <h2 className="font-display text-2xl font-semibold">Message sent!</h2>
                  <p className="mt-2 max-w-sm text-sm text-slate-400">
                    Thanks for reaching out. We’ll get back to you as soon as possible.
                  </p>
                  <button
                    onClick={() => setStatus('idle')}
                    className="mt-6 rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-200 hover:bg-white/10"
                  >
                    Send another message
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Your name">
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Jane Trader"
                      className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/50"
                    />
                  </Field>
                  <Field label="Email">
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/50"
                    />
                  </Field>
                </div>
                <Field label="Subject">
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="How can we help?"
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/50"
                  />
                </Field>
                <Field label="Message">
                  <textarea
                    required
                    rows={6}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell us a bit more…"
                    className="w-full resize-none rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/50"
                  />
                </Field>

                {status === 'error' && (
                  <p className="rounded-lg border border-rose-400/30 bg-rose-400/10 px-4 py-2.5 text-sm text-rose-200">{errorMsg}</p>
                )}

                <button
                  type="submit"
                  disabled={status === 'loading'}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200 disabled:opacity-50 sm:w-auto"
                >
                  {status === 'loading' ? 'Sending…' : <Send className="h-4 w-4" />}
                  Send message
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-slate-400">{label}</span>
      {children}
    </label>
  );
}

function InfoCard({
  icon: Icon,
  title,
  body,
  href,
}: {
  icon: typeof Mail;
  title: string;
  body: string;
  href?: string;
}) {
  const inner = (
    <div className="flex items-start gap-4 rounded-xl border border-white/10 bg-white/[.03] p-4 transition hover:border-cyan-400/25">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-cyan-400/10 text-cyan-300">
        <Icon className="h-4 w-4" />
      </span>
      <div>
        <div className="text-sm font-medium text-white">{title}</div>
        <div className="mt-0.5 text-sm text-slate-400">{body}</div>
      </div>
    </div>
  );
  return href ? <a href={href}>{inner}</a> : inner;
}

