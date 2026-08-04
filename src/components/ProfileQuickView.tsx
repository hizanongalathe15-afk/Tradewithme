import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera, Loader2, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useAuth } from '../lib/AuthContext';
import api from '../lib/api';

interface ProfileQuickViewProps {
  open: boolean;
  onClose: () => void;
}

export default function ProfileQuickView({ open, onClose }: ProfileQuickViewProps) {
  const { user, updateUser, refreshUser } = useAuth();
  const [zoom, setZoom] = useState(1);
  const [displayName, setDisplayName] = useState('');
  const [target, setTarget] = useState('');
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setZoom(1);
    setError(null);
    setDisplayName(user?.display_name || user?.username || '');
    (async () => {
      try {
        const settingsRes = await api.settings();
        setTarget(settingsRes.settings?.trading_target || '');
      } catch {
        /* optional */
      }
    })();
  }, [open, user?.display_name, user?.username]);

  if (!open) return null;

  const initial = (displayName || user?.username || 'T').slice(0, 1).toUpperCase();
  const avatar = user?.avatar_url;

  async function saveProfile() {
    setSaving(true);
    setError(null);
    try {
      const name = displayName.trim() || 'Trader';
      await Promise.all([
        api.updateProfile({ display_name: name }),
        api.updateSettings({ trading_target: target.trim() }),
      ]);
      updateUser({ display_name: name });
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  async function onUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.uploadAvatar(file);
      updateUser({ avatar_url: res.avatarUrl });
      await refreshUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  async function onDeleteAvatar() {
    setBusy(true);
    setError(null);
    try {
      await api.deleteAvatar();
      updateUser({ avatar_url: null });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="profile-lightbox fixed inset-0 z-[90] grid place-items-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Profile photo"
      onClick={onClose}
    >
      <div
        className="profile-lightbox-card relative w-full max-w-md overflow-hidden rounded-2xl border border-[color:var(--border)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center gap-4 pt-2">
          <div className="relative">
            <div
              className="grid h-40 w-40 place-items-center overflow-hidden rounded-full border border-[color:var(--border)] bg-[color:var(--secondary)]"
              style={{ cursor: 'zoom-in' }}
            >
              {avatar ? (
                <img
                  src={avatar}
                  alt="Profile"
                  className="h-full w-full object-cover transition-transform duration-200"
                  style={{ transform: `scale(${zoom})` }}
                />
              ) : (
                <span className="text-5xl font-bold text-[color:var(--primary)]">{initial}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="absolute bottom-1 right-1 grid h-10 w-10 place-items-center rounded-full border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--foreground)] shadow-lg hover:border-[color:var(--primary)]"
              aria-label="Change photo"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onUpload} />
          </div>

          <div className="flex items-center gap-2">
            <button type="button" className="workspace-icon-button grid" onClick={() => setZoom((z) => Math.max(1, z - 0.25))} aria-label="Zoom out">
              <ZoomOut className="h-4 w-4" />
            </button>
            <button type="button" className="workspace-icon-button grid" onClick={() => setZoom((z) => Math.min(3, z + 0.25))} aria-label="Zoom in">
              <ZoomIn className="h-4 w-4" />
            </button>
            {avatar && (
              <button
                type="button"
                onClick={onDeleteAvatar}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--loss)]/30 px-3 py-1.5 text-xs font-medium text-[color:var(--loss)]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </button>
            )}
          </div>

          <div className="w-full space-y-3">
            <label className="block text-xs font-medium uppercase tracking-[0.08em] text-[color:var(--muted-foreground)]">
              Trader name
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2.5 text-sm text-[color:var(--foreground)] outline-none focus:border-[color:var(--primary)]"
                maxLength={100}
                placeholder="Your nickname"
              />
            </label>
            <label className="block text-xs font-medium uppercase tracking-[0.08em] text-[color:var(--muted-foreground)]">
              Trading target
              <input
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2.5 text-sm text-[color:var(--foreground)] outline-none focus:border-[color:var(--primary)]"
                maxLength={120}
                placeholder="e.g. $5,000 this month"
              />
            </label>
            {target.trim() && (
              <p className="rounded-xl border border-[color:var(--primary)]/25 bg-[color:var(--primary)]/10 px-3 py-2 text-sm font-medium text-[color:var(--primary)]">
                Target: {target.trim()}
              </p>
            )}
            {error && <p className="text-xs text-[color:var(--loss)]">{error}</p>}
            <button
              type="button"
              onClick={saveProfile}
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--primary)] px-4 py-2.5 text-sm font-semibold text-[color:var(--primary-foreground)] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {savedFlash ? 'Saved' : 'Save changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
