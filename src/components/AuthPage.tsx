import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import Logo from './Logo';

type Mode = 'login' | 'signup' | 'reset';

export default function AuthPage({ mode }: { mode: Mode }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const isLogin = mode === 'login';
  const isSignup = mode === 'signup';
  const isReset = mode === 'reset';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!supabase) {
      setError('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.');
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate('/dashboard');
      } else if (isSignup) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName || email.split('@')[0] },
          },
        });
        if (error) throw error;
        setInfo('Account created! Check your email to confirm your sign-up, then sign in.');
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email);
        if (error) throw error;
        setInfo('Password reset email sent. Check your inbox.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#060b16] dark:text-slate-100 grid place-items-center px-4">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[36rem] w-[36rem] rounded-full bg-cyan-400/10 blur-[130px] dark:bg-cyan-500/10" />
        <div className="absolute -right-32 top-1/3 h-[32rem] w-[32rem] rounded-full bg-violet-400/10 blur-[130px] dark:bg-violet-500/10" />
      </div>
      <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white/70 p-8 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/70">
        <div className="mb-6 text-center">
          <div className="mb-4 flex justify-center">
            <Logo size={56} />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {isLogin ? 'Welcome back' : isSignup ? 'Create your account' : 'Reset password'}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {isLogin
              ? 'Sign in to your trading dashboard'
              : isSignup
                ? 'Your private MT5 trade journal'
                : 'We will email you a reset link'}
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">
            {error}
          </div>
        )}
        {info && (
          <div className="mb-4 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">
            {info}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignup && (
            <div>
              <label htmlFor="displayName" className="mb-1 block text-sm text-slate-500 dark:text-slate-400">
                Display name
              </label>
              <input
                id="displayName"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Trader"
                className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-cyan-400/60 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-300/50"
              />
            </div>
          )}
          <div>
            <label htmlFor="email" className="mb-1 block text-sm text-slate-500 dark:text-slate-400">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-cyan-400/60 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-300/50"
            />
          </div>
          {!isReset && (
            <div>
              <label htmlFor="password" className="mb-1 block text-sm text-slate-500 dark:text-slate-400">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-cyan-400/60 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-300/50"
              />
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cyan-600 disabled:opacity-50 dark:bg-white dark:text-slate-950 dark:hover:bg-cyan-100"
          >
            {loading ? 'Please wait…' : isLogin ? 'Sign in' : isSignup ? 'Create account' : 'Send reset link'}
          </button>
        </form>

        <div className="mt-6 flex flex-col items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          {isLogin ? (
            <>
              <Link to="/signup" className="text-cyan-600 hover:underline dark:text-cyan-300">Create an account</Link>
              <Link to="/reset-password" className="text-slate-500 hover:underline">Forgot password?</Link>
            </>
          ) : isSignup ? (
            <>
              <Link to="/login" className="text-cyan-600 hover:underline dark:text-cyan-300">Already have an account? Sign in</Link>
              <Link to="/reset-password" className="text-slate-500 hover:underline">Forgot password?</Link>
            </>
          ) : (
            <Link to="/login" className="text-cyan-600 hover:underline dark:text-cyan-300">Back to sign in</Link>
          )}
        </div>
      </div>
    </div>
  );
}

