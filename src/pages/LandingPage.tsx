import { Link } from 'react-router-dom';
import Logo from '../components/Logo';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#060b16] text-slate-100">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-20 top-0 h-[24rem] w-[24rem] rounded-full bg-cyan-500/10 blur-[120px]" />
        <div className="absolute right-0 top-1/3 h-[28rem] w-[28rem] rounded-full bg-violet-500/10 blur-[140px]" />
      </div>

      <main className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-6 py-8 sm:px-8 lg:px-10">
        <header className="flex items-center justify-between rounded-full border border-white/10 bg-slate-950/60 px-4 py-3 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <Logo size={36} />
            <div>
              <p className="text-sm font-semibold tracking-tight">TradeLogger</p>
              <p className="text-xs text-slate-500">MT5 intelligence</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/login" className="text-sm text-slate-300 transition hover:text-white">
              Sign in
            </Link>
            <Link
              to="/signup"
              className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-100"
            >
              Get started
            </Link>
          </div>
        </header>

        <section className="flex flex-1 flex-col items-center justify-center py-16 text-center sm:py-20 lg:py-24">
          <div className="mb-6 inline-flex items-center rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1 text-sm text-cyan-200">
            Live MT5 insights for modern traders
          </div>
          <h1 className="max-w-4xl text-4xl font-semibold tracking-tight text-white sm:text-5xl lg:text-7xl">
            Turn MT5 activity into clear insight
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-400 sm:text-xl">
            Capture trades, monitor performance, and understand what is moving your account without the usual spreadsheet pain.
          </p>
          <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row">
            <Link
              to="/signup"
              className="rounded-full bg-cyan-400 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300"
            >
              Create your account
            </Link>
            <Link to="/login" className="rounded-full border border-white/10 px-6 py-3 text-sm font-semibold text-slate-300 transition hover:border-cyan-400/40 hover:text-white">
              Already have an account?
            </Link>
          </div>

          <div className="mt-14 grid w-full max-w-5xl gap-4 rounded-3xl border border-white/10 bg-slate-950/70 p-6 shadow-2xl backdrop-blur-xl md:grid-cols-3">
            {[
              ['Live trade capture', 'Receive deal and account updates as your expert runs.'],
              ['Instant summaries', 'Spot balance trends, win rate, and recent performance quickly.'],
              ['Simple onboarding', 'Connect your MT5 setup and start tracking in minutes.'],
            ].map(([title, body]) => (
              <div key={title} className="rounded-2xl border border-white/10 bg-white/5 p-5 text-left">
                <h2 className="text-lg font-semibold text-white">{title}</h2>
                <p className="mt-2 text-sm leading-7 text-slate-400">{body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
