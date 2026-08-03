import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Loader2, QrCode, ShieldCheck } from 'lucide-react';
import { apiUrl } from '../lib/config';
import { useAuth } from '../lib/AuthContext';
import Logo from '../components/Logo';

type QrStatus = 'pending' | 'approved' | 'expired' | 'redeemed' | 'error';

export function QrLoginPanel({ onAuthenticated }: { onAuthenticated: (tokens: any) => void }) {
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [approveUrl, setApproveUrl] = useState('');
  const [status, setStatus] = useState<QrStatus>('pending');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(apiUrl('/api/auth/qr'), { method: 'POST' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not create QR challenge');
        if (cancelled) return;
        setChallengeId(data.challengeId);
        setApproveUrl(data.approveUrl || `${window.location.origin}${data.approvePath}`);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'QR unavailable');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!challengeId) return;
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch(apiUrl(`/api/auth/qr/${challengeId}`));
        const data = await res.json();
        if (!alive) return;
        if (data.status === 'approved' && data.access_token) {
          setStatus('approved');
          onAuthenticated(data);
          return;
        }
        if (data.status === 'expired' || data.status === 'redeemed') {
          setStatus(data.status);
          return;
        }
        setStatus('pending');
      } catch {
        /* keep polling */
      }
    };
    tick();
    const id = setInterval(tick, 1500);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [challengeId, onAuthenticated]);

  const qrSrc = approveUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(approveUrl)}`
    : '';

  return (
    <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-5">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[color:var(--foreground)]">
        <QrCode className="h-4 w-4 text-[color:var(--primary)]" />
        Scan to sign in
      </div>
      <p className="mb-4 text-xs leading-5 text-[color:var(--muted-foreground)]">
        Open this QR with a device that is already signed in. Approve once — this screen signs in automatically.
      </p>
      <div className="relative mx-auto grid h-56 w-56 place-items-center overflow-hidden rounded-2xl border border-[color:var(--border)] bg-white">
        {qrSrc ? (
          <img src={qrSrc} alt="Sign-in QR code" className="h-48 w-48 object-contain" />
        ) : (
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        )}
        {status === 'pending' && (
          <div className="pointer-events-none absolute inset-x-3 top-3 h-0.5 animate-[qrScan_2s_linear_infinite] bg-sky-500 shadow-[0_0_12px_rgba(14,165,233,.9)]" />
        )}
        {status === 'approved' && (
          <div className="absolute inset-0 grid place-items-center bg-emerald-500/15">
            <CheckCircle2 className="h-12 w-12 text-emerald-500" />
          </div>
        )}
      </div>
      <div className="mt-4 flex items-center justify-center gap-2 text-xs font-mono">
        {status === 'pending' && <span className="text-sky-500">Waiting for approval…</span>}
        {status === 'approved' && <span className="text-emerald-500">Authenticated</span>}
        {status === 'expired' && <span className="text-[color:var(--loss)]">Expired — refresh the page</span>}
        {error && <span className="text-[color:var(--loss)]">{error}</span>}
      </div>
    </div>
  );
}

export default function QrApprovePage() {
  const { challengeId } = useParams();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState<'idle' | 'approving' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!loading && !user) {
      navigate(`/login?next=/auth/qr/${challengeId}`, { replace: true });
    }
  }, [loading, user, navigate, challengeId]);

  async function approve() {
    if (!challengeId) return;
    setStatus('approving');
    try {
      const token = localStorage.getItem('tradelogger:access_token');
      const res = await fetch(apiUrl(`/api/auth/qr/${challengeId}/approve`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not approve');
      setStatus('done');
      setMessage('This device approved the sign-in. The other screen should unlock now.');
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Approval failed');
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-[color:var(--background)] px-4 text-[color:var(--foreground)]">
      <div className="w-full max-w-md rounded-3xl border border-[color:var(--border)] bg-[color:var(--card)] p-8 shadow-xl">
        <div className="mb-6 flex items-center gap-3">
          <Logo size={40} />
          <div>
            <div className="font-semibold">Approve sign-in</div>
            <div className="text-xs text-[color:var(--muted-foreground)]">QR authentication</div>
          </div>
        </div>
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-[color:var(--primary)]/30 bg-[color:var(--primary)]/10 p-4 text-sm">
          <ShieldCheck className="mt-0.5 h-5 w-5 text-[color:var(--primary)]" />
          <p>
            Signed in as <strong>{user?.username || 'trader'}</strong>. Approving lets another device use this account.
          </p>
        </div>
        {status === 'done' ? (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
            <p className="text-sm text-[color:var(--muted-foreground)]">{message}</p>
            <Link to="/dashboard" className="inline-flex rounded-full bg-[color:var(--primary)] px-5 py-2.5 text-sm font-semibold text-[color:var(--primary-foreground)]">
              Back to dashboard
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              onClick={approve}
              disabled={status === 'approving' || !user}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[color:var(--primary)] px-5 py-3 text-sm font-semibold text-[color:var(--primary-foreground)] disabled:opacity-50"
            >
              {status === 'approving' ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
              Approve this device
            </button>
            {status === 'error' && <p className="text-sm text-[color:var(--loss)]">{message}</p>}
            <Link to="/dashboard" className="block text-center text-sm text-[color:var(--muted-foreground)] hover:text-[color:var(--primary)]">
              Cancel
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
