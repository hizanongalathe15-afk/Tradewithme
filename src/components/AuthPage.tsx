import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiUrl } from '../lib/config';
import { useAuth } from '../lib/AuthContext';
import {
  markWelcomePending,
  PASSWORD_RULES,
  passwordValidationError,
  scorePassword,
  type StrengthLevel,
} from '../lib/password';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import SiteFooter from './SiteFooter';

type Mode = 'login' | 'signup' | 'reset' | 'update-password';

const USERNAME_RE = /^[a-z0-9_]{1,32}$/;
const AUTH_REQUEST_TIMEOUT_MS = 15_000;

function normalizeUsername(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

const STRENGTH_META: Record<StrengthLevel, { label: string; bar: string; text: string }> = {
  empty: { label: '', bar: 'bg-slate-700', text: 'text-slate-500' },
  weak: { label: 'Weak', bar: 'bg-rose-500', text: 'text-rose-400' },
  fair: { label: 'Fair', bar: 'bg-amber-500', text: 'text-amber-400' },
  good: { label: 'Good', bar: 'bg-cyan-500', text: 'text-cyan-300' },
  strong: { label: 'Strong', bar: 'bg-emerald-500', text: 'text-emerald-400' },
};

function PasswordStrength({ password }: { password: string }) {
  const { level, passed, total } = scorePassword(password);
  const meta = STRENGTH_META[level];
  if (!password) return null;
  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div className="flex h-1.5 flex-1 gap-1 overflow-hidden rounded-full">
          {Array.from({ length: total }).map((_, i) => (
            <div
              key={i}
              className={`h-full flex-1 rounded-full transition-colors duration-300 ${
                i < passed ? meta.bar : 'bg-white/10'
              }`}
            />
          ))}
        </div>
        <span className={`text-xs font-medium ${meta.text}`}>{meta.label}</span>
      </div>
      <ul className="grid gap-1 sm:grid-cols-2">
        {PASSWORD_RULES.map((rule) => {
          const ok = rule.test(password);
          return (
            <li
              key={rule.id}
              className={`flex items-center gap-1.5 text-[11px] ${
                ok ? 'text-emerald-400' : 'text-slate-500'
              }`}
            >
              {ok ? <Check className="h-3 w-3 shrink-0" /> : <X className="h-3 w-3 shrink-0" />}
              {rule.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FieldShell({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="anim-stagger" style={{ animationDelay: '120ms' }}>
      <label
        htmlFor={htmlFor}
        className="mb-1.5 block text-xs font-medium uppercase tracking-[0.14em] text-slate-400"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-500 transition focus:border-cyan-400/50 focus:bg-white/[0.07] focus:ring-2 focus:ring-cyan-400/20';

export default function AuthPage({ mode }: { mode: Mode }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
   const [loading, setLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState<'connecting' | 'verifying' | 'redirecting'>('connecting');
  const navigate = useNavigate();
   const { recoveryMode, user, loading: authLoading, login } = useAuth();

  const isLogin = mode === 'login';
  const isSignup = mode === 'signup';
  const isReset = mode === 'reset';
  const isUpdatePassword = mode === 'update-password';

  useEffect(() => {
    if (!authLoading && user && !recoveryMode && (isLogin || isSignup)) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, recoveryMode, isLogin, isSignup, authLoading, navigate]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (isReset) {
      setInfo('Password reset is handled by the app. Contact support if you need help resetting your password.');
      return;
    }

    // Let people type a normal name
    const uname = normalizeUsername(username || displayName);
    if (!USERNAME_RE.test(uname)) {
      setError('Enter a username or display name to create your account.');
      return;
    }

    if (isSignup) {
      const pwdErr = passwordValidationError(password, confirmPassword);
      if (pwdErr) {
        setError(pwdErr);
        return;
      }
    } else if (!password) {
      setError('Enter your password.');
      return;
    }

    setLoading(true);
    setLoadingStage('connecting');
    let timedOut = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const path = apiUrl(isSignup ? '/api/auth/signup' : '/api/auth/login');

      // Keep the deadline active until both the response and its JSON body
      // arrive. Clearing it as soon as fetch() resolves can leave the button
      // loading forever when a proxy returns headers but never completes.
      const controller = new AbortController();
      const timeout = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          timedOut = true;
          controller.abort();
          reject(new Error('AUTH_REQUEST_TIMED_OUT'));
        }, AUTH_REQUEST_TIMEOUT_MS);
      });
      const beforeDeadline = <T,>(request: Promise<T>) => Promise.race([request, timeout]);

      const res = await beforeDeadline(fetch(path, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: uname,
          password,
          displayName: displayName.trim() || uname,
        }),
      }));

      setLoadingStage('verifying');
      const body = await beforeDeadline(res.json().catch(() => ({})));
      if (!res.ok) {
        throw new Error(body.error || `Request failed (${res.status})`);
      }
      if (!body.access_token) {
        throw new Error('Server did not return a login session.');
      }

       login(body);

      if (isSignup) {
        markWelcomePending('Account created successfully. Welcome to TradeLogger!');
      }
      setLoadingStage('redirecting');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      if (timedOut || (err instanceof Error && err.name === 'AbortError')) {
        setError('The server took too long to respond. Please try again in a few seconds.');
      } else {
        setError(err instanceof Error ? err.message : 'Authentication failed.');
      }
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      setLoading(false);
    }
  }

  const title = isLogin
    ? 'Welcome back'
    : isSignup
      ? 'Create your account'
      : isReset
        ? 'Reset password'
        : 'Set a new password';
  const subtitle = isLogin
    ? 'Sign in with your username and password'
    : isSignup
      ? 'Pick a username — no email confirmation needed'
      : isReset
        ? 'Email reset is turned off for now'
        : 'Choose a strong password for your account';

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#05060a] text-white">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="entropy-orb absolute -left-40 -top-32 h-[28rem] w-[28rem] rounded-full bg-cyan-500/20 blur-[120px]" />
        <div
          className="entropy-orb absolute -right-24 top-1/4 h-[24rem] w-[24rem] rounded-full bg-sky-600/15 blur-[110px]"
          style={{ animationDelay: '-5s' }}
        />
        <div className="bg-grid entropy-grid absolute inset-0 opacity-[0.22]" />
      </div>

      <nav className="glass-dark sticky top-0 z-50 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <Logo size={36} />
            <div className="hidden sm:block">
              <div className="font-display text-sm font-bold">TradeLogger</div>
              <div className="text-[10px] uppercase tracking-[0.22em] text-slate-400">
                {isLogin ? 'Sign in' : isSignup ? 'Create account' : 'Account'}
              </div>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              to="/"
              className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-200 transition hover:bg-white/10"
            >
              Home
            </Link>
            {!isLogin && (
              <Link
                to="/login"
                className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-200 transition hover:bg-white/10"
              >
                Sign in
              </Link>
            )}
            {!isSignup && (
              <Link
                to="/signup"
                className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black transition hover:bg-cyan-200"
              >
                Get started
              </Link>
            )}
          </div>
        </div>
      </nav>

      <main className="relative z-10 mx-auto grid min-h-[calc(100vh-4.5rem)] max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:px-8">
        <div className="anim-fade hidden lg:block" style={{ animationDelay: '80ms' }}>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1 text-xs font-medium text-cyan-200">
            <Sparkles className="h-3.5 w-3.5" />
            Private MT5 intelligence
          </div>
          <h2 className="mt-5 font-display text-4xl font-bold tracking-tight xl:text-5xl">
            Log every trade.
            <br />
            <span className="bg-gradient-to-r from-cyan-300 to-teal-200 bg-clip-text text-transparent">
              Own your edge.
            </span>
          </h2>
          <p className="mt-4 max-w-md text-slate-400">
            Create an account with a username and password. Your data is saved to the database —
            log out anytime and sign back in with the same details.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-slate-300">
            {[
              'No email confirmation required',
              'Strong passwords enforced',
              'Account saved to your TradeLogger database',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="auth-card-in relative mx-auto w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-slate-950/70 p-7 shadow-2xl shadow-cyan-950/40 backdrop-blur-xl sm:p-8">
          <div className="relative mb-7 text-center">
            <div className="mb-4 flex justify-center lg:hidden">
              <Logo size={48} />
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-[1.7rem]">{title}</h1>
            <p className="mt-1.5 text-sm text-slate-400">{subtitle}</p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200"
            >
              {error}
            </div>
          )}
          {info && (
            <div
              role="status"
              className="mb-4 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200"
            >
              {info}
            </div>
          )}

          <form onSubmit={handleSubmit} className="relative space-y-4" noValidate>
            {isSignup && (
              <FieldShell label="Display name" htmlFor="displayName">
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="displayName"
                    type="text"
                    autoComplete="nickname"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Trader"
                    disabled={loading}
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </FieldShell>
            )}

            {!isUpdatePassword && !isReset && (
              <FieldShell label="Username" htmlFor="username">
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="username"
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="trader_one"
                    disabled={loading}
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </FieldShell>
            )}

            {!isReset && (
              <FieldShell label={isUpdatePassword ? 'New password' : 'Password'} htmlFor="password">
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={isSignup || isUpdatePassword ? 10 : 1}
                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={loading}
                    className={`${inputClass} pl-10 pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 transition hover:text-slate-200"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {(isSignup || isUpdatePassword) && <PasswordStrength password={password} />}
              </FieldShell>
            )}

            {(isSignup || isUpdatePassword) && (
              <FieldShell label="Confirm password" htmlFor="confirmPassword">
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="confirmPassword"
                    type={showConfirm ? 'text' : 'password'}
                    required
                    minLength={10}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={loading}
                    className={`${inputClass} pl-10 pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 transition hover:text-slate-200"
                    aria-label={showConfirm ? 'Hide password' : 'Show password'}
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {confirmPassword && password !== confirmPassword && (
                  <p className="mt-1.5 text-xs text-rose-400">Passwords do not match.</p>
                )}
              </FieldShell>
            )}

            <button
              type="submit"
              disabled={loading}
              className="anim-stagger group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-white px-4 py-3 text-sm font-semibold text-black transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-50"
              style={{ animationDelay: '200ms', borderRadius: '0.75rem' }}
            >
               {loading && <Loader2 className="h-4 w-4 animate-spin" />}
               <span>
                 {loading
                   ? isLogin
                     ? loadingStage === 'redirecting'
                       ? 'Welcome — redirecting…'
                       : 'Signing in…'
                     : isSignup
                       ? loadingStage === 'redirecting'
                         ? 'Account created — redirecting…'
                         : 'Creating account…'
                       : 'Please wait…'
                   : isLogin
                     ? 'Sign in'
                     : isSignup
                       ? 'Create account'
                       : isReset
                         ? 'Continue'
                         : 'Update password'}
              </span>
            </button>
          </form>

          <div className="mt-6 flex flex-col items-center gap-2 text-sm text-slate-400">
            {isLogin ? (
              <Link to="/signup" className="text-cyan-300 transition hover:text-cyan-200 hover:underline">
                Create an account
              </Link>
            ) : isSignup ? (
              <Link to="/login" className="text-cyan-300 transition hover:text-cyan-200 hover:underline">
                Already have an account? Sign in
              </Link>
            ) : (
              <Link to="/login" className="text-cyan-300 transition hover:text-cyan-200 hover:underline">
                Back to sign in
              </Link>
            )}
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
