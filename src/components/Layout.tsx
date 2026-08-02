import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  LayoutDashboard,
  LogOut,
  Radio,
  Settings as SettingsIcon,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/AuthContext';
import Logo from './Logo';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/connections', label: 'Connections', icon: Radio, end: false },
  { to: '/analytics', label: 'Analytics', icon: Activity, end: false },
  { to: '/notifications', label: 'Alerts', icon: Bell, end: false },
  { to: '/settings', label: 'Settings', icon: SettingsIcon, end: false },
];

export default function Layout({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleSignOut() {
    await signOut();
    navigate('/login');
  }

  const sidebar = (
    <div className="flex h-full flex-col gap-6">
      <div className="flex items-center gap-3 px-2">
        <Logo size={40} />
        <div>
          <div className="font-semibold tracking-tight">TradeLogger</div>
          <div className="text-xs text-slate-500">MT5 intelligence</div>
        </div>
      </div>

      <nav className="flex flex-col gap-1">
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-cyan-300/10 text-cyan-300'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
              }`
            }
          >
            <Icon className="h-4 w-4" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto">
        <div className="mb-3 flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.03] px-3 py-2.5">
          <div className="grid h-8 w-8 place-items-center rounded-full bg-cyan-300/20 text-sm font-semibold text-cyan-200">
            {(user?.email || 'T').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm text-slate-200">{user?.email}</div>
            <div className="text-xs text-slate-500">Signed in</div>
          </div>
        </div>
        <button
          onClick={handleSignOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-400 transition hover:bg-rose-400/10 hover:text-rose-300"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#060b16] text-slate-100">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[36rem] w-[36rem] rounded-full bg-cyan-500/10 blur-[130px]" />
        <div className="absolute -right-32 top-1/3 h-[32rem] w-[32rem] rounded-full bg-violet-500/10 blur-[130px]" />
        <div className="absolute inset-0 opacity-[0.18] [background-image:linear-gradient(rgba(148,163,184,.12)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,.12)_1px,transparent_1px)] [background-size:42px_42px]" />
      </div>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-white/10 bg-slate-950/70 p-4 backdrop-blur-xl lg:block">
        {sidebar}
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-slate-950/70 px-4 py-3 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-2">
          <Logo size={32} />
          <span className="font-semibold">TradeLogger</span>
        </div>
        <button onClick={() => setMobileOpen(!mobileOpen)} className="rounded-lg border border-white/10 p-2 text-slate-300">
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-slate-950/95 p-4 backdrop-blur-xl lg:hidden">
          <div className="mb-4 flex justify-end">
            <button onClick={() => setMobileOpen(false)} className="rounded-lg border border-white/10 p-2 text-slate-300">
              <X className="h-4 w-4" />
            </button>
          </div>
          {sidebar}
        </div>
      )}

      <main className="relative lg:pl-60">
        <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-7 lg:px-10">
          {children}
        </div>
      </main>
    </div>
  );
}

