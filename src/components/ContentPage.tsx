import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import SiteFooter from './SiteFooter';
import { useAuth } from '../lib/AuthContext';
import type { ReactNode } from 'react';

export default function ContentPage({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children?: ReactNode;
}) {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[color:var(--background)] text-[color:var(--foreground)]">
      <nav className="sticky top-0 z-50 border-b border-[color:var(--border)] bg-[color:var(--background)]/80 px-4 py-3 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <Link to={user ? '/dashboard' : '/'} className="flex items-center gap-3">
            <Logo size={36} />
            <div className="hidden sm:block">
              <div className="text-sm font-bold">TradeWithMe</div>
              <div className="text-[10px] uppercase tracking-[0.22em] text-[color:var(--muted-foreground)]">{eyebrow}</div>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {user ? (
              <Link
                to="/dashboard"
                className="rounded-full bg-[color:var(--primary)] px-4 py-2 text-sm font-semibold text-[color:var(--primary-foreground)]"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="rounded-full border border-[color:var(--border)] px-4 py-2 text-sm">
                  Sign in
                </Link>
                <Link
                  to="/signup"
                  className="rounded-full bg-[color:var(--primary)] px-4 py-2 text-sm font-semibold text-[color:var(--primary-foreground)]"
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="anim-stagger mb-10">
          <Link to={user ? '/dashboard' : '/'} className="mb-6 inline-flex items-center gap-2 text-sm text-[color:var(--muted-foreground)] hover:text-[color:var(--primary)]">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
          <p className="text-xs font-mono uppercase tracking-[0.22em] text-[color:var(--primary)]">{eyebrow}</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">{title}</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[color:var(--muted-foreground)]">{subtitle}</p>
        </div>
        <div className="anim-stagger space-y-6" style={{ animationDelay: '120ms' }}>
          {children}
        </div>
        <div className="anim-stagger mt-12" style={{ animationDelay: '220ms' }}>
          <Link
            to={user ? '/dashboard' : '/signup'}
            className="inline-flex items-center gap-2 rounded-full bg-[color:var(--primary)] px-5 py-3 text-sm font-semibold text-[color:var(--primary-foreground)]"
          >
            {user ? 'Return to workspace' : 'Start free'}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
