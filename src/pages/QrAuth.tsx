import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, QrCode, RefreshCcw, ScanLine, ShieldAlert, XCircle } from 'lucide-react';
import { apiUrl } from '../lib/config';
import { useAuth } from '../lib/AuthContext';
import api from '../lib/api';
import Logo from '../components/Logo';
import { extractChallengeId } from '../lib/qr';

/** Auth-page scanner: claims a profile QR and waits for host approval. */
export function QrScanPanel({ onAuthenticated }: { onAuthenticated: (tokens: any) => void }) {
  const [searchParams] = useSearchParams();
  const [challengeId, setChallengeId] = useState(searchParams.get('qr') || '');
  const [status, setStatus] = useState<'idle' | 'scanning' | 'pending' | 'approved' | 'denied' | 'failed' | 'expired'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [scanCount, setScanCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const claim = useCallback(async (id: string) => {
    if (!id) return;
    setBusy(true);
    setStatus('scanning');
    setError(null);
    try {
      const res = await fetch(apiUrl(`/api/auth/qr/${id}/claim`), { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Scan failed');
      setScanCount(data.scanCount || 1);
      setStatus('pending');
      setChallengeId(id);
    } catch (err) {
      setStatus('failed');
      setError(err instanceof Error ? err.message : 'Scan failed');
      try {
        await fetch(apiUrl(`/api/auth/qr/${id}/fail`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ error: err instanceof Error ? err.message : 'Scan failed' }),
        });
      } catch { /* ignore */ }
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const q = searchParams.get('qr');
    if (q) claim(q);
  }, [searchParams, claim]);

  useEffect(() => {
    if (!challengeId || (status !== 'pending' && status !== 'scanning')) return;
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch(apiUrl(`/api/auth/qr/${challengeId}`));
        const data = await res.json();
        if (!alive) return;
        if (data.scanCount != null) setScanCount(data.scanCount);
        if (data.status === 'approved' && data.access_token) {
          stopCamera();
          setStatus('approved');
          onAuthenticated(data);
          return;
        }
        if (data.status === 'denied') {
          stopCamera();
          setStatus('denied');
        }
        if (data.status === 'expired') {
          stopCamera();
          setStatus('expired');
        }
        if (data.status === 'failed') {
          stopCamera();
          setStatus('failed');
          setError(data.error || 'Scan failed');
        }
        if (data.status === 'pending_approval') setStatus('pending');
      } catch { /* keep polling */ }
    };
    tick();
    const id = setInterval(tick, 600);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [challengeId, status, onAuthenticated]);

  useEffect(() => () => stopCamera(), []);

  async function startCameraScan() {
    if (busy) return;
    setError(null);
    setStatus('scanning');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const Detector = (window as any).BarcodeDetector;
      if (!Detector) {
        setError('Camera ready — paste the QR link below if auto-detect is unavailable.');
        return;
      }
      const detector = new Detector({ formats: ['qr_code'] });
      const loop = async () => {
        if (!videoRef.current || !streamRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const raw = codes?.[0]?.rawValue as string | undefined;
          const id = raw ? extractChallengeId(raw) : null;
          if (id) {
            stopCamera();
            await claim(id);
            return;
          }
        } catch { /* continue */ }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    } catch (err) {
      setStatus('failed');
      setError(err instanceof Error ? err.message : 'Camera permission denied');
    }
  }

  const laserClass =
    status === 'failed' || status === 'denied'
      ? 'bg-rose-500 shadow-[0_0_14px_rgba(244,63,94,.95)]'
      : status === 'approved'
        ? 'bg-emerald-500 shadow-[0_0_14px_rgba(16,185,129,.95)]'
        : 'bg-sky-500 shadow-[0_0_12px_rgba(14,165,233,.9)]';

  return (
    <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-5">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <ScanLine className="h-4 w-4 text-[color:var(--primary)]" />
        Scan account QR
      </div>
      <p className="mb-4 text-xs leading-5 text-[color:var(--muted-foreground)]">
        Open Settings → Devices on your signed-in phone, show the QR, then scan it here. The other device must approve.
      </p>

      <div className="relative mx-auto grid h-72 w-72 place-items-center overflow-hidden rounded-2xl border border-[color:var(--border)] bg-black/90 shadow-[0_18px_45px_rgba(0,0,0,0.25)]">
        <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full object-cover opacity-80" />
        {(status === 'scanning' || status === 'pending' || status === 'idle') && (
          <div className={`pointer-events-none absolute inset-x-4 top-4 h-0.5 animate-[qrScan_1.8s_linear_infinite] ${laserClass}`} />
        )}
        {status === 'approved' && (
          <div className="absolute inset-0 grid place-items-center bg-emerald-500/20">
            <CheckCircle2 className="h-12 w-12 text-emerald-400" />
          </div>
        )}
        {(status === 'failed' || status === 'denied') && (
          <div className="absolute inset-0 grid place-items-center bg-rose-500/20">
            <XCircle className="h-12 w-12 text-rose-400" />
          </div>
        )}
        {status === 'idle' && !streamRef.current && (
          <div className="flex flex-col items-center gap-2 text-center text-white/80">
            <QrCode className="h-10 w-10 text-white/60" />
            <p className="text-[10px] uppercase tracking-[0.3em] text-white/60">Ready to scan</p>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <button
          type="button"
          onClick={startCameraScan}
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[color:var(--primary)] px-4 py-2.5 text-sm font-semibold text-[color:var(--primary-foreground)] disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}
          {busy ? 'Preparing camera…' : 'Open camera scanner'}
        </button>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const raw = String(fd.get('code') || '');
            const id = extractChallengeId(raw);
            if (id) claim(id);
            else {
              setStatus('failed');
              setError('Paste a valid login link or QR challenge code');
            }
          }}
        >
          <input
            name="code"
            placeholder="Paste QR link or code"
            className="min-w-0 flex-1 rounded-xl border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2 text-xs outline-none"
          />
          <button type="submit" className="rounded-xl border border-[color:var(--border)] px-3 py-2 text-xs font-mono">
            Claim
          </button>
        </form>
      </div>

      <div className="mt-3 text-center text-xs font-mono">
        {status === 'scanning' && <span className="text-sky-500">Scanning…</span>}
        {status === 'pending' && <span className="text-amber-500">Waiting for approval on the other device…</span>}
        {status === 'approved' && <span className="text-emerald-500">Authenticated</span>}
        {status === 'denied' && <span className="text-rose-500">Access denied</span>}
        {status === 'expired' && <span className="text-rose-500">Expired — ask for a new QR</span>}
        {status === 'failed' && <span className="text-rose-500">{error || 'Scan failed'}</span>}
        {scanCount > 0 && <span className="ml-2 text-[color:var(--muted-foreground)]">· {scanCount} scan{scanCount === 1 ? '' : 's'}</span>}
        {status === 'failed' && (
          <button type="button" onClick={() => { setError(null); setStatus('idle'); }} className="ml-2 inline-flex items-center gap-1 text-sky-500 underline-offset-2 hover:underline">
            <RefreshCcw className="h-3 w-3" /> Retry
          </button>
        )}
      </div>
    </div>
  );
}

