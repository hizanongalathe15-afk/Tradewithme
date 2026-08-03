import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Link2, Save, Settings as SettingsIcon, ShieldAlert, Trash2, User } from 'lucide-react';
import api from '../lib/api';
import type { Profile, Settings as SettingsType } from '../lib/types';
import { useAuth } from '../lib/AuthContext';
import { useTheme } from '../lib/ThemeContext';
import { getTimeZoneOptions, setPreferredTimeZone } from '../lib/timezone';
import ConfirmDialog from '../components/ConfirmDialog';

export default function Settings() {
  const { user } = useAuth();
  const { accentColor, setAccentColor } = useTheme();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<SettingsType | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [shareEnabled, setShareEnabled] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmCreate, setConfirmCreate] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [confirmSave, setConfirmSave] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [me, settingsRes, shareRes] = await Promise.all([api.me(), api.settings(), api.getShare()]);
        if (!mounted) return;
        setProfile(me.profile);
        setSettings(settingsRes.settings);
        setShareToken(shareRes.shareToken);
        setShareEnabled(shareRes.shareEnabled);
      } catch (err) {
        if (mounted) setError(err instanceof Error ? err.message : 'Could not load settings');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setConfirmSave(true);
  }

  async function runSave() {
    if (!settings) return;
    setConfirmSave(false);
    setSaving(true);
    setError(null);
    try {
      await Promise.all([
        api.updateProfile({ display_name: profile?.display_name, timezone: profile?.timezone, accent_color: accentColor }),
        api.updateSettings(settings),
      ]);
      setPreferredTimeZone(profile?.timezone || 'UTC');
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save settings');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateShare() {
    setShareBusy(true);
    setError(null);
    try {
      const res = await api.createShare();
      setShareToken(res.shareToken);
      setShareEnabled(true);
      setConfirmCreate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create share link');
    } finally {
      setShareBusy(false);
    }
  }

  async function handleRevokeShare() {
    setShareBusy(true);
    setError(null);
    try {
      await api.revokeShare();
      setShareToken(null);
      setShareEnabled(false);
      setConfirmRevoke(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke share link');
    } finally {
      setShareBusy(false);
    }
  }

  async function copyShareLink() {
    if (!shareToken) return;
    const url = `${window.location.origin}/share/${shareToken}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy link');
    }
  }

  if (loading) {
    return <div className="grid min-h-[60vh] place-items-center text-slate-400">Loading settings…</div>;
  }

  if (!settings) {
    return (
      <div className="grid min-h-[60vh] place-items-center text-slate-400">
        Settings not available. Ensure your profile was created (try re-running the schema trigger).
      </div>
    );
  }

  const set = (patch: Partial<SettingsType>) => setSettings((prev) => (prev ? { ...prev, ...patch } : prev));

  return (
    <div>
      <header className="mb-7">
        <p className="mb-1 text-xs font-semibold uppercase tracking-[.2em] text-cyan-600 dark:text-cyan-300">Settings</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Your preferences</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Profile, alert thresholds, quiet hours, and notification channels.
        </p>
      </header>

      {error && (
        <div className="mb-5 rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Profile */}
        <section className="rounded-2xl border border-white/10 bg-slate-950/60 p-6 backdrop-blur-xl">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <User className="h-4 w-4 text-cyan-300" />
            Profile
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm text-slate-400">Display name</label>
              <input
                type="text"
                value={profile?.display_name || ''}
                onChange={(e) => setProfile((p) => (p ? { ...p, display_name: e.target.value } : p))}
                className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-300/50"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm text-slate-400">Timezone</label>
              <select
                value={profile?.timezone || 'UTC'}
                onChange={(e) => {
                  const value = e.target.value;
                  setProfile((p) => (p ? { ...p, timezone: value } : p));
                  setPreferredTimeZone(value);
                }}
                className="w-full rounded-full border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-300/50"
              >
                {getTimeZoneOptions().map((tz) => (
                  <option key={tz} value={tz} className="text-slate-900">
                    {tz}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm text-slate-400">Accent color</label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-10 w-14 cursor-pointer rounded-full border border-white/10 bg-transparent p-1"
                />
                <span className="text-sm text-slate-400">Used for buttons, highlights, and mobile accents.</span>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm text-slate-400">Account email</label>
              <input
                type="email"
                value={user?.email || ''}
                disabled
                className="w-full cursor-not-allowed rounded-lg border border-white/10 bg-white/[.02] px-4 py-2.5 text-sm text-slate-500 outline-none"
              />
            </div>
          </div>
        </section>

        {/* Public share */}
        <section className="rounded-2xl border border-white/10 bg-slate-950/60 p-6 backdrop-blur-xl">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <Link2 className="h-4 w-4 text-cyan-300" />
            Public share link
          </h2>
          <p className="mb-4 text-sm text-slate-400">
            Generate a read-only link to share your trading journey. Anyone with the link can view your stats and trades — no login or password needed. You can revoke it anytime.
          </p>

          {!shareEnabled || !shareToken ? (
            <button
              onClick={() => setConfirmCreate(true)}
              disabled={shareBusy}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-400 disabled:opacity-50"
            >
              <Link2 className="h-4 w-4" />
              {shareBusy ? 'Generating…' : 'Generate share link'}
            </button>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  readOnly
                  value={`${window.location.origin}/share/${shareToken}`}
                  className="w-full flex-1 rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 font-mono text-xs text-slate-200 outline-none"
                />
                <button
                  onClick={copyShareLink}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 px-4 py-2.5 text-sm text-slate-300 hover:bg-white/10"
                >
                  {copied ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="flex items-center gap-2 text-xs text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Share link is active
              </div>
              <button
                onClick={() => setConfirmRevoke(true)}
                disabled={shareBusy}
                className="inline-flex items-center gap-2 rounded-lg border border-rose-400/30 bg-rose-400/10 px-4 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-400/20 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                {shareBusy ? 'Revoking…' : 'Revoke share link'}
              </button>
            </div>
          )}
        </section>

        {/* Alert thresholds */}
        <section className="rounded-2xl border border-white/10 bg-slate-950/60 p-6 backdrop-blur-xl">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <ShieldAlert className="h-4 w-4 text-amber-300" />
            Alert thresholds
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <NumberField label="Daily loss limit ($)" value={settings.daily_loss_limit} onChange={(v) => set({ daily_loss_limit: v })} />
            <NumberField label="Daily profit alert ($)" value={settings.daily_profit_alert} onChange={(v) => set({ daily_profit_alert: v })} />
            <NumberField label="Equity drop alert (%)" value={settings.equity_drop_pct} onChange={(v) => set({ equity_drop_pct: v })} />
            <NumberField label="Big trade threshold ($)" value={settings.big_trade_threshold} onChange={(v) => set({ big_trade_threshold: v })} />
            <NumberField label="Daily loss limit (%)" value={settings.daily_loss_pct} onChange={(v) => set({ daily_loss_pct: v })} />
            <NumberField label="Margin warning (%)" value={settings.margin_warning_pct} onChange={(v) => set({ margin_warning_pct: v })} />
          </div>
        </section>

        {/* Quiet hours */}
        <section className="rounded-2xl border border-white/10 bg-slate-950/60 p-6 backdrop-blur-xl">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <SettingsIcon className="h-4 w-4 text-cyan-300" />
            Quiet hours
          </h2>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={settings.quiet_hours_enabled}
                onChange={(e) => set({ quiet_hours_enabled: e.target.checked })}
                className="h-4 w-4 accent-cyan-400"
              />
              Enable quiet hours
            </label>
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={settings.quiet_hours_start}
                onChange={(e) => set({ quiet_hours_start: e.target.value })}
                disabled={!settings.quiet_hours_enabled}
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-300/50 disabled:opacity-40"
              />
              <span className="text-slate-500">to</span>
              <input
                type="time"
                value={settings.quiet_hours_end}
                onChange={(e) => set({ quiet_hours_end: e.target.value })}
                disabled={!settings.quiet_hours_enabled}
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-300/50 disabled:opacity-40"
              />
            </div>
          </div>
        </section>

        {/* Notification channels */}
        <section className="rounded-2xl border border-white/10 bg-slate-950/60 p-6 backdrop-blur-xl">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <ShieldAlert className="h-4 w-4 text-cyan-300" />
            Notification channels
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <ToggleRow label="In-app / push" description="Show alerts in the dashboard" checked={settings.notify_push} onChange={(v) => set({ notify_push: v })} />
            <ToggleRow label="Email" description="Send alert emails" checked={settings.notify_email} onChange={(v) => set({ notify_email: v })} />
            <ToggleRow label="Telegram" description="Send alerts to Telegram" checked={settings.notify_telegram} onChange={(v) => set({ notify_telegram: v })} />
            <div className="rounded-xl border border-white/10 bg-white/[.03] p-4">
              <label className="mb-1 block text-sm text-slate-400">Email address</label>
              <input
                type="email"
                value={settings.email || ''}
                onChange={(e) => set({ email: e.target.value })}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-300/50"
              />
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[.03] p-4">
              <label className="mb-1 block text-sm text-slate-400">Telegram chat ID</label>
              <input
                type="text"
                value={settings.telegram_chat_id || ''}
                onChange={(e) => set({ telegram_chat_id: e.target.value })}
                placeholder="123456789"
                className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-300/50"
              />
            </div>
          </div>
        </section>

        {/* Event types */}
        <section className="rounded-2xl border border-white/10 bg-slate-950/60 p-6 backdrop-blur-xl">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <ShieldAlert className="h-4 w-4 text-cyan-300" />
            Alert events
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <ToggleRow label="New trade opened" checked={settings.notify_new_trade} onChange={(v) => set({ notify_new_trade: v })} />
            <ToggleRow label="Trade closed" checked={settings.notify_closed_trade} onChange={(v) => set({ notify_closed_trade: v })} />
            <ToggleRow label="TP / SL hit" checked={settings.notify_tp_sl} onChange={(v) => set({ notify_tp_sl: v })} />
            <ToggleRow label="Large loss" checked={settings.notify_large_loss} onChange={(v) => set({ notify_large_loss: v })} />
            <ToggleRow label="Daily loss limit" checked={settings.notify_daily_loss} onChange={(v) => set({ notify_daily_loss: v })} />
            <ToggleRow label="Drawdown" checked={settings.notify_drawdown} onChange={(v) => set({ notify_drawdown: v })} />
            <ToggleRow label="MT5 disconnect" checked={settings.notify_disconnect} onChange={(v) => set({ notify_disconnect: v })} />
            <ToggleRow label="Margin warning" checked={settings.notify_margin} onChange={(v) => set({ notify_margin: v })} />
          </div>
        </section>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-100 disabled:opacity-50"
          >
            {saving ? 'Saving…' : <Save className="h-4 w-4" />}
            Save settings
          </button>
          {saved && (
            <span className="inline-flex items-center gap-1.5 text-sm text-emerald-300">
              <Check className="h-4 w-4" />
              Saved
            </span>
          )}
        </div>
      </form>

      <ConfirmDialog
        open={confirmCreate}
        title="Create public share link?"
        message="This will make your trading stats and all trades publicly viewable by anyone with the link. You can revoke it anytime. Continue?"
        confirmLabel="Create link"
        onConfirm={handleCreateShare}
        onCancel={() => setConfirmCreate(false)}
      />
      <ConfirmDialog
        open={confirmRevoke}
        title="Revoke share link?"
        message="This will immediately disable the link. Anyone with it will lose access to your trading data. Continue?"
        confirmLabel="Revoke"
        danger
        onConfirm={handleRevokeShare}
        onCancel={() => setConfirmRevoke(false)}
      />
      <ConfirmDialog
        open={confirmSave}
        title="Save settings?"
        message="Your profile, alert thresholds, quiet hours, and notification preferences will be updated. Continue?"
        confirmLabel="Save settings"
        onConfirm={runSave}
        onCancel={() => setConfirmSave(false)}
      />
    </div>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label className="mb-1 block text-sm text-slate-400">{label}</label>
      <input
        type="number"
        step="any"
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-300/50"
      />
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[.03] p-4">
      <div>
        <div className="text-sm text-slate-200">{label}</div>
        {description && <div className="mt-0.5 text-xs text-slate-500">{description}</div>}
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-cyan-400"
      />
    </label>
  );
}