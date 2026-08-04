import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import ConfirmDialog from './ConfirmDialog';
import ProfileQuickView from './ProfileQuickView';
import {
  Activity,
  Bell,
  Check,
  ChevronDown,
  LayoutDashboard,
  ListTree,
  LogOut,
  Menu,
  PanelLeftClose,
  Plus,
  Radio,
  Search,
  Settings as SettingsIcon,
  Server,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/AuthContext';
import { firstNameFromUser } from '../lib/auth';
import { useSplitScreen, SplitScreenProvider } from '../lib/SplitScreenContext';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import SearchDialog, { useSearchShortcut } from './SearchDialog';
import SiteFooter from './SiteFooter';
import CurrencyPicker from './CurrencyPicker';
import WorkspaceStage from './WorkspaceStage';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/activity', label: 'Activity', icon: ListTree, end: false },
  { to: '/connections', label: 'Connections', icon: Radio, end: false },
  { to: '/analytics', label: 'Analytics', icon: Activity, end: false },
  { to: '/notifications', label: 'Alerts', icon: Bell, end: false },
  { to: '/system-status', label: 'System status', icon: Server, end: false },
  { to: '/settings', label: 'Settings', icon: SettingsIcon, end: false },
];

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <SplitScreenProvider>
      <LayoutInner>{children}</LayoutInner>
    </SplitScreenProvider>
  );
}

