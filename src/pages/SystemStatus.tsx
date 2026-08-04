import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Activity, BellRing, Database, HardDrive, Monitor, RefreshCw, Router, Save, ShieldCheck, Wifi, X } from 'lucide-react';
import api from '../lib/api';
import type { AccountInfo, LiveStatus, Settings } from '../lib/types';
import { formatWithTimezone } from '../lib/timezone';

type Health = { ok: boolean; db: boolean; ts: number; latency: number };
type BrowserStorage = { quota: number; usage: number } | null;

const bytes = (value = 0) => value > 1024 ** 3 ? `${(value / 1024 ** 3).toFixed(2)} GB` : value > 1024 ** 2 ? `${(value / 1024 ** 2).toFixed(1)} MB` : `${Math.round(value / 1024)} KB`;
const age = (timestamp: number | null | undefined) => {
  if (!timestamp) return 'No heartbeat yet';
  const seconds = Math.max(0, Math.round(Date.now() / 1000 - timestamp));
  return seconds < 60 ? `${seconds}s ago` : `${Math.floor(seconds / 60)}m ago`;
};

export default function SystemStatus() {
  const [health, setHealth] = useState<Health | null>(null);
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [storage, setStorage] = useState<BrowserStorage>(null);
  const [loading, setLoading] = useState(true);
  const [updated, setUpdated] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [alertEditorOpen, setAlertEditorOpen] = useState(false);
  const [alertSaving, setAlertSaving] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    const results = await Promise.allSettled([api.health(), api.liveStatus(), api.accountInfo(), api.settings()]);
    const [healthResult, statusResult, accountResult, settingsResult] = results;
    if (healthResult.status === 'fulfilled') setHealth(healthResult.value); else setError('The API health check could not be reached.');
    if (statusResult.status === 'fulfilled') setStatus(statusResult.value);
    if (accountResult.status === 'fulfilled') setAccount(accountResult.value);
    if (settingsResult.status === 'fulfilled') setSettings(settingsResult.value.settings);
    if (navigator.storage?.estimate) {
      const estimate = await navigator.storage.estimate();
      setStorage({ quota: estimate.quota || 0, usage: estimate.usage || 0 });
    }
    setUpdated(new Date());
    setLoading(false);
  }, []);

  useEffect(() => { refresh(); const timer = window.setInterval(refresh, 15000); return () => window.clearInterval(timer); }, [refresh]);
  const mainConnection = status?.connections?.[0];
  const connected = status?.connected ?? false;
  const margin = account?.connections?.[0]?.marginLevel;
  const storagePercent = storage?.quota ? Math.round((storage.usage / storage.quota) * 100) : 0;
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;

  async function updateAlert(patch: Partial<Settings>) {
    if (!settings) return;
    setAlertSaving(true);
    setSettings((current) => (current ? { ...current, ...patch } : current));
    try {
      const result = await api.updateSettings(patch);
      setSettings(result.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save alert preference');
      refresh();
    } finally {
      setAlertSaving(false);
    }
  }

  async function requestDesktopAlerts() {
    if (!('Notification' in window)) return setError('Desktop notifications are not supported by this browser.');
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') setError('Desktop alerts are blocked. Enable notifications for this site in your browser settings.');
    else refresh();
  }

  return <div className="dashboard-admin space-y-6">
    <section className="dashboard-welcome"><div><p className="dashboard-eyebrow">TRADING SYSTEM</p><h1>System status</h1><p className="dashboard-subtitle">Live checks for the API, your MT5 terminals, browser workspace, and alert protection.</p></div><div className="flex items-center gap-3"><span className={`dashboard-status ${connected && health?.ok && health.db ? 'dashboard-status-live' : ''}`}><span />{connected && health?.ok && health.db ? 'All core services live' : 'Attention needed'}</span><button className="dashboard-button dashboard-button-primary" onClick={refresh}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Refresh</button></div></section>
    {error && <section className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">{error} Your previously received MT5 data remains available; try refreshing or check your connection.</section>}
    <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <StatusCard icon={Router} label="TradeLogger API" value={health?.ok ? 'Online' : 'Checking'} detail={health ? `${health.latency}ms response time` : 'Checking API availability'} healthy={Boolean(health?.ok)} />
      <StatusCard icon={Database} label="Trading database" value={health?.db ? 'Available' : 'Checking'} detail="Secure storage for trades and settings" healthy={Boolean(health?.db)} />
      <StatusCard icon={Activity} label="MT5 terminal" value={connected ? 'Connected' : 'Offline'} detail={mainConnection ? `Last heartbeat ${age(mainConnection.lastHeartbeat)}` : 'No terminal connected'} healthy={connected} />
      <StatusCard icon={ShieldCheck} label="Margin health" value={margin == null ? 'Awaiting MT5' : `${margin.toFixed(1)}%`} detail={margin == null ? 'Margin is reported by the terminal' : `${account?.openPositions || 0} open positions`} healthy={margin == null || margin >= 150} />
    </section>
    <section className="grid gap-4 xl:grid-cols-2">
      <div className="dashboard-panel"><PanelTitle label="MT5 SYNC DETAILS" title="Terminal and data pipeline" /><div className="space-y-4 p-5"><SystemRow label="Connection" value={mainConnection?.name || 'No MT5 connection configured'} /><SystemRow label="Account" value={mainConnection?.account_login ? `#${mainConnection.account_login}` : 'Waiting for verified terminal'} /><SystemRow label="Broker server" value={mainConnection?.account_server || '—'} /><SystemRow label="EA version" value={mainConnection?.ea_version || '—'} /><SystemRow label="Deals synced at startup" value={`${mainConnection?.synced_deals || 0}`} /><SystemRow label="Last heartbeat" value={mainConnection?.lastHeartbeat ? `${age(mainConnection.lastHeartbeat)} · ${formatWithTimezone(mainConnection.lastHeartbeat * 1000, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'No heartbeat received'} /></div><a href="/connections" className="dashboard-panel-link">Manage MT5 connections <span>→</span></a></div>
      <div className="dashboard-panel"><PanelTitle label="YOUR WORKSPACE" title="Browser and notification readiness" action={<button type="button" onClick={() => setAlertEditorOpen(true)} className="dashboard-button dashboard-button-muted">Edit alerts</button>} /><div className="space-y-4 p-5"><SystemRow label="Network" value={online ? 'Browser online' : 'Browser offline'} /><SystemRow label="Browser storage" value={storage ? `${bytes(storage.usage)} used of ${bytes(storage.quota)}` : 'Storage estimate unavailable'} /><SystemRow label="Workspace storage" value={storage ? `${storagePercent}% of browser quota` : '—'} /><SystemRow label="Desktop alerts" value={'Notification' in window ? Notification.permission === 'granted' ? 'Enabled' : Notification.permission === 'denied' ? 'Blocked by browser' : 'Not enabled' : 'Not supported'} action={'Notification' in window && Notification.permission !== 'granted' ? <button type="button" onClick={requestDesktopAlerts} className="dashboard-row-action">Enable</button> : undefined} /><AlertSwitch label="Loss alerts" checked={Boolean(settings?.notify_daily_loss)} disabled={!settings || alertSaving} onChange={(checked) => updateAlert({ notify_daily_loss: checked })} /><AlertSwitch label="Disconnect alerts" checked={Boolean(settings?.notify_disconnect)} disabled={!settings || alertSaving} onChange={(checked) => updateAlert({ notify_disconnect: checked })} /></div><a href="/settings" className="dashboard-panel-link">Configure all risk and alerts <span>→</span></a></div>
    </section>
    <section className="grid gap-4 lg:grid-cols-3"><SystemNote icon={Wifi} title="Connection check" detail={connected ? 'Your MT5 terminal is currently sending live heartbeats to TradeLogger.' : 'Attach the TradeLogger expert to an MT5 chart, enable Algo Trading, then wait for the first heartbeat.'} /><SystemNote icon={HardDrive} title="What this measures" detail="Browser storage is the quota available to this site—not the full disk capacity of your computer. Server CPU and disk metrics are intentionally not exposed to trading accounts." /><SystemNote icon={BellRing} title="Next protection step" detail={settings?.notify_daily_loss && settings?.notify_disconnect ? 'Your daily-loss and disconnect alerts are both enabled.' : 'Open Settings to enable daily loss, drawdown, margin, and MT5 disconnect alerts.'} /></section>
    <p className="text-right text-xs text-[color:var(--muted-foreground)]">Last updated: {updated ? updated.toLocaleTimeString() : '—'} · Refreshes every 15 seconds</p>
    {alertEditorOpen && settings && <AlertEditor settings={settings} saving={alertSaving} onClose={() => setAlertEditorOpen(false)} onSave={async (patch) => { await updateAlert(patch); setAlertEditorOpen(false); }} />}
  </div>;
}

function StatusCard({ icon: Icon, label, value, detail, healthy }: { icon: typeof Activity; label: string; value: string; detail: string; healthy: boolean }) { return <div className="dashboard-data-card"><div className={`dashboard-icon ${healthy ? 'dashboard-icon-green' : 'dashboard-icon-gold'}`}><Icon className="h-5 w-5" /></div><p>{label}</p><strong>{value}</strong><span>{detail}</span></div>; }
function PanelTitle({ label, title, action }: { label: string; title: string; action?: ReactNode }) { return <div className="dashboard-panel-heading"><div><p className="dashboard-eyebrow">{label}</p><h2>{title}</h2></div>{action}</div>; }
function SystemRow({ label, value, action }: { label: string; value: string; action?: ReactNode }) { return <div className="dashboard-status-row"><span>{label}</span><div className="flex items-center gap-2"><strong>{value}</strong>{action}</div></div>; }
function AlertSwitch({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void }) { return <div className="dashboard-status-row"><span>{label}</span><button type="button" role="switch" aria-checked={checked} aria-label={`Toggle ${label}`} disabled={disabled} onClick={() => onChange(!checked)} className={`dashboard-switch ${checked ? 'dashboard-switch-on' : ''}`}><span /></button></div>; }
function AlertEditor({ settings, saving, onClose, onSave }: { settings: Settings; saving: boolean; onClose: () => void; onSave: (patch: Partial<Settings>) => Promise<void> }) { const [draft, setDraft] = useState({ notify_daily_loss: settings.notify_daily_loss, notify_disconnect: settings.notify_disconnect, notify_drawdown: settings.notify_drawdown, notify_margin: settings.notify_margin, daily_loss_limit: settings.daily_loss_limit, margin_warning_pct: settings.margin_warning_pct }); return <div className="dashboard-modal-backdrop" onClick={onClose}><div className="dashboard-metric-modal" onClick={(event) => event.stopPropagation()}><button className="dashboard-modal-close" onClick={onClose} aria-label="Close alert editor"><X /></button><p className="dashboard-eyebrow">ALERT SETTINGS</p><h2>Protection controls</h2><div className="mt-5 space-y-4"><AlertSwitch label="Daily loss" checked={draft.notify_daily_loss} onChange={(value) => setDraft({ ...draft, notify_daily_loss: value })} /><AlertSwitch label="Disconnect" checked={draft.notify_disconnect} onChange={(value) => setDraft({ ...draft, notify_disconnect: value })} /><AlertSwitch label="Drawdown" checked={draft.notify_drawdown} onChange={(value) => setDraft({ ...draft, notify_drawdown: value })} /><AlertSwitch label="Margin warning" checked={draft.notify_margin} onChange={(value) => setDraft({ ...draft, notify_margin: value })} /><label className="block text-sm text-[color:var(--muted-foreground)]">Daily loss limit<input type="number" value={draft.daily_loss_limit} onChange={(event) => setDraft({ ...draft, daily_loss_limit: Number(event.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2 text-[color:var(--foreground)]" /></label><label className="block text-sm text-[color:var(--muted-foreground)]">Margin warning (%)<input type="number" value={draft.margin_warning_pct} onChange={(event) => setDraft({ ...draft, margin_warning_pct: Number(event.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2 text-[color:var(--foreground)]" /></label></div><div className="mt-5 flex justify-end gap-2"><button className="dashboard-button dashboard-button-muted" onClick={onClose}>Cancel</button><button className="dashboard-button dashboard-button-primary" disabled={saving} onClick={() => onSave(draft)}><Save className="h-4 w-4" />{saving ? 'Saving…' : 'Save alerts'}</button></div></div></div>; }
function SystemNote({ icon: Icon, title, detail }: { icon: typeof Activity; title: string; detail: string }) { return <div className="dashboard-tool-card"><div className="dashboard-icon"><Icon className="h-5 w-5" /></div><div><strong>{title}</strong><span>{detail}</span></div></div>; }
