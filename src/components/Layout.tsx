import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import ConfirmDialog from './ConfirmDialog';
import { useTheme } from '../lib/ThemeContext';
import {
  Activity,
  Bell,
  LayoutDashboard,
  LogOut,
  Radio,
  Search,
  Settings as SettingsIcon,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/AuthContext';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import SearchDialog, { useSearchShortcut } from './SearchDialog';
import SiteFooter from './SiteFooter';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/connections', label: 'Connections', icon: Radio, end: false },
  { to: '/analytics', label: 'Analytics', icon: Activity, end: false },
  { to: '/notifications', label: 'Alerts', icon: Bell, end: false },
  { to: '/settings', label: 'Settings', icon: SettingsIcon, end: false },
];

export default function Layout({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const { accentColor } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  useSearchShortcut(() => setSearchOpen(true));

  async function handleSignOut() {
    setConfirmSignOut(false);
    await signOut();
    navigate('/login');
  }

  const sidebar = (
    <div className="flex h-full flex-col gap-6">
      <div className="flex items-center gap-3 px-2">
        <Logo size={40} />
        <div>
          <div className="font-mono font-semibold tracking-tight text-[color:var(--foreground)]">TradeLogger</div>
          <div className="text-xs font-mono text-[color:var(--muted-foreground)]">MT5 intelligence</div>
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
              `flex items-center gap-3 px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'text-[color:var(--primary-foreground)] shadow-sm'
                  : 'text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] hover:text-[color:var(--foreground)]'
              }`
            }
            style={({ isActive }) => ({
              backgroundColor: isActive ? accentColor : undefined,
            })}
          >
            <Icon className="h-4 w-4" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto">
        <div className="mb-3 flex items-center gap-3 border border-[color:var(--border)] bg-[color:var(--card)] px-3 py-2.5">
          <div className="grid h-8 w-8 place-items-center bg-[color:var(--primary)] text-sm font-semibold text-[color:var(--primary-foreground)]">
            {(user?.username || user?.email || 'T').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm text-[color:var(--foreground)]">
              {user?.username || user?.email}
            </div>
            <div className="text-xs font-mono text-[color:var(--muted-foreground)]">Signed in</div>
          </div>
        </div>
        <button
          onClick={() => setConfirmSignOut(true)}
          className="flex w-full items-center gap-3 px-3 py-2.5 text-sm font-medium text-[color:var(--muted-foreground)] transition hover:bg-[color:var(--loss)]/10 hover:text-[color:var(--loss)]"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[color:var(--background)] text-[color:var(--foreground)]">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[36rem] w-[36rem] rounded-full bg-cyan-400/10 blur-[130px] dark:bg-cyan-500/10" />
        <div className="absolute -right-32 top-1/3 h-[32rem] w-[32rem] rounded-full bg-violet-400/10 blur-[130px] dark:bg-violet-500/10" />
        <div className="bg-grid absolute inset-0 opacity-60 dark:opacity-[0.18]" />
      </div>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-[color:var(--border)] bg-[color:var(--card)] p-4 lg:block">
        {sidebar}
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[color:var(--border)] bg-[color:var(--card)] px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2">
          <Logo size={32} />
          <span className="font-mono font-semibold">TradeLogger</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSearchOpen(true)}
            className="border border-[color:var(--border)] p-2 text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]"
            aria-label="Search"
          >
            <Search className="h-4 w-4" />
          </button>
          <ThemeToggle />
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="border border-[color:var(--border)] p-2 text-[color:var(--muted-foreground)]"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Desktop top search bar */}
      <div className="sticky top-0 z-20 hidden border-b border-[color:var(--border)] bg-[color:var(--card)] px-6 py-3 lg:block lg:pl-60">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setSearchOpen(true)}
            className="flex w-full max-w-sm items-center gap-3 border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2 text-sm text-[color:var(--muted-foreground)] hover:border-[color:var(--primary)]"
          >
            <Search className="h-4 w-4" />
            <span>Search…</span>
            <kbd className="ml-auto border border-[color:var(--border)] px-1.5 py-0.5 text-[10px] text-[color:var(--muted-foreground)]">⌘K</kbd>
          </button>
          <div className="flex items-center gap-2">
            <ThemeToggle />
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-[color:var(--background)] p-4 lg:hidden">
          <div className="mb-4 flex justify-end">
            <button onClick={() => setMobileOpen(false)} className="border border-[color:var(--border)] p-2 text-[color:var(--muted-foreground)]">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-col gap-3">
            {sidebar}
            <button
              onClick={() => {
                setMobileOpen(false);
                setConfirmSignOut(true);
              }}
              className="flex items-center justify-center gap-2 bg-[color:var(--loss)]/10 px-3 py-2.5 text-sm font-medium text-[color:var(--loss)]"
            >
              <LogOut className="h-4 w-4" />
              Log out
            </button>
          </div>
        </div>
      )}

      <main className="relative lg:pl-60">
        <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-7 lg:px-10">
          {children}
        </div>
        <SiteFooter />
      </main>

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />

      <ConfirmDialog
        open={confirmSignOut}
        title="Sign out?"
        message="You'll need to sign in again to access your trading data. Continue?"
        confirmLabel="Sign out"
        danger
        onConfirm={handleSignOut}
        onCancel={() => setConfirmSignOut(false)}
      />
    </div>
  );
}