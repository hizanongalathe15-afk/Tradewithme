import { flushSync } from 'react-dom';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Loader2,
  Lock,
  User as UserIcon,
} from 'lucide-react';
import { apiUrl } from '../lib/config';
import api from '../lib/api';
import { useAuth } from '../lib/AuthContext';
import { useTheme } from '../lib/ThemeContext';
import {
  markWelcomePending,
  passwordValidationError,
} from '../lib/password';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import SiteFooter from './SiteFooter';
import PasswordStrength from './PasswordStrength';
import { QrLoginHost, QrScanPanel } from '../pages/QrAuth';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: Record<string, unknown>) => void;
          prompt: (cb?: (notification: { isNotDisplayed: () => boolean; isSkippedMoment: () => boolean }) => void) => void;
          renderButton: (el: HTMLElement, config: Record<string, unknown>) => void;
        };
      };
    };
  }
}

const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();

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
        className="mb-1.5 block text-xs font-medium uppercase tracking-[0.08em] text-black/40 dark:text-[var(--muted-foreground)]"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

const inputClass =
  'w-full rounded-lg border bg-white px-4 py-3 text-sm text-black/90 outline-none placeholder:text-black/30 transition focus:border-violet-500/40 focus:ring-2 focus:ring-violet-500/15 dark:bg-[var(--background)] dark:text-[var(--foreground)] dark:placeholder:text-[var(--muted-foreground)] dark:focus:border-violet-500/40';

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
  const [focused, setFocused] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'initiate' | 'confirm'>('initiate');
  const [resetToken, setResetToken] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const navigate = useNavigate();
  const { recoveryMode, user, loading: authLoading, login, clearRecoveryMode } = useAuth();
  const { theme } = useTheme();

  const isLogin = mode === 'login';
  const isSignup = mode === 'signup';
  const isReset = mode === 'reset';
  const isUpdatePassword = mode === 'update-password';

  // Standard QR login direction (automatic, no manual toggle):
  // - Desktop/laptop auth page → SHOW a QR (phone scans it)
  // - Phone auth page → SHOW a scanner (scans a PC's QR / profile QR)
  const isMobile = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const effectiveQrMode = isMobile ? 'scan' : 'show';

  const [searchParams] = useSearchParams();
  const addingAccount =
    searchParams.get('add') === '1' ||
    (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('tradelogger:add-account') === '1');

  // Deep-link: /reset-password?token=...
  useEffect(() => {
    if (!isReset) return;
    const tokenFromUrl = (searchParams.get('token') || '').trim();
    if (!tokenFromUrl) return;
    setResetToken(tokenFromUrl);
    setResetStep('confirm');
    setInfo('Choose a new password for your account.');
  }, [isReset, searchParams]);

  // Update-password page requires a signed-in session.
  useEffect(() => {
    if (!isUpdatePassword || authLoading) return;
    if (!user) navigate('/login', { replace: true });
  }, [isUpdatePassword, authLoading, user, navigate]);

  // Lightweight grain — throttled so login stays snappy
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduce =
      document.documentElement.classList.contains('reduce-motion') ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let last = 0;

    function resize() {
      canvas!.width = Math.min(window.innerWidth, 1440);
      canvas!.height = Math.min(window.innerHeight, 900);
    }
    resize();
    window.addEventListener('resize', resize);

    function draw(ts: number) {
      if (ts - last < 120) {
        raf = requestAnimationFrame(draw);
        return;
      }
      last = ts;
      const { width, height } = canvas!;
      if (!width || !height) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const imageData = ctx!.createImageData(width, height);
      const data = imageData.data;
      for (let i = 0; i < data.length; i += 16) {
        const v = Math.random() * 55;
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
        data[i + 3] = 14;
      }
      ctx!.putImageData(imageData, 0, 0);
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    if (addingAccount) return;
    if (!authLoading && user && !recoveryMode && (isLogin || isSignup)) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, recoveryMode, isLogin, isSignup, authLoading, navigate, addingAccount]);

  useEffect(() => {
    const notice = sessionStorage.getItem('tradelogger:logout-notice');
    if (notice) {
      setInfo(notice);
      sessionStorage.removeItem('tradelogger:logout-notice');
    }
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (isReset) {
      if (resetStep === 'initiate') {
        const uname = normalizeUsername(username);
        if (!USERNAME_RE.test(uname)) {
          setError('Enter a valid username.');
          return;
        }

        setLoading(true);
        setLoadingStage('connecting');
        try {
          const res = await fetch(apiUrl('/api/auth/reset-password'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: uname }),
          });
          const body = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(body.error || 'Reset request failed.');

          if (body.resetToken) {
            setResetToken(body.resetToken);
            setResetStep('confirm');
            setPassword('');
            setConfirmPassword('');
            setInfo('Choose a new password to finish resetting your account.');
            navigate(`/reset-password?token=${encodeURIComponent(body.resetToken)}`, { replace: true });
          } else {
            setError('No password reset is available for that username. Check the spelling or sign in with Google.');
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Password reset failed.');
        } finally {
          setLoading(false);
        }
        return;
      }

      if (!resetToken.trim()) {
        setError('Reset session expired. Start again with your username.');
        setResetStep('initiate');
        return;
      }

      const pwdErr = passwordValidationError(password, confirmPassword);
      if (pwdErr) {
        setError(pwdErr);
        return;
      }

      setLoading(true);
      setLoadingStage('verifying');
      try {
        const res = await fetch(apiUrl('/api/auth/reset-password/confirm'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: resetToken,
            new_password: password,
            confirm_password: confirmPassword,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Reset confirmation failed.');

        try {
          sessionStorage.setItem(
            'tradelogger:logout-notice',
            body.message || 'Password has been reset. Sign in with your new password.',
          );
        } catch {
          /* ignore */
        }
        navigate('/login', { replace: true });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Password reset failed.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (isUpdatePassword) {
      if (!currentPassword) {
        setError('Enter your current password.');
        return;
      }
      const pwdErr = passwordValidationError(password, confirmPassword);
      if (pwdErr) {
        setError(pwdErr);
        return;
      }
      if (currentPassword === password) {
        setError('New password must be different from your current password.');
        return;
      }

      setLoading(true);
      setLoadingStage('verifying');
      try {
        await api.changePassword(currentPassword, password, confirmPassword);
        clearRecoveryMode();
        setInfo('Password updated. You can continue to your workspace.');
        setCurrentPassword('');
        setPassword('');
        setConfirmPassword('');
        navigate('/settings', { replace: true });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not update password.');
      } finally {
        setLoading(false);
      }
      return;
    }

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

      flushSync(() => {
        login(body);
      });
      try {
        sessionStorage.removeItem('tradelogger:add-account');
      } catch {
        /* ignore */
      }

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

  async function completeGoogleLogin(idToken: string) {
    setError(null);
    setLoading(true);
    setLoadingStage('verifying');
    try {
      const res = await fetch(apiUrl('/api/auth/google'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_token: idToken }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Google sign-in failed (${res.status})`);
      if (!body.access_token) throw new Error('Server did not return a login session.');
      flushSync(() => {
        login(body);
      });
      try {
        sessionStorage.removeItem('tradelogger:add-account');
      } catch {
        /* ignore */
      }
      setLoadingStage('redirecting');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  }

  function startGoogleSignIn() {
    setError(null);
    if (!GOOGLE_CLIENT_ID) {
      setError('Google sign-in is not configured. Set VITE_GOOGLE_CLIENT_ID (and GOOGLE_CLIENT_ID on the API).');
      return;
    }

    const run = () => {
      if (!window.google?.accounts?.id) {
        setError('Google Sign-In script failed to load. Check your network and try again.');
        return;
      }
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response: { credential?: string }) => {
          if (response?.credential) void completeGoogleLogin(response.credential);
          else setError('Google did not return a credential.');
        },
        auto_select: false,
        cancel_on_tap_outside: true,
        use_fedcm_for_prompt: true,
      });
      window.google.accounts.id.prompt((notification) => {
        if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
          // Fallback: open the Google accounts chooser via a temporary button render.
          const host = document.getElementById('tl-google-btn-host');
          if (host) {
            host.innerHTML = '';
            window.google?.accounts.id.renderButton(host, {
              type: 'standard',
              theme: theme === 'dark' ? 'filled_black' : 'outline',
              size: 'large',
              text: 'continue_with',
              shape: 'pill',
              width: 280,
            });
            const btn = host.querySelector('div[role="button"]') as HTMLElement | null;
            btn?.click();
          }
        }
      });
    };

    if (window.google?.accounts?.id) {
      run();
      return;
    }

    const existing = document.querySelector('script[data-tl-google]');
    if (existing) {
      existing.addEventListener('load', run, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.tlGoogle = '1';
    script.onload = run;
    script.onerror = () => setError('Could not load Google Sign-In.');
    document.head.appendChild(script);
  }

  const title = isLogin
    ? 'Welcome back.'
    : isSignup
      ? 'Join the platform.'
      : isReset
        ? resetStep === 'initiate'
          ? 'Forgot password'
          : 'Choose a new password'
        : 'Change password';
  const subtitle = isLogin
    ? 'Sign in to continue to your workspace.'
    : isSignup
      ? 'Create your account in seconds.'
      : isReset
        ? resetStep === 'initiate'
          ? 'Enter your username to start a password reset.'
          : 'Enter and confirm your new password below.'
        : 'Enter your current password, then choose a new one.';

  const isAuthPage = isLogin || isSignup;

  return (
    <div className="auth-shell relative min-h-screen w-full overflow-hidden bg-[#f5f5f7] text-black dark:bg-[var(--background)] dark:text-[var(--foreground)]">
      {/* Animated grain */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 z-0"
        style={{ mixBlendMode: 'multiply', opacity: 0.12 }}
      />

      {/* Ambient glow */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <div
          className="absolute rounded-full"
          style={{
            top: '10%',
            left: '55%',
            width: 600,
            height: 600,
            background: 'radial-gradient(circle, rgba(100,82,240,0.10) 0%, transparent 70%)',
            transform: 'translate(-50%, -50%)',
            filter: 'blur(40px)',
          }}
        />
        <div
          className="absolute rounded-full"
          style={{
            bottom: '15%',
            left: '30%',
            width: 400,
            height: 400,
            background: 'radial-gradient(circle, rgba(100,160,255,0.08) 0%, transparent 70%)',
            transform: 'translate(-50%, 50%)',
            filter: 'blur(50px)',
          }}
        />
      </div>

      {/* Header nav */}
      <nav className="auth-nav relative z-20 border-b border-black/10 bg-white/70 px-4 py-3 backdrop-blur-xl dark:border-[var(--border)] dark:bg-[var(--card)]/70 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3">
            <Logo size={52} />
            <div className="hidden sm:block">
              <div className="font-display text-sm font-bold text-black dark:text-[var(--foreground)]">TradeLogger</div>
              <div className="text-[10px] uppercase tracking-[0.22em] text-black/40 dark:text-[var(--muted-foreground)]">
                {isLogin ? 'Sign in' : isSignup ? 'Create account' : 'Account'}
              </div>
            </div>
          </Link>
          <div className="hidden items-center gap-1 lg:flex">
            <a href="/#features" className="rounded-lg px-3 py-2 text-sm text-black/50 transition hover:bg-black/5 hover:text-black dark:text-[var(--muted-foreground)] dark:hover:bg-[var(--secondary)] dark:hover:text-[var(--foreground)]">Features</a>
            <a href="/#how-it-works" className="rounded-lg px-3 py-2 text-sm text-black/50 transition hover:bg-black/5 hover:text-black dark:text-[var(--muted-foreground)] dark:hover:bg-[var(--secondary)] dark:hover:text-[var(--foreground)]">How it works</a>
            <a href="/#pricing" className="rounded-lg px-3 py-2 text-sm text-black/50 transition hover:bg-black/5 hover:text-black dark:text-[var(--muted-foreground)] dark:hover:bg-[var(--secondary)] dark:hover:text-[var(--foreground)]">Pricing</a>
            <Link to="/help" className="rounded-lg px-3 py-2 text-sm text-black/50 transition hover:bg-black/5 hover:text-black dark:text-[var(--muted-foreground)] dark:hover:bg-[var(--secondary)] dark:hover:text-[var(--foreground)]">Help</Link>
            <Link to="/contact" className="rounded-lg px-3 py-2 text-sm text-black/50 transition hover:bg-black/5 hover:text-black dark:text-[var(--muted-foreground)] dark:hover:bg-[var(--secondary)] dark:hover:text-[var(--foreground)]">Contact</Link>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {!isLogin && (
              <Link
                to="/login"
                className="btn-vibrate rounded-lg border border-black/10 px-4 py-2 text-sm text-black/60 transition hover:bg-black/5 dark:border-[var(--border)] dark:text-[var(--muted-foreground)] dark:hover:bg-[var(--secondary)]"
              >
                Sign in
              </Link>
            )}
            {!isSignup && (
              <Link
                to="/signup"
                className="btn-vibrate rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-600"
              >
                Get started
              </Link>
            )}
          </div>
        </div>
      </nav>

      {/* Split layout */}
      <div className="relative z-10 flex min-h-[calc(100vh-4.5rem)] w-full">
        {/* Left — branding panel (hidden on mobile) */}
        <div className="hidden w-[46%] flex-col justify-between border-r border-black/10 px-16 py-14 lg:flex dark:border-[var(--border)]">
          <div>
            <Logo size={64} />
          </div>

          <div>
            <blockquote className="mb-8 font-serif text-4xl font-light leading-snug tracking-tight text-black/85 dark:text-[var(--foreground)]">
              "The simplest design<br />
              <em>is the hardest</em><br />
              to achieve."
            </blockquote>
            <div className="flex items-center gap-3">
              <div className="h-[1px] w-8 bg-[#6452f0]" />
              <span className="text-xs uppercase tracking-widest text-black/40 dark:text-[var(--muted-foreground)]">Dieter Rams</span>
            </div>
          </div>

          <div className="flex items-center gap-6">
            {['Privacy', 'Terms', 'Help'].map((t) => (
              <Link
                key={t}
                to={t === 'Help' ? '/help' : '/help'}
                className="btn-vibrate text-xs text-black/40 transition-colors duration-200 hover:text-black dark:text-[var(--muted-foreground)] dark:hover:text-[var(--foreground)]"
              >
                {t}
              </Link>
            ))}
          </div>
        </div>

        {/* Right — form panel */}
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-14">
          {/* Mobile logo */}
          <div className="mb-10 lg:hidden">
            <Logo size={64} />
          </div>
          <div id="tl-google-btn-host" className="sr-only" aria-hidden="true" />

          <div style={{ width: '100%', maxWidth: 380 }}>
            {isAuthPage ? (
              <>
                {/* Mode toggle */}
                <div
                  className="mb-10 flex rounded-xl border border-black/10 bg-white p-[3px] dark:border-[var(--border)] dark:bg-[var(--card)]"
                  style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}
                >
                  <ModeTab active={isLogin} onClick={() => navigate('/login')}>Sign in</ModeTab>
                  <ModeTab active={isSignup} onClick={() => navigate('/signup')}>Create account</ModeTab>
                </div>

                {/* Heading */}
                <div className="mb-8">
                  <h1 className="mb-2 font-serif text-[28px] font-light leading-tight tracking-[-0.02em] text-black/95 dark:text-[var(--foreground)]">
                    {title}
                  </h1>
                  <p className="text-sm text-black/40 dark:text-[var(--muted-foreground)]">{subtitle}</p>
                </div>

                {/* Social buttons */}
                <div className="mb-6 flex gap-3">
                  <SocialButton
                    icon={<GoogleIcon />}
                    label={loading ? 'Google…' : 'Google'}
                    onClick={startGoogleSignIn}
                    disabled={loading}
                  />
                  <SocialButton icon={<GithubIcon />} label="GitHub" disabled title="GitHub sign-in coming soon" />
                </div>
                {addingAccount && (
                  <p className="mb-4 rounded-xl border border-[color:var(--primary)]/25 bg-[color:var(--primary)]/10 px-3 py-2 text-xs text-[color:var(--primary)]">
                    Adding another account — your current session stays saved so you can switch anytime.
                  </p>
                )}

                {/* Divider */}
                <div className="mb-6 flex items-center gap-4">
                  <div className="h-[1px] flex-1 bg-black/10" />
                  <span className="text-xs tracking-[0.06em] text-black/40 dark:text-[var(--muted-foreground)]">or</span>
                  <div className="h-[1px] flex-1 bg-black/10" />
                </div>
              </>
            ) : (
              <div className="mb-10">
                <h1 className="mb-2 font-serif text-[28px] font-light leading-tight tracking-[-0.02em] text-black/95 dark:text-[var(--foreground)]">
                  {title}
                </h1>
                <p className="text-sm text-black/40 dark:text-[var(--muted-foreground)]">{subtitle}</p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-600"
              >
                {error}
              </div>
            )}
            {info && (
              <div
                role="status"
                className="mb-4 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-600"
              >
                {info}
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              {isSignup && (
                <FieldShell label="Display name" htmlFor="displayName">
                  <div className="relative">
                     <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-black/30 dark:text-[var(--muted-foreground)]" />
                     <input
                       id="displayName"
                      type="text"
                      autoComplete="nickname"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Trader"
                      disabled={loading}
                      onFocus={() => setFocused('displayName')}
                      onBlur={() => setFocused(null)}
                      className={`${inputClass} pl-10`}
                      style={{
                        borderColor: focused === 'displayName' ? 'rgba(100,82,240,0.4)' : 'var(--border)',
                        boxShadow: focused === 'displayName' ? '0 0 0 3px rgba(123,110,246,0.12)' : 'none',
                      }}
                    />
                  </div>
                </FieldShell>
              )}

               {!isUpdatePassword && !(isReset && resetStep === 'confirm') && (
                <FieldShell label="Username" htmlFor="username">
                  <div className="relative">
                      <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-black/30 dark:text-[var(--muted-foreground)]" />
                      <input
                        id="username"
                       type="text"
                       required
                       autoComplete="username"
                       value={username}
                       onChange={(e) => setUsername(e.target.value)}
                       placeholder="trader_one"
                       disabled={loading}
                       onFocus={() => setFocused('username')}
                       onBlur={() => setFocused(null)}
                       className={`${inputClass} pl-10`}
                       style={{
                         borderColor: focused === 'username' ? 'rgba(100,82,240,0.4)' : 'var(--border)',
                         boxShadow: focused === 'username' ? '0 0 0 3px rgba(123,110,246,0.12)' : 'none',
                       }}
                     />
                  </div>
                </FieldShell>
              )}

              {isUpdatePassword && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium tracking-[0.04em] text-black/40 dark:text-[var(--muted-foreground)]" htmlFor="currentPassword">
                      Current password
                    </label>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-black/30 dark:text-[var(--muted-foreground)]" />
                    <input
                      id="currentPassword"
                      type={showCurrent ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••••••••"
                      disabled={loading}
                      onFocus={() => setFocused('current')}
                      onBlur={() => setFocused(null)}
                      className={`${inputClass} pl-10 pr-11`}
                      style={{
                        borderColor: focused === 'current' ? 'rgba(100,82,240,0.4)' : 'var(--border)',
                        boxShadow: focused === 'current' ? '0 0 0 3px rgba(123,110,246,0.12)' : 'none',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrent((v) => !v)}
                      className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-md p-1.5 text-black/40 transition-none hover:bg-black/5 hover:text-black/70 dark:text-[var(--muted-foreground)] dark:hover:bg-white/5 dark:hover:text-[var(--foreground)]"
                      aria-label={showCurrent ? 'Hide password' : 'Show password'}
                    >
                      {showCurrent ? <EyeOff className="h-4 w-4 shrink-0" /> : <Eye className="h-4 w-4 shrink-0" />}
                    </button>
                  </div>
                </div>
              )}

               {!isReset && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium tracking-[0.04em] text-black/40 dark:text-[var(--muted-foreground)]" htmlFor="password">
                      {isUpdatePassword ? 'New password' : 'Password'}
                    </label>
                    {isLogin && (
                      <Link
                        to="/reset-password"
                        className="btn-vibrate text-xs transition-colors duration-150 hover:text-[#7b6ef6]"
                        style={{ color: 'var(--primary)', textDecoration: 'none' }}
                      >
                        Forgot password?
                      </Link>
                    )}
                  </div>
                  <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-black/30 dark:text-[var(--muted-foreground)]" />
                      <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={isSignup || isUpdatePassword ? 10 : 1}
                        autoComplete={isLogin ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                        disabled={loading}
                        onFocus={() => setFocused('pass')}
                        onBlur={() => setFocused(null)}
                        className={`${inputClass} pl-10 pr-11`}
                       style={{
                         borderColor: focused === 'pass' ? 'rgba(100,82,240,0.4)' : 'var(--border)',
                         boxShadow: focused === 'pass' ? '0 0 0 3px rgba(123,110,246,0.12)' : 'none',
                       }}
                      />
                       <button
                         type="button"
                         onClick={() => setShowPassword((v) => !v)}
                         className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-md p-1.5 text-black/40 transition-none hover:bg-black/5 hover:text-black/70 dark:text-[var(--muted-foreground)] dark:hover:bg-white/5 dark:hover:text-[var(--foreground)]"
                         aria-label={showPassword ? 'Hide password' : 'Show password'}
                       >
                        {showPassword ? <EyeOff className="h-4 w-4 shrink-0" /> : <Eye className="h-4 w-4 shrink-0" />}
                      </button>
                  </div>
                  {(isSignup || isUpdatePassword) && <PasswordStrength password={password} />}
                </div>
              )}

              {isReset && resetStep === 'confirm' && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium tracking-[0.04em] text-black/40 dark:text-[var(--muted-foreground)]" htmlFor="password">
                      New password
                    </label>
                  </div>
                  <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-black/30 dark:text-[var(--muted-foreground)]" />
                      <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={10}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                        disabled={loading}
                        onFocus={() => setFocused('pass')}
                        onBlur={() => setFocused(null)}
                        className={`${inputClass} pl-10 pr-11`}
                       style={{
                         borderColor: focused === 'pass' ? 'rgba(100,82,240,0.4)' : 'var(--border)',
                         boxShadow: focused === 'pass' ? '0 0 0 3px rgba(123,110,246,0.12)' : 'none',
                       }}
                      />
                       <button
                         type="button"
                         onClick={() => setShowPassword((v) => !v)}
                         className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-md p-1.5 text-black/40 transition-none hover:bg-black/5 hover:text-black/70 dark:text-[var(--muted-foreground)] dark:hover:bg-white/5 dark:hover:text-[var(--foreground)]"
                         aria-label={showPassword ? 'Hide password' : 'Show password'}
                       >
                        {showPassword ? <EyeOff className="h-4 w-4 shrink-0" /> : <Eye className="h-4 w-4 shrink-0" />}
                      </button>
                  </div>
                  <PasswordStrength password={password} />
                </div>
              )}

               {(isSignup || isUpdatePassword || (isReset && resetStep === 'confirm')) && (
                <FieldShell label={isSignup ? 'Confirm password' : 'Confirm new password'} htmlFor="confirmPassword">
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-black/30 dark:text-[var(--muted-foreground)]" />
                    <input
                      id="confirmPassword"
                      type={showConfirm ? 'text' : 'password'}
                      required
                      minLength={10}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••••••"
                      disabled={loading}
                      onFocus={() => setFocused('confirm')}
                      onBlur={() => setFocused(null)}
                      className={`${inputClass} pl-10 pr-11`}
                       style={{
                         borderColor: focused === 'confirm' ? 'rgba(100,82,240,0.4)' : 'var(--border)',
                         boxShadow: focused === 'confirm' ? '0 0 0 3px rgba(123,110,246,0.12)' : 'none',
                       }}
                    />
                     <button
                       type="button"
                       onClick={() => setShowConfirm((v) => !v)}
                       className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-md p-1.5 text-black/40 transition-none hover:bg-black/5 hover:text-black/70 dark:text-[var(--muted-foreground)] dark:hover:bg-white/5 dark:hover:text-[var(--foreground)]"
                       aria-label={showConfirm ? 'Hide password' : 'Show password'}
                     >
                       {showConfirm ? <EyeOff className="h-4 w-4 shrink-0" /> : <Eye className="h-4 w-4 shrink-0" />}
                     </button>
                  </div>
                  {confirmPassword && password !== confirmPassword && (
                    <p className="mt-1.5 text-xs text-rose-500">Passwords do not match.</p>
                  )}
                </FieldShell>
              )}

              {isSignup && (
                <p className="text-xs leading-relaxed text-black/40 dark:text-[var(--muted-foreground)]">
                  By creating an account you agree to our{' '}
                  <a href="/help" style={{ color: 'var(--primary)', textDecoration: 'none' }} className="hover:text-[#7b6ef6]">Terms</a>
                   {' '}and{' '}
                  <a href="/help" style={{ color: 'var(--primary)', textDecoration: 'none' }} className="hover:text-[#7b6ef6]">Privacy Policy</a>.
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-vibrate btn-vibrate-soft group relative mt-1 flex w-full items-center justify-center gap-2 rounded-lg px-5 py-3.5 text-sm font-medium tracking-[0.02em] text-white"
                style={{
                  background: loading
                    ? 'rgba(123,110,246,0.5)'
                    : 'linear-gradient(135deg, #6452f0 0%, #7b6ef6 50%, #9d91ff 100%)',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 20px rgba(100,82,240,0.25)',
                  transition: 'opacity 0.2s, transform 0.15s',
                }}
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {loading
                  ? isLogin
                    ? loadingStage === 'redirecting'
                      ? 'Welcome — redirecting…'
                      : 'Signing in…'
                    : isSignup
                      ? loadingStage === 'redirecting'
                        ? 'Account created — redirecting…'
                        : 'Creating account…'
                      : isReset
                        ? resetStep === 'initiate'
                          ? 'Starting reset…'
                          : 'Saving new password…'
                        : 'Updating password…'
                  : isLogin
                    ? 'Sign in'
                    : isSignup
                      ? 'Create account'
                      : isReset
                        ? resetStep === 'initiate'
                          ? 'Continue'
                          : 'Save new password'
                        : 'Update password'}
              </button>
            </form>

{isLogin && (
              <div className="mt-8">
                <div className="mb-3 text-[10px] uppercase tracking-[0.2em] text-black/40 dark:text-[var(--muted-foreground)]">
                  {effectiveQrMode === 'show' ? 'Scan with your phone' : 'Scan QR with this camera'}
                </div>
                {effectiveQrMode === 'show' ? (
                  <QrLoginHost
                    onAuthenticated={(tokens) => {
                      flushSync(() => {
                        login(tokens);
                      });
                      navigate('/dashboard', { replace: true });
                    }}
                  />
                ) : (
                  <QrScanPanel
                    onAuthenticated={(tokens) => {
                      flushSync(() => {
                        login(tokens);
                      });
                      navigate('/dashboard', { replace: true });
                    }}
                  />
                )}
              </div>
            )}

            {(isLogin || isSignup || isReset) && (
            <p className="mt-8 text-center text-xs text-black/40 dark:text-[var(--muted-foreground)]">
              {isReset
                ? 'Remembered your password? '
                : isLogin
                  ? "Don't have an account? "
                  : 'Already have an account? '}
              <button
                onClick={() => navigate(isReset || isSignup ? '/login' : '/signup')}
                className="btn-vibrate text-xs"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6452f0', fontFamily: 'inherit', fontSize: 12, padding: 0 }}
              >
                {isReset || isSignup ? 'Sign in' : 'Create one'}
              </button>
            </p>
            )}
            {isReset && resetStep === 'confirm' && (
              <p className="mt-3 text-center text-xs text-black/40 dark:text-[var(--muted-foreground)]">
                <button
                  type="button"
                  onClick={() => {
                    setResetStep('initiate');
                    setResetToken('');
                    setPassword('');
                    setConfirmPassword('');
                    setError(null);
                    setInfo(null);
                    navigate('/reset-password', { replace: true });
                  }}
                  className="btn-vibrate text-xs"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6452f0', fontFamily: 'inherit', fontSize: 12, padding: 0 }}
                >
                  Start over
                </button>
              </p>
            )}
          </div>
        </div>
      </div>

      <SiteFooter />
    </div>
  );
}

function ModeTab({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="btn-vibrate flex-1 rounded-lg px-3 py-2 text-[13px] transition-all duration-200"
      style={{
        background: active ? 'var(--card)' : 'transparent',
        color: active ? 'var(--foreground)' : 'var(--muted-foreground)',
        fontWeight: active ? 500 : 400,
        cursor: 'pointer',
        boxShadow: active ? '0 1px 4px rgba(0,0,0,0.12)' : 'none',
      }}
    >
      {children}
    </button>
  );
}

function SocialButton({
  icon,
  label,
  onClick,
  disabled,
  title,
}: {
  icon: ReactNode;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
}) {
  const [hov, setHov] = useState(false);
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      className="btn-vibrate flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[13px]"
      style={{
        border: `1px solid ${hov && !disabled ? 'rgba(100,82,240,0.4)' : 'var(--border)'}`,
        background: hov && !disabled ? 'var(--card)' : 'transparent',
        color: 'var(--foreground)',
        fontFamily: 'inherit',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled && !onClick ? 0.55 : 1,
        transition: 'all 0.18s',
        boxShadow: hov && !disabled ? '0 2px 8px rgba(0,0,0,0.06)' : 'none',
      }}
    >
      {icon}
      {label}
    </button>
  );
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}

function GithubIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="rgba(0,0,0,0.75)">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}
