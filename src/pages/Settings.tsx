import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Activity, Check, Copy, Link2, Save, Settings as SettingsIcon, Share2, ShieldAlert, Trash2, User, Camera, Lock, Monitor, RefreshCw, Plus, Accessibility, UserPlus, Pencil, Star, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import api from '../lib/api';
import type { Profile, Settings as SettingsType } from '../lib/types';
import { useAuth } from '../lib/AuthContext';
import { useTheme } from '../lib/ThemeContext';
import { useCurrency } from '../lib/CurrencyContext';
import { getTimeZoneOptions, setPreferredTimeZone } from '../lib/timezone';
import { passwordValidationError } from '../lib/password';
import ConfirmDialog from '../components/ConfirmDialog';
import CurrencyPicker from '../components/CurrencyPicker';
import PasswordStrength from '../components/PasswordStrength';
import QrModal from '../components/QrModal';
import { useNavigate } from 'react-router-dom';

const PRESET_COLORS = [
  '#22d3ee', '#4c8ef7', '#2f6b4f', '#10b981', '#f59e0b', '#ef4444',
  '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#06b6d4', '#84cc16',
];


export default function Settings() {
  const navigate = useNavigate();
  const { user, updateUser, signOut } = useAuth();
  const { accentColor, setAccentColor, blendColors, setBlendColors, highContrast, setHighContrast, reduceMotion, setReduceMotion } = useTheme();
  const { currency, setCurrency } = useCurrency();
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
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteCopied, setInviteCopied] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [viewAvatar, setViewAvatar] = useState(false);

  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [sessions, setSessions] = useState<any[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<{ id: string; name: string } | 'all' | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [me, settingsRes, shareRes] = await Promise.all([api.me(), api.settings(), api.getShare()]);
        if (!mounted) return;
        setProfile(me.profile);
        setSettings(settingsRes.settings);
        if (settingsRes.settings?.display_currency) setCurrency(settingsRes.settings.display_currency);
        if (settingsRes.settings?.high_contrast != null) setHighContrast(Boolean(settingsRes.settings.high_contrast));
        if (settingsRes.settings?.reduce_motion != null) setReduceMotion(Boolean(settingsRes.settings.reduce_motion));
        if (me.profile?.accent_color) setAccentColor(me.profile.accent_color);
        const avatarUrl = me.profile?.avatar_url || (me.user as { avatar_url?: string | null } | undefined)?.avatar_url || null;
        if (avatarUrl) {
          updateUser({ avatar_url: avatarUrl });
        }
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

  async function runSave() {
    if (!settings) return;
    setSaving(true);
    setError(null);
    try {
      await Promise.all([
        api.updateProfile({ display_name: profile?.display_name, timezone: profile?.timezone, accent_color: accentColor }),
        api.updateSettings({
          ...settings,
          display_currency: currency,
          high_contrast: highContrast,
          reduce_motion: reduceMotion,
          notify_vibration: settings.notify_vibration !== false,
        }),
      ]);
      setPreferredTimeZone(profile?.timezone || 'UTC');
      setCurrency(currency);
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

  async function shareLink() {
    if (!shareToken) return;
    const url = `${window.location.origin}/share/${shareToken}`;
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share({ title: 'TradeLogger public share', url });
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        return;
      } catch {
        // user cancelled — fall back to copy
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy link');
    }
  }

  async function shareInvite() {
    const url = `${window.location.origin}/signup?ref=${encodeURIComponent(user?.username || 'trader')}`;
    const text = inviteEmail ? `Hi! Join me on TradeLogger: ${url}` : 'Join me on TradeLogger';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Join TradeLogger', text, url });
      } else {
        await navigator.clipboard.writeText(inviteEmail ? `${text}` : url);
      }
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 2000);
    } catch {
      // Closing the native share sheet is not an error.
    }
  }

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarBusy(true);
    setAvatarError(null);
    try {
      const res = await api.uploadAvatar(file);
      setProfile((p) => (p ? { ...p, avatar_url: res.avatarUrl } : p));
      updateUser({ avatar_url: res.avatarUrl });
      setAvatarError(null);
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Failed to upload avatar');
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleAvatarDelete() {
    setAvatarBusy(true);
    setAvatarError(null);
    try {
      await api.deleteAvatar();
      setProfile((p) => (p ? { ...p, avatar_url: null } : p));
      updateUser({ avatar_url: null });
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Failed to delete avatar');
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handlePasswordChange(e: FormEvent) {
    e.preventDefault();
    setPasswordBusy(true);
    setPasswordError(null);
    setPasswordSuccess(false);
    try {
      const pwdErr = passwordValidationError(newPassword, confirmPassword);
      if (pwdErr) throw new Error(pwdErr);
      if (!currentPassword) throw new Error('Enter your current password.');
      if (currentPassword === newPassword) {
        throw new Error('New password must be different from your current password.');
      }
      await api.changePassword(currentPassword, newPassword, confirmPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess(true);
      setTimeout(() => setPasswordSuccess(false), 3000);
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Failed to change password');
    } finally {
      setPasswordBusy(false);
    }
  }

  async function loadSessions() {
    setSessionsLoading(true);
    setSessionError(null);
    try {
      const res = await api.sessions();
      setSessions(res.sessions);
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Failed to load sessions');
    } finally {
      setSessionsLoading(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    try {
      await api.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Failed to revoke session');
    }
  }

  async function handleRevokeAllSessions() {
    try {
      await api.revokeAllSessions();
      await loadSessions();
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Failed to revoke sessions');
    }
  }

  if (loading) {
    return <div className="grid min-h-[60vh] place-items-center font-mono text-[color:var(--muted-foreground)]">Loading settings…</div>;
  }

  if (!settings) {
    return (
      <div className="grid min-h-[60vh] place-items-center font-mono text-[color:var(--muted-foreground)]">
        Settings not available. Ensure your profile was created (try re-running the schema trigger).
      </div>
    );
  }

  const set = (patch: Partial<SettingsType>) => setSettings((prev) => (prev ? { ...prev, ...patch } : prev));

  return (
    <div>
      <header className="mb-7">
        <p className="mb-1 text-xs font-mono uppercase tracking-[.2em] text-[color:var(--primary)]">Settings</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl text-[color:var(--foreground)]">Your preferences</h1>
        <p className="mt-2 text-sm text-[color:var(--muted-foreground)]">
          Profile, alert thresholds, quiet hours, and notification channels.
        </p>
      </header>

      {error && (
        <div className="mb-5 border border-[color:var(--loss)]/30 bg-[color:var(--loss)]/10 px-4 py-3 text-sm text-[color:var(--loss)]">
          {error}
        </div>
      )}

      <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
        {/* Profile */}
        <section className="border border-[color:var(--border)] bg-[color:var(--card)] p-6">
          <h2 className="mb-4 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
            <User className="h-4 w-4 text-[color:var(--primary)]" />
            Profile
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm text-[color:var(--muted-foreground)]">Display name</label>
              <input
                type="text"
                value={profile?.display_name || ''}
                onChange={(e) => setProfile((p) => (p ? { ...p, display_name: e.target.value } : p))}
                className="w-full border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-2.5 text-sm text-[color:var(--foreground)] outline-none focus:border-[color:var(--primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm text-[color:var(--muted-foreground)]">Timezone</label>
              <select
                value={profile?.timezone || 'UTC'}
                onChange={(e) => {
                  const value = e.target.value;
                  setProfile((p) => (p ? { ...p, timezone: value } : p));
                  setPreferredTimeZone(value);
                }}
                className="w-full border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-2.5 text-sm text-[color:var(--foreground)] outline-none focus:border-[color:var(--primary)]"
              >
                {getTimeZoneOptions().map((tz) => (
                  <option key={tz} value={tz} className="text-[color:var(--foreground)]">
                    {tz}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm text-[color:var(--muted-foreground)]">Accent color</label>
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAccentColor(c)}
                      className={`h-8 w-8 rounded-full border-2 ${accentColor === c ? 'border-[color:var(--foreground)]' : 'border-transparent'}`}
                      style={{ background: c }}
                      aria-label={`Use ${c}`}
                    />
                  ))}
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="h-8 w-10 cursor-pointer border border-[color:var(--border)] bg-transparent p-0.5"
                  />
                </div>
                <div>
                  <p className="mb-2 text-xs text-[color:var(--muted-foreground)]">Blend extra colors (mixed into your accent)</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {blendColors.map((c, idx) => (
                      <button
                        key={`${c}-${idx}`}
                        type="button"
                        onClick={() => setBlendColors(blendColors.filter((_, i) => i !== idx))}
                        className="h-7 w-7 rounded-full border border-[color:var(--border)]"
                        style={{ background: c }}
                        title="Remove blend color"
                      />
                    ))}
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-dashed border-[color:var(--border)] px-3 py-1 text-xs">
                      <Plus className="h-3 w-3" />
                      Add
                      <input
                        type="color"
                        className="sr-only"
                        onChange={(e) => setBlendColors([...blendColors, e.target.value])}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm text-[color:var(--muted-foreground)]">Account email</label>
              <input
                type="email"
                value={user?.email || ''}
                disabled
                className="w-full cursor-not-allowed border border-[color:var(--border)] bg-[color:var(--secondary)] px-4 py-2.5 text-sm text-[color:var(--muted-foreground)] outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm text-[color:var(--muted-foreground)]">Display currency</label>
              <CurrencyPicker />
              <p className="mt-1 text-xs text-[color:var(--muted-foreground)]">Saved with your settings and used across the whole workspace.</p>
            </div>
          </div>
        </section>

        {/* Avatar */}
        <section className="border border-[color:var(--border)] bg-[color:var(--card)] p-6">
          <h2 className="mb-4 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
            <Camera className="h-4 w-4 text-[color:var(--primary)]" />
            Profile picture
          </h2>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="relative">
              <div
                className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-[color:var(--border)] bg-[color:var(--secondary)] shadow-lg shadow-black/10 sm:h-28 sm:w-28"
                onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('border-[color:var(--primary)]'); }}
                onDragLeave={(e) => { e.currentTarget.classList.remove('border-[color:var(--primary)]'); }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.remove('border-[color:var(--primary)]');
                  const file = e.dataTransfer.files?.[0];
                  if (file) {
                    const dt = new DataTransfer();
                    dt.items.add(file);
                    handleAvatarUpload({ target: { files: dt.files } } as ChangeEvent<HTMLInputElement>);
                  }
                }}
              >
                {profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt="Avatar"
                    className="h-full w-full cursor-zoom-in object-cover"
                    onClick={() => setViewAvatar(true)}
                  />
                ) : (
                  <span className="text-3xl font-semibold text-[color:var(--muted-foreground)] sm:text-4xl">
                    {(profile?.display_name || user?.username || 'U')[0].toUpperCase()}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={avatarBusy}
                className="absolute bottom-1 right-1 flex h-9 w-9 items-center justify-center rounded-full border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--foreground)] shadow-lg transition hover:scale-105 disabled:opacity-50"
                aria-label="Change profile photo"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-col gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 border border-[color:var(--border)] px-4 py-2 text-sm font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]">
                <Camera className="h-4 w-4" />
                {avatarBusy ? 'Uploading…' : 'Choose new photo'}
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleAvatarUpload}
                  disabled={avatarBusy}
                />
              </label>
              {profile?.avatar_url && (
                <button type="button" onClick={handleAvatarDelete} disabled={avatarBusy} className="inline-flex items-center gap-2 border border-[color:var(--loss)]/30 bg-[color:var(--loss)]/10 px-4 py-2 text-sm font-mono text-[color:var(--loss)] hover:bg-[color:var(--loss)]/20 disabled:opacity-50">
                  <Trash2 className="h-4 w-4" />
                  Remove
                </button>
              )}
              {avatarError && <p className="text-xs text-[color:var(--loss)]">{avatarError}</p>}
              <p className="text-xs text-[color:var(--muted-foreground)]">PNG, JPG, WEBP or GIF up to 2MB. Drag & drop supported on desktop.</p>
            </div>
          </div>
        </section>

        {/* Password */}
        <section className="border border-[color:var(--border)] bg-[color:var(--card)] p-6">
          <h2 className="mb-4 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
            <Lock className="h-4 w-4 text-[color:var(--primary)]" />
            Change password
          </h2>
          <form onSubmit={handlePasswordChange} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm text-[color:var(--muted-foreground)]">Current password</label>
              <div className="relative">
                <input
                  type={showCurrentPassword ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="w-full border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-2.5 pr-11 text-sm text-[color:var(--foreground)] outline-none focus:border-[color:var(--primary)]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)]"
                  aria-label={showCurrentPassword ? 'Hide password' : 'Show password'}
                >
                  {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm text-[color:var(--muted-foreground)]">New password</label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={10}
                  autoComplete="new-password"
                  className="w-full border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-2.5 pr-11 text-sm text-[color:var(--foreground)] outline-none focus:border-[color:var(--primary)]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)]"
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                >
                  {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <PasswordStrength password={newPassword} />
            </div>
            <div>
              <label className="mb-1 block text-sm text-[color:var(--muted-foreground)]">Confirm new password</label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={10}
                  autoComplete="new-password"
                  className="w-full border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-2.5 pr-11 text-sm text-[color:var(--foreground)] outline-none focus:border-[color:var(--primary)]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)]"
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {confirmPassword && newPassword !== confirmPassword && (
                <p className="mt-1.5 text-xs text-[color:var(--loss)]">Passwords do not match.</p>
              )}
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
              <button type="submit" disabled={passwordBusy} className="inline-flex items-center gap-2 bg-[color:var(--primary)] px-4 py-2.5 text-sm font-mono text-[color:var(--primary-foreground)] hover:opacity-90 disabled:opacity-50">
                <Lock className="h-4 w-4" />
                {passwordBusy ? 'Updating…' : 'Update password'}
              </button>
              {passwordSuccess && <span className="text-sm font-mono text-[color:var(--profit)]">Password updated</span>}
              {passwordError && <span className="text-sm font-mono text-[color:var(--loss)]">{passwordError}</span>}
            </div>
          </form>
        </section>

        {/* Active sessions + QR device login */}
        <section className="border border-[color:var(--border)] bg-[color:var(--card)] p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
              <Monitor className="h-4 w-4 text-[color:var(--primary)]" />
              Devices & sessions{sessions.length ? ` (${sessions.length})` : ''}
            </h2>
            <button type="button" onClick={loadSessions} disabled={sessionsLoading} className="inline-flex items-center gap-1 border border-[color:var(--border)] px-3 py-1.5 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] disabled:opacity-40">
              <RefreshCw className={`h-3.5 w-3.5 ${sessionsLoading ? 'animate-spin' : ''}`} />
              {sessionsLoading ? 'Loading…' : sessions.length ? 'Refresh' : 'Load devices'}
            </button>
          </div>
          {sessionError && <p className="mb-3 text-sm text-[color:var(--loss)]">{sessionError}</p>}
          <div className="space-y-2">
            {sessions.map((s) => (
              <div key={s.id} className="flex flex-col gap-3 border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  {s.avatar_url || user?.avatar_url ? (
                    <img src={s.avatar_url || user?.avatar_url || ''} alt="" className="h-10 w-10 rounded-full object-cover" />
                  ) : (
                    <div className="grid h-10 w-10 place-items-center rounded-full bg-[color:var(--primary)] text-sm font-bold text-[color:var(--primary-foreground)]">
                      {(s.display_name || user?.display_name || 'T').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-sm text-[color:var(--foreground)]">
                      <span className="font-medium">{s.device_name || s.userAgent || 'Unknown device'}</span>
                      {s.current && <span className="rounded-full bg-[color:var(--primary)]/15 px-2 py-0.5 text-[10px] font-mono text-[color:var(--primary)]">this device</span>}
                      {s.is_original && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-mono text-amber-600"><Star className="h-3 w-3" /> original</span>}
                      {!s.confirmed && <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-mono text-rose-500">unconfirmed</span>}
                    </div>
                    <div className="mt-1 text-xs text-[color:var(--muted-foreground)]">
                      {s.display_name || s.username || user?.display_name || user?.username || 'Trader'} · {s.location || 'Unknown location'} · {s.ip || '—'}
                    </div>
                    <div className="mt-1 text-[11px] font-mono text-[color:var(--muted-foreground)]">
                      Scans {s.scan_count || 0} · Last seen {new Date(s.last_seen_at).toLocaleString()}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!s.confirmed && (
                    <button type="button" onClick={async () => { await api.confirmSession(s.id); loadSessions(); }} className="inline-flex items-center gap-1 border border-[color:var(--primary)]/30 bg-[color:var(--primary)]/10 px-3 py-1.5 text-xs font-mono text-[color:var(--primary)]">
                      <ShieldCheck className="h-3.5 w-3.5" /> Confirm
                    </button>
                  )}
                  {!s.is_original && (
                    <button type="button" onClick={async () => { await api.markOriginalSession(s.id); loadSessions(); }} className="inline-flex items-center gap-1 border border-[color:var(--border)] px-3 py-1.5 text-xs font-mono">
                      <Star className="h-3.5 w-3.5" /> Mark original
                    </button>
                  )}
                  {!s.current && (
                    <button type="button" onClick={() => setRevokeTarget({ id: s.id, name: s.device_name || s.userAgent || 'this device' })} className="inline-flex items-center gap-1 border border-[color:var(--loss)]/30 bg-[color:var(--loss)]/10 px-3 py-1.5 text-xs font-mono text-[color:var(--loss)]">
                      Log out
                    </button>
                  )}
                </div>
              </div>
            ))}
            {!sessions.length && !sessionsLoading && <p className="text-sm text-[color:var(--muted-foreground)]">Load devices when you need to manage signed-in sessions.</p>}
          </div>
          {sessions.length > 1 && (
            <button type="button" onClick={() => setRevokeTarget('all')} className="mt-3 inline-flex items-center gap-2 border border-[color:var(--loss)]/30 bg-[color:var(--loss)]/10 px-4 py-2 text-sm font-mono text-[color:var(--loss)] hover:bg-[color:var(--loss)]/20">
              Log out all other devices
            </button>
          )}
          <div className="mt-6 border-t border-[color:var(--border)] pt-5">
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="inline-flex items-center gap-2 border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-2.5 text-sm font-mono text-[color:var(--foreground)] hover:border-[color:var(--primary)] hover:text-[color:var(--primary)]"
            >
              Sign in with QR (scan or show)
            </button>
          </div>
        </section>

        <QrModal open={qrModalOpen} onClose={() => setQrModalOpen(false)} />

        {/* Data & storage */}
        <section className="border border-[color:var(--border)] bg-[color:var(--card)] p-6">
          <h2 className="mb-4 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
            <Activity className="h-4 w-4 text-[color:var(--primary)]" />
            Data & storage
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="border border-[color:var(--border)] bg-[color:var(--background)] p-4">
              <div className="text-xs text-[color:var(--muted-foreground)]">Account created</div>
              <div className="mt-1 text-sm font-mono text-[color:var(--foreground)]">{user?.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}</div>
            </div>
            <div className="border border-[color:var(--border)] bg-[color:var(--background)] p-4">
              <div className="text-xs text-[color:var(--muted-foreground)]">Connections</div>
              <div className="mt-1 text-sm font-mono text-[color:var(--foreground)]">{(profile as any)?.connections_count ?? '—'}</div>
            </div>
            <div className="border border-[color:var(--border)] bg-[color:var(--background)] p-4">
              <div className="text-xs text-[color:var(--muted-foreground)]">Data retention</div>
              <div className="mt-1 text-sm font-mono text-[color:var(--foreground)]">Unlimited</div>
            </div>
          </div>
        </section>

        {/* Invite + accessibility */}
        <section className="border border-[color:var(--border)] bg-[color:var(--card)] p-6">
          <h2 className="mb-4 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
            <UserPlus className="h-4 w-4 text-[color:var(--primary)]" />
            Invite traders
          </h2>
          <p className="mb-3 text-sm text-[color:var(--muted-foreground)]">
            Share a signup link so friends can join TradeLogger. Optional email note is copied with the invite.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="friend@email.com (optional)"
              className="w-full border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-2.5 text-sm outline-none focus:border-[color:var(--primary)]"
            />
            <button
              type="button"
              onClick={shareInvite}
              className="inline-flex items-center justify-center gap-2 border border-[color:var(--border)] px-4 py-2.5 text-sm font-mono hover:bg-[color:var(--secondary)]"
            >
              {inviteCopied ? <Check className="h-4 w-4 text-[color:var(--profit)]" /> : <Share2 className="h-4 w-4" />}
              {inviteCopied ? 'Ready to send' : 'Share invite'}
            </button>
          </div>
        </section>

        <section className="border border-[color:var(--border)] bg-[color:var(--card)] p-6">
          <h2 className="mb-4 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
            <Accessibility className="h-4 w-4 text-[color:var(--primary)]" />
            Accessibility
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <ToggleRow
              label="High contrast"
              checked={highContrast}
              onChange={(v) => {
                setHighContrast(v);
                void api.updateSettings({ high_contrast: v }).catch(() => {});
              }}
            />
            <ToggleRow
              label="Reduce motion"
              checked={reduceMotion}
              onChange={(v) => {
                setReduceMotion(v);
                void api.updateSettings({ reduce_motion: v }).catch(() => {});
              }}
            />
          </div>
        </section>

        {/* Public share */}
        <section className="border border-[color:var(--border)] bg-[color:var(--card)] p-6">
          <h2 className="mb-4 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
            <Link2 className="h-4 w-4 text-[color:var(--primary)]" />
            Public share link
          </h2>
          <p className="mb-4 text-sm text-[color:var(--muted-foreground)]">
            Generate a read-only link to share your trading journey. Anyone with the link can view your stats and trades — no login or password needed. You can revoke it anytime.
          </p>

          {!shareEnabled || !shareToken ? (
            <button
              type="button"
              onClick={() => setConfirmCreate(true)}
              disabled={shareBusy}
              className="inline-flex items-center gap-2 bg-[color:var(--primary)] px-4 py-2.5 text-sm font-mono text-[color:var(--primary-foreground)] hover:opacity-90 disabled:opacity-50"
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
                  className="w-full flex-1 border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-2.5 font-mono text-xs text-[color:var(--foreground)] outline-none"
                />
                <button
                  type="button"
                  onClick={shareLink}
                  className="inline-flex items-center justify-center gap-2 border border-[color:var(--border)] px-4 py-2.5 text-sm font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]"
                >
                  {copied ? <Check className="h-4 w-4 text-[color:var(--profit)]" /> : <Share2 className="h-4 w-4" />}
                  {copied ? 'Copied' : 'Share'}
                </button>
                <button
                  type="button"
                  onClick={copyShareLink}
                  className="inline-flex items-center justify-center gap-2 border border-[color:var(--border)] px-4 py-2.5 text-sm font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]"
                >
                  {copied ? <Check className="h-4 w-4 text-[color:var(--profit)]" /> : <Copy className="h-4 w-4" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono text-[color:var(--profit)]">
                <span className="h-2 w-2 rounded-full bg-[color:var(--profit)]" />
                Share link is active
              </div>
              <button
                type="button"
                onClick={() => setConfirmRevoke(true)}
                disabled={shareBusy}
                className="inline-flex items-center gap-2 border border-[color:var(--loss)]/30 bg-[color:var(--loss)]/10 px-4 py-2.5 text-sm font-mono text-[color:var(--loss)] hover:bg-[color:var(--loss)]/20 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                {shareBusy ? 'Revoking…' : 'Revoke share link'}
              </button>
            </div>
          )}
        </section>

        {/* Alert thresholds */}
        <section className="border border-[color:var(--border)] bg-[color:var(--card)] p-6">
          <h2 className="mb-4 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
            <ShieldAlert className="h-4 w-4 text-[color:var(--loss)]" />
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
        <section className="border border-[color:var(--border)] bg-[color:var(--card)] p-6">
          <h2 className="mb-4 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
            <SettingsIcon className="h-4 w-4 text-[color:var(--primary)]" />
            Quiet hours
          </h2>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <label className="flex items-center gap-2 text-sm text-[color:var(--foreground)]">
              <input
                type="checkbox"
                checked={settings.quiet_hours_enabled}
                onChange={(e) => set({ quiet_hours_enabled: e.target.checked })}
                className="h-4 w-4 accent-[color:var(--primary)]"
              />
              Enable quiet hours
            </label>
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={settings.quiet_hours_start}
                onChange={(e) => set({ quiet_hours_start: e.target.value })}
                disabled={!settings.quiet_hours_enabled}
                className="border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2 text-sm text-[color:var(--foreground)] outline-none focus:border-[color:var(--primary)] disabled:opacity-40"
              />
              <span className="text-[color:var(--muted-foreground)]">to</span>
              <input
                type="time"
                value={settings.quiet_hours_end}
                onChange={(e) => set({ quiet_hours_end: e.target.value })}
                disabled={!settings.quiet_hours_enabled}
                className="border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2 text-sm text-[color:var(--foreground)] outline-none focus:border-[color:var(--primary)] disabled:opacity-40"
              />
            </div>
          </div>
        </section>

        {/* Notification channels */}
        <section className="border border-[color:var(--border)] bg-[color:var(--card)] p-6">
          <h2 className="mb-4 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
            <ShieldAlert className="h-4 w-4 text-[color:var(--primary)]" />
            Notification channels
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <ToggleRow label="In-app / push" description="Show alerts in the dashboard" checked={settings.notify_push} onChange={(v) => set({ notify_push: v })} />
            <ToggleRow label="Email" description="Send alert emails" checked={settings.notify_email} onChange={(v) => set({ notify_email: v })} />
            <ToggleRow label="Telegram" description="Send alerts to Telegram" checked={settings.notify_telegram} onChange={(v) => set({ notify_telegram: v })} />
            <div className="border border-[color:var(--border)] bg-[color:var(--background)] p-4">
              <label className="mb-1 block text-sm text-[color:var(--muted-foreground)]">Email address</label>
              <input
                type="email"
                value={settings.email || ''}
                onChange={(e) => set({ email: e.target.value })}
                placeholder="you@example.com"
                className="w-full border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2 text-sm text-[color:var(--foreground)] outline-none focus:border-[color:var(--primary)]"
              />
            </div>
            <div className="border border-[color:var(--border)] bg-[color:var(--background)] p-4">
              <label className="mb-1 block text-sm text-[color:var(--muted-foreground)]">Telegram chat ID</label>
              <input
                type="text"
                value={settings.telegram_chat_id || ''}
                onChange={(e) => set({ telegram_chat_id: e.target.value })}
                placeholder="123456789"
                className="w-full border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2 text-sm text-[color:var(--foreground)] outline-none focus:border-[color:var(--primary)]"
              />
            </div>
          </div>
        </section>

        {/* Event types */}
        <section className="border border-[color:var(--border)] bg-[color:var(--card)] p-6">
          <h2 className="mb-4 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
            <ShieldAlert className="h-4 w-4 text-[color:var(--primary)]" />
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
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-mono transition-colors ${
              saving
                ? 'border-[color:var(--border)] text-[color:var(--muted-foreground)]'
                : saved
                  ? 'border-[color:var(--profit)]/30 bg-[color:var(--profit)]/10 text-[color:var(--profit)]'
                  : 'border-[color:var(--border)] text-[color:var(--muted-foreground)]'
            }`}
          >
            {saving ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Saving changes…
              </>
            ) : saved ? (
              <>
                <Check className="h-3.5 w-3.5" />
                All changes saved
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                Changes not saved
              </>
            )}
          </span>
          <button type="button" onClick={runSave} disabled={saving} className="inline-flex items-center gap-2 bg-[color:var(--primary)] px-4 py-2 text-xs font-mono text-[color:var(--primary-foreground)] disabled:opacity-50">
            <Save className="h-3.5 w-3.5" />
            Save changes
          </button>
        </div>
      </form>

      <section className="mt-6 border border-[color:var(--loss)]/30 bg-[color:var(--card)] p-6">
        <h2 className="mb-2 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--loss)]">
          <Trash2 className="h-4 w-4" />
          Delete account
        </h2>
        <p className="mb-3 text-sm text-[color:var(--muted-foreground)]">
          Permanently removes your profile, sessions, connections, deals, and settings. This cannot be undone.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm text-[color:var(--muted-foreground)]">Confirm password</label>
            <input
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-2.5 text-sm outline-none focus:border-[color:var(--loss)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm text-[color:var(--muted-foreground)]">Reason (optional)</label>
            <textarea
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Why are you leaving?"
              rows={3}
              className="w-full border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-2.5 text-sm outline-none focus:border-[color:var(--loss)]"
            />
          </div>
        </div>
        <button
          type="button"
          disabled={!deletePassword || deleteReason.trim().length < 3}
          onClick={() => setConfirmDelete(true)}
          className="mt-3 inline-flex items-center gap-2 border border-[color:var(--loss)]/40 bg-[color:var(--loss)]/10 px-4 py-2.5 text-sm font-mono text-[color:var(--loss)] disabled:opacity-40"
        >
          <Trash2 className="h-4 w-4" />
          Delete my account
        </button>
      </section>

      {viewAvatar && profile?.avatar_url && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-black/70 p-4" onClick={() => setViewAvatar(false)}>
          <img src={profile.avatar_url} alt="Profile" className="max-h-[80vh] max-w-full rounded-2xl object-contain" />
        </div>
      )}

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
        open={confirmDelete}
        title="Delete account forever?"
        message={`This permanently deletes everything for ${user?.display_name || user?.username || 'this account'}. Type-confirm is already required on the server. Continue?`}
        confirmLabel={deleteBusy ? 'Deleting…' : 'Yes, delete account'}
        danger
        onConfirm={async () => {
          setDeleteBusy(true);
          try {
            await api.deleteAccount(deletePassword, deleteReason.trim());
            await signOut();
            navigate('/signup', { replace: true });
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not delete account');
            setConfirmDelete(false);
          } finally {
            setDeleteBusy(false);
          }
        }}
        onCancel={() => setConfirmDelete(false)}
      />
      <ConfirmDialog
        open={revokeTarget !== null}
        title={revokeTarget === 'all' ? 'Log out all other devices?' : 'Log out this device?'}
        message={revokeTarget === 'all' ? 'Every other signed-in device will be logged out immediately and shown a sign-in message. Continue?' : `Log out ${revokeTarget?.name || 'this device'} immediately? The device will be returned to the sign-in page.`}
        confirmLabel="Log out device"
        danger
        onConfirm={async () => {
          const target = revokeTarget;
          setRevokeTarget(null);
          if (target === 'all') await handleRevokeAllSessions();
          else if (target) await handleRevokeSession(target.id);
        }}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label className="mb-1 block text-sm text-[color:var(--muted-foreground)]">{label}</label>
      <input
        type="number"
        step="any"
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        className="w-full border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-2.5 text-sm text-[color:var(--foreground)] outline-none focus:border-[color:var(--primary)]"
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
    <label className="flex items-center justify-between border border-[color:var(--border)] bg-[color:var(--background)] p-4">
      <div>
        <div className="text-sm text-[color:var(--foreground)]">{label}</div>
        {description && <div className="mt-0.5 text-xs text-[color:var(--muted-foreground)]">{description}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${checked ? 'bg-[color:var(--primary)]' : 'border border-[color:var(--border)] bg-[color:var(--secondary)]'}`}
      >
        <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
      </button>
    </label>
  );
}

function SwitchRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-3 text-sm">
      <span className="text-[color:var(--foreground)]">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${checked ? 'bg-[color:var(--primary)]' : 'border border-[color:var(--border)] bg-[color:var(--secondary)]'}`}
      >
        <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
      </button>
    </label>
  );
}