/** PC auth-page login QR: shows a QR that a signed-in phone scans & approves. */
export function QrLoginHost({ onAuthenticated }: { onAuthenticated: (tokens: any) => void }) {
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [qrPayload, setQrPayload] = useState('');
  const [status, setStatus] = useState<string>('idle');
  const [scanCount, setScanCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function createLoginQr() {
    setBusy(true);
    setError(null);
    try {
      const data = await api.createLoginQr();
      setChallengeId(data.challengeId);
      setQrPayload(data.qrPayload);
      setStatus('waiting_scan');
      setScanCount(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create QR');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!challengeId) return;
    let alive = true;
    const tick = async () => {
      try {
        const data = await api.qrChallengeStatus(challengeId);
        if (!alive) return;
        setScanCount(data.scanCount || 0);
        if (data.status === 'approved' && data.access_token) {
          setStatus('approved');
          onAuthenticated(data);
          return;
        }
        if (data.status === 'pending_approval') setStatus('pending_approval');
        else if (data.status === 'denied') setStatus('denied');
        else if (data.status === 'expired') setStatus('expired');
        else if (data.status === 'failed') setStatus('failed');
        else setStatus(data.status || 'waiting_scan');
      } catch { /* keep polling */ }
    };
    tick();
    const id = setInterval(tick, 1500);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [challengeId, onAuthenticated]);

  const qrSrc = qrPayload
    ? `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(qrPayload)}`
    : '';

  const statusLabel = {
    idle: 'Ready',
    waiting_scan: 'Waiting for a phone to scan',
    pending_approval: 'A phone is approving…',
    approved: 'Signed in',
    denied: 'Denied',
    expired: 'Expired',
    failed: 'Failed',
  }[status] || status;

  return (
    <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-5">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <QrCode className="h-4 w-4 text-[color:var(--primary)]" />
        Sign in with QR
      </div>
      <p className="mb-4 text-xs leading-5 text-[color:var(--muted-foreground)]">
        Open Settings → Devices on your signed-in phone, tap “Scan QR from PC”, then scan this code to sign in on this device.
      </p>

      {qrSrc ? (
        <div className="flex flex-col items-center gap-3">
          <div className="relative grid h-72 w-72 place-items-center overflow-hidden rounded-2xl border border-[color:var(--border)] bg-white shadow-[0_20px_45px_rgba(15,23,42,0.16)]">
            <img src={qrSrc} alt="Login QR" className="h-64 w-64" />
            <div
              className={`pointer-events-none absolute inset-x-4 top-4 h-0.5 animate-[qrScan_2s_linear_infinite] ${
                status === 'failed' || status === 'denied' ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
            />
          </div>
          <div className="text-center text-xs font-mono">
            {status === 'waiting_scan' && <span className="text-amber-500">Waiting for a phone to scan…</span>}
            {status === 'pending_approval' && <span className="text-amber-500">A phone is approving…</span>}
            {status === 'approved' && <span className="text-emerald-500">Signed in — welcome!</span>}
            {status === 'denied' && <span className="text-rose-500">Sign-in denied</span>}
            {status === 'expired' && <span className="text-rose-500">Expired — refresh the QR</span>}
            {status === 'failed' && <span className="text-rose-500">{error || 'Sign-in failed'}</span>}
            {scanCount > 0 && <span className="ml-2 text-[color:var(--muted-foreground)]">· {scanCount} scan{scanCount === 1 ? '' : 's'}</span>}
          </div>
        </div>
      ) : (
        <div className="grid h-40 place-items-center rounded-2xl border border-dashed border-[color:var(--border)]">
          <p className="text-xs text-[color:var(--muted-foreground)]">No QR yet — generate one to begin.</p>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-2">
        <button
          type="button"
          onClick={createLoginQr}
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[color:var(--primary)] px-4 py-2.5 text-sm font-semibold text-[color:var(--primary-foreground)] disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
          {busy ? 'Preparing…' : challengeId ? 'Refresh QR' : 'Show login QR'}
        </button>
        {(status === 'denied' || status === 'expired' || status === 'failed') && (
          <button
            type="button"
            onClick={createLoginQr}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[color:var(--border)] px-3 py-2 text-xs font-mono"
          >
            <RefreshCcw className="h-3 w-3" /> Try again
          </button>
        )}
      </div>
    </div>
  );
}

/** Phone-side scanner in Settings: scans a PC's login QR and approves it. */
export function QrScanApprove() {
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'scanning' | 'pending' | 'approved' | 'denied' | 'failed' | 'expired'>('idle');
  const [host, setHost] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const claim = useCallback(async (id: string) => {
    if (!id) return;
    setBusy(true);
    setStatus('scanning');
    setError(null);
    try {
      const res = await fetch(apiUrl(`/api/auth/qr/${id}/claim`), { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Scan failed');
      setChallengeId(id);
      setStatus('pending');
    } catch (err) {
      setStatus('failed');
      setError(err instanceof Error ? err.message : 'Scan failed');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!challengeId || status !== 'pending') return;
    let alive = true;
    const tick = async () => {
      try {
        const data = await api.qrChallengeStatus(challengeId);
        if (!alive) return;
        if (data.host) setHost(data.host);
        if (data.status === 'approved') {
          stopCamera();
          setStatus('approved');
        } else if (data.status === 'denied') {
          stopCamera();
          setStatus('denied');
        } else if (data.status === 'expired') {
          stopCamera();
          setStatus('expired');
        } else if (data.status === 'failed') {
          stopCamera();
          setStatus('failed');
        }
      } catch { /* keep polling */ }
    };
    tick();
    const id = setInterval(tick, 1200);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [challengeId, status]);

  useEffect(() => () => stopCamera(), []);

  async function startCameraScan() {
    if (busy) return;
    setError(null);
    setStatus('scanning');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const Detector = (window as any).BarcodeDetector;
      if (!Detector) {
        setError('Camera ready — paste the QR link below if auto-detect is unavailable.');
        return;
      }
      const detector = new Detector({ formats: ['qr_code'] });
      const loop = async () => {
        if (!videoRef.current || !streamRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const raw = codes?.[0]?.rawValue as string | undefined;
          const id = raw ? extractChallengeId(raw) : null;
          if (id) {
            stopCamera();
            await claim(id);
            return;
          }
        } catch { /* continue */ }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    } catch (err) {
      setStatus('failed');
      setError(err instanceof Error ? err.message : 'Camera permission denied');
    }
  }

  async function decide(decision: 'approve' | 'deny') {
    if (!challengeId) return;
    setBusy(true);
    setError(null);
    try {
      await api.approveQrChallenge(challengeId, decision);
      setStatus(decision === 'approve' ? 'approved' : 'denied');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not respond');
    } finally {
      setBusy(false);
    }
  }

  const laserClass =
    status === 'failed' || status === 'denied'
      ? 'bg-rose-500 shadow-[0_0_14px_rgba(244,63,94,.95)]'
      : status === 'approved'
        ? 'bg-emerald-500 shadow-[0_0_14px_rgba(16,185,129,.95)]'
        : 'bg-sky-500 shadow-[0_0_12px_rgba(14,165,233,.9)]';

  return (
    <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-5">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <ScanLine className="h-4 w-4 text-[color:var(--primary)]" />
        Scan QR from PC
      </div>
      <p className="mb-4 text-xs leading-5 text-[color:var(--muted-foreground)]">
        On the computer you want to sign in, open the login page and show the QR. Scan it here, then approve.
      </p>

      <div className="relative mx-auto grid h-72 w-72 place-items-center overflow-hidden rounded-2xl border border-[color:var(--border)] bg-black/90 shadow-[0_18px_45px_rgba(0,0,0,0.25)]">
        <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full object-cover opacity-80" />
        {(status === 'scanning' || status === 'pending' || status === 'idle') && (
          <div className={`pointer-events-none absolute inset-x-4 top-4 h-0.5 animate-[qrScan_1.8s_linear_infinite] ${laserClass}`} />
        )}
        {status === 'approved' && (
          <div className="absolute inset-0 grid place-items-center bg-emerald-500/20">
            <CheckCircle2 className="h-12 w-12 text-emerald-400" />
          </div>
        )}
        {(status === 'failed' || status === 'denied') && (
          <div className="absolute inset-0 grid place-items-center bg-rose-500/20">
            <XCircle className="h-12 w-12 text-rose-400" />
          </div>
        )}
        {status === 'idle' && !streamRef.current && (
          <div className="flex flex-col items-center gap-2 text-center text-white/80">
            <QrCode className="h-10 w-10 text-white/60" />
            <p className="text-[10px] uppercase tracking-[0.3em] text-white/60">Ready to scan</p>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <button
          type="button"
          onClick={startCameraScan}
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[color:var(--primary)] px-4 py-2.5 text-sm font-semibold text-[color:var(--primary-foreground)] disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}
          {busy ? 'Preparing camera…' : 'Open camera scanner'}
        </button>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const raw = String(fd.get('code') || '');
            const id = extractChallengeId(raw);
            if (id) claim(id);
            else {
              setStatus('failed');
              setError('Paste a valid login link or QR challenge code');
            }
          }}
        >
          <input
            name="code"
            placeholder="Paste QR link or code"
            className="min-w-0 flex-1 rounded-xl border border-[color:var(--border)] bg-[color:var(--background)] px-3 py-2 text-xs outline-none"
          />
          <button type="submit" className="rounded-xl border border-[color:var(--border)] px-3 py-2 text-xs font-mono">
            Claim
          </button>
        </form>
      </div>

      <div className="mt-3 text-center text-xs font-mono">
        {status === 'scanning' && <span className="text-sky-500">Scanning…</span>}
        {status === 'pending' && <span className="text-amber-500">Waiting to confirm…</span>}
        {status === 'approved' && <span className="text-emerald-500">Approved — signed in on the other device</span>}
        {status === 'denied' && <span className="text-rose-500">Denied</span>}
        {status === 'expired' && <span className="text-rose-500">Expired — ask for a new QR</span>}
        {status === 'failed' && <span className="text-rose-500">{error || 'Scan failed'}</span>}
      </div>

      {status === 'pending' && (
        <div className="mt-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <div className="mb-2 flex items-center gap-2 text-amber-600">
            <ShieldAlert className="h-4 w-4" />
            Allow this device to sign in?
          </div>
          <p className="text-xs text-[color:var(--muted-foreground)]">
            {host?.device_name || 'Unknown device'} {host?.location ? `· ${host.location}` : ''}
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={busy} onClick={() => decide('approve')} className="rounded-full bg-emerald-500 px-4 py-2 text-xs font-semibold text-white">
              Allow
            </button>
            <button type="button" disabled={busy} onClick={() => decide('deny')} className="rounded-full border border-rose-500/40 px-4 py-2 text-xs font-semibold text-rose-500">
              Deny
            </button>
          </div>
        </div>
      )}
      {status === 'approved' && (
        <p className="mt-3 text-xs font-mono text-emerald-500">Success — the PC is now signed in.</p>
      )}
    </div>
  );
}

/** Profile host QR + approval prompt for inbound scans. */
export function ProfileQrHost() {
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [qrPayload, setQrPayload] = useState('');
  const [status, setStatus] = useState<string>('idle');
  const [claimant, setClaimant] = useState<any>(null);
  const [scanCount, setScanCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrReady, setQrReady] = useState(false);

  async function createHostQr() {
    setBusy(true);
    setError(null);
    try {
      const data = await api.hostQrChallenge();
      setChallengeId(data.challengeId);
      setQrPayload(data.qrPayload);
      setStatus('waiting_scan');
      setScanCount(0);
      setClaimant(null);
      setQrReady(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create QR');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!challengeId) return;
    let alive = true;
    const tick = async () => {
      try {
        const data = await api.qrChallengeStatus(challengeId);
        if (!alive) return;
        setScanCount(data.scanCount || 0);
        if (data.status === 'pending_approval') {
          setStatus('pending_approval');
          setClaimant(data.claimant || null);
        } else if (data.status === 'approved' || data.status === 'redeemed') {
          setStatus('approved');
        } else if (data.status === 'denied') {
          setStatus('denied');
        } else if (data.status === 'expired') {
          setStatus('expired');
        } else if (data.status === 'failed') {
          setStatus('failed');
        } else {
          setStatus(data.status || 'waiting_scan');
        }
      } catch { /* ignore */ }
    };
    tick();
    const id = setInterval(tick, 1500);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [challengeId]);

  async function decide(decision: 'approve' | 'deny') {
    if (!challengeId) return;
    setBusy(true);
    try {
      await api.approveQrChallenge(challengeId, decision);
      setStatus(decision === 'approve' ? 'approved' : 'denied');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not respond');
    } finally {
      setBusy(false);
    }
  }

  const qrSrc = qrPayload
    ? `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(qrPayload)}`
    : '';

  const statusLabel = {
    idle: 'Ready',
    waiting_scan: 'Waiting for a device to scan',
    pending_approval: 'A device is waiting for approval',
    approved: 'Approved',
    denied: 'Denied',
    expired: 'Expired',
    failed: 'Failed',
  }[status] || status;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Sign in another device</h3>
          <p className="text-xs text-[color:var(--muted-foreground)]">
            Show this QR on the login page scanner. You’ll confirm before that device gets access.
          </p>
        </div>
        <button
          type="button"
          onClick={createHostQr}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-full bg-[color:var(--primary)] px-4 py-2 text-xs font-mono text-[color:var(--primary-foreground)] disabled:opacity-50"
        >
          <QrCode className="h-3.5 w-3.5" />
          {challengeId ? 'Refresh QR' : 'Show login QR'}
        </button>
      </div>

      {qrSrc && (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-[color:var(--border)] bg-[color:var(--card)]/80 p-4 sm:flex-row sm:items-start">
          <div className="relative grid h-72 w-72 place-items-center overflow-hidden rounded-2xl border border-[color:var(--border)] bg-white shadow-[0_20px_45px_rgba(15,23,42,0.16)]">
            <img src={qrSrc} alt="Device login QR" className="h-64 w-64" />
            <div
              className={`pointer-events-none absolute inset-x-4 top-4 h-0.5 animate-[qrScan_2s_linear_infinite] ${
                status === 'failed' || status === 'denied' ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
            />
          </div>
          <div className="space-y-2 text-sm">
            <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--background)]/70 p-3">
              <p className="text-[10px] uppercase tracking-[0.25em] text-[color:var(--muted-foreground)]">Verification status</p>
              <p className="mt-1 text-sm font-semibold">{statusLabel}</p>
              <p className="mt-1 font-mono text-xs text-[color:var(--muted-foreground)]">Scans {scanCount} · expires soon</p>
            </div>
            {status === 'pending_approval' && claimant && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
                <div className="mb-2 flex items-center gap-2 text-amber-600">
                  <ShieldAlert className="h-4 w-4" />
                  Allow this device?
                </div>
                <p className="text-xs text-[color:var(--muted-foreground)]">
                  {claimant.device_name} · {claimant.location} · {claimant.ip || '—'}
                </p>
                <div className="mt-3 flex gap-2">
                  <button type="button" disabled={busy} onClick={() => decide('approve')} className="rounded-full bg-emerald-500 px-4 py-2 text-xs font-semibold text-white">
                    Allow
                  </button>
                  <button type="button" disabled={busy} onClick={() => decide('deny')} className="rounded-full border border-rose-500/40 px-4 py-2 text-xs font-semibold text-rose-500">
                    Deny
                  </button>
                </div>
              </div>
            )}
            {status === 'approved' && <p className="text-emerald-500">Device approved and signed in.</p>}
            {status === 'denied' && <p className="text-rose-500">Device denied.</p>}
          </div>
        </div>
      )}
      {error && <p className="text-xs text-[color:var(--loss)]">{error}</p>}
      {qrReady && !error && status === 'waiting_scan' && (
        <p className="text-xs text-[color:var(--muted-foreground)]">The scanner will update as soon as the device connects. Keep this screen visible while the other device opens the link.</p>
      )}
    </div>
  );
}

export default function QrApprovePage() {
  const { challengeId } = useParams();
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) navigate(`/login?qr=${challengeId || ''}`, { replace: true });
    else if (!loading && user) navigate('/settings', { replace: true });
  }, [loading, user, navigate, challengeId]);

  return (
    <div className="grid min-h-screen place-items-center bg-[color:var(--background)] px-4">
      <div className="flex items-center gap-3 text-sm text-[color:var(--muted-foreground)]">
        <Logo size={36} />
        <Loader2 className="h-4 w-4 animate-spin" />
        Redirecting…
      </div>
    </div>
  );
}