function LayoutInner({ children }: { children: ReactNode }) {
  const { user, signOut, accounts, addAccount, switchAccount } = useAuth();
  const { split, setDraggingRoute } = useSplitScreen();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [profileViewOpen, setProfileViewOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  useSearchShortcut(() => setSearchOpen(true));

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) setAccountOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, []);

  async function handleSignOut() {
    setConfirmSignOut(false);
    await signOut();
    if (!localStorage.getItem('tradelogger:access_token')) navigate('/login');
  }

  const userName = firstNameFromUser({
    display_name: user?.display_name || user?.username,
    username: user?.username,
    email: user?.email,
  });
  const initial = userName.slice(0, 1).toUpperCase();
  const closeNavigation = () => setMobileOpen(false);
  const otherAccounts = accounts.filter((a) => a.id !== user?.id);

  const sidebar = (compact = false) => (
    <div className="flex h-full flex-col">
      <div className={`flex h-24 items-center ${compact ? 'justify-center px-3' : 'gap-3 px-4'}`}>
        <Logo size={compact ? 48 : 58} />
        {!compact && (
          <div className="min-w-0">
            <div className="font-semibold tracking-tight text-[color:var(--foreground)]">TradeLogger</div>
            <div className="text-xs text-[color:var(--muted-foreground)]">Trading workspace</div>
          </div>
        )}
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-3 py-3" aria-label="Workspace navigation">
        {!compact && (
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[color:var(--muted-foreground)]">
            Workspace{split ? ' · drag to split' : ''}
          </p>
        )}
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={closeNavigation}
            title={compact ? label : undefined}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('text/tl-route', to);
              e.dataTransfer.setData('text/plain', to);
              e.dataTransfer.effectAllowed = 'copy';
              setDraggingRoute(to);
            }}
            onDragEnd={() => setDraggingRoute(null)}
            className={({ isActive }) =>
              `workspace-nav-item ${compact ? 'justify-center px-2' : 'gap-3 px-3'} ${isActive ? 'workspace-nav-item-active' : ''}`
            }
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            {!compact && <span>{label}</span>}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-[color:var(--border)] p-3">
        <NavLink
          to="/settings"
          onClick={closeNavigation}
          title={compact ? 'Account settings' : undefined}
          className={({ isActive }) => `workspace-nav-item ${compact ? 'justify-center px-2' : 'gap-3 px-3'} ${isActive ? 'workspace-nav-item-active' : ''}`}
        >
          <div className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full bg-[color:var(--primary)] text-xs font-bold text-[color:var(--primary-foreground)]">
            {user?.avatar_url ? <img src={user.avatar_url} alt="" className="h-full w-full object-cover" /> : initial}
          </div>
          {!compact && <span className="min-w-0 truncate">{userName}</span>}
        </NavLink>
      </div>
    </div>
  );

  return (
    <div className="workspace-shell min-h-screen bg-[color:var(--background)] text-[color:var(--foreground)]">
      <aside className={`workspace-sidebar fixed inset-y-0 left-0 z-40 hidden transition-[width] duration-300 lg:block ${sidebarCollapsed ? 'w-[84px]' : 'w-[280px]'}`}>
        {sidebar(sidebarCollapsed)}
      </aside>

      <div className={`min-h-screen transition-[padding] duration-300 ${sidebarCollapsed ? 'lg:pl-[84px]' : 'lg:pl-[280px]'}`}>
        <header className="workspace-topbar sticky top-0 z-30">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((value) => !value)}
              className="workspace-icon-button hidden lg:grid"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <PanelLeftClose className={`h-5 w-5 transition-transform ${sidebarCollapsed ? 'rotate-180' : ''}`} />
            </button>
            <button type="button" onClick={() => setMobileOpen(true)} className="workspace-icon-button grid lg:hidden" aria-label="Open navigation">
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden min-w-0 sm:block">
              <p className="text-sm font-semibold text-[color:var(--foreground)]">Trading overview</p>
              <p className="text-xs text-[color:var(--muted-foreground)]">Your live performance workspace</p>
            </div>
            <button onClick={() => setSearchOpen(true)} className="workspace-search ml-auto hidden max-w-md md:flex" aria-label="Search">
              <Search className="h-4 w-4" />
              <span>Search your workspace</span>
              <kbd>⌘ K</kbd>
            </button>
            <button onClick={() => setSearchOpen(true)} className="workspace-icon-button ml-auto grid md:hidden" aria-label="Search">
              <Search className="h-5 w-5" />
            </button>
            <CurrencyPicker compact className="hidden sm:block" />
            <ThemeToggle />
            <div className="relative" ref={accountRef}>
              <button type="button" onClick={() => setAccountOpen((open) => !open)} className="workspace-account-trigger" aria-expanded={accountOpen}>
                {user?.avatar_url ? (
                  <img src={user.avatar_url} alt="Avatar" className="h-8 w-8 rounded-full object-cover" />
                ) : (
                  <div className="grid h-8 w-8 place-items-center rounded-full bg-[color:var(--primary)] text-xs font-bold text-[color:var(--primary-foreground)]">{initial}</div>
                )}
                <span className="hidden max-w-32 truncate text-sm font-medium sm:block">{userName}</span>
                <ChevronDown className={`hidden h-4 w-4 text-[color:var(--muted-foreground)] transition-transform sm:block ${accountOpen ? 'rotate-180' : ''}`} />
              </button>
              {accountOpen && (
                <div className="workspace-account-menu workspace-account-menu-glass">
                  <div className="border-b border-[color:var(--border)]/60 px-4 pb-3">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        className="relative shrink-0 overflow-hidden rounded-full ring-2 ring-[color:var(--primary)]/30 transition hover:ring-[color:var(--primary)]"
                        onClick={() => {
                          setAccountOpen(false);
                          setProfileViewOpen(true);
                        }}
                        aria-label="View profile photo"
                      >
                        {user?.avatar_url ? (
                          <img src={user.avatar_url} alt="Avatar" className="h-11 w-11 rounded-full object-cover" />
                        ) : (
                          <div className="grid h-11 w-11 place-items-center rounded-full bg-[color:var(--primary)] text-sm font-bold text-[color:var(--primary-foreground)]">{initial}</div>
                        )}
                      </button>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[color:var(--foreground)]">{user?.display_name || userName}</p>
                        <p className="mt-0.5 truncate text-xs text-[color:var(--muted-foreground)]">@{user?.username || 'trader'}</p>
                      </div>
                    </div>
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[color:var(--profit)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--profit)]" /> Active session
                    </p>
                  </div>

                  <div className="space-y-1 border-b border-[color:var(--border)]/60 p-2">
                    <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--muted-foreground)]">Accounts</p>
                    <div className="flex items-center gap-2 rounded-xl bg-[color:var(--primary)]/10 px-2.5 py-2">
                      <div className="grid h-8 w-8 place-items-center overflow-hidden rounded-full bg-[color:var(--primary)] text-xs font-bold text-white">
                        {user?.avatar_url ? <img src={user.avatar_url} alt="" className="h-full w-full object-cover" /> : initial}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{user?.display_name || userName}</p>
                        <p className="truncate text-[11px] text-[color:var(--muted-foreground)]">Current</p>
                      </div>
                      <Check className="h-4 w-4 text-[color:var(--primary)]" />
                    </div>
                    {otherAccounts.map((account) => {
                      const label = account.user.display_name || account.user.username;
                      const letter = label.slice(0, 1).toUpperCase();
                      return (
                        <button key={account.id} type="button" onClick={() => switchAccount(account.id)} className="workspace-menu-row">
                          <div className="grid h-8 w-8 place-items-center overflow-hidden rounded-full bg-[color:var(--secondary)] text-xs font-bold">
                            {account.user.avatar_url ? (
                              <img src={account.user.avatar_url} alt="" className="h-full w-full object-cover" />
                            ) : (
                              letter
                            )}
                          </div>
                          <span className="min-w-0 flex-1 truncate text-left">{label}</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        addAccount();
                      }}
                      className="workspace-menu-row text-[color:var(--primary)]"
                    >
                      <Plus className="h-4 w-4" /> Add another account
                    </button>
                  </div>

                  <div className="space-y-1 p-2">
                    <button
                      onClick={() => {
                        setAccountOpen(false);
                        setProfileViewOpen(true);
                      }}
                      className="workspace-menu-row"
                    >
                      <User className="h-4 w-4" /> View profile
                    </button>
                    <button onClick={() => { setAccountOpen(false); navigate('/settings'); }} className="workspace-menu-row">
                      <SettingsIcon className="h-4 w-4" /> Account settings
                    </button>
                    <button onClick={() => { setAccountOpen(false); setConfirmSignOut(true); }} className="workspace-menu-row workspace-menu-row-danger">
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="relative">
          <div className="mx-auto max-w-[1540px] px-4 py-6 sm:px-6 lg:px-8">
            <WorkspaceStage>{children}</WorkspaceStage>
          </div>
          <SiteFooter />
        </main>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button type="button" onClick={closeNavigation} className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm workspace-drawer-scrim" aria-label="Close navigation" />
          <aside className="workspace-sidebar workspace-drawer relative h-full w-[286px]">
            <button type="button" onClick={closeNavigation} className="workspace-icon-button absolute right-4 top-5 z-10">
              <X className="h-5 w-5" />
            </button>
            {sidebar(false)}
          </aside>
        </div>
      )}

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
      <ProfileQuickView open={profileViewOpen} onClose={() => setProfileViewOpen(false)} />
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
