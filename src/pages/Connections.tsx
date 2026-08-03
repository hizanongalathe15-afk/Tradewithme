import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Plus,
  Radio,
  RefreshCw,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import api from '../lib/api';
import type { Mt5Connection } from '../lib/types';
import ConfirmDialog from '../components/ConfirmDialog';

export default function Connections() {
  const [connections, setConnections] = useState<Mt5Connection[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [showKey, setShowKey] = useState<{ connection: Mt5Connection; apiKey: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    type: 'rotate' | 'toggle' | 'revoke' | 'delete';
    id: string;
    name: string;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const { connections } = await api.listConnections();
      setConnections(connections);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load connections');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const result = await api.createConnection(name);
      setShowKey(result);
      setName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create connection');
    } finally {
      setCreating(false);
    }
  }

  async function handleRotate(id: string) {
    setError(null);
    try {
      const result = await api.rotateKey(id);
      setShowKey(result);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rotate key');
    }
  }

  async function handleToggle(id: string, status: string) {
    try {
      const next = status === 'active' ? 'disabled' : 'active';
      await api.updateConnection(id, { status: next });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update connection');
    }
  }

  async function handleRevoke(id: string) {
    try {
      await api.updateConnection(id, { status: 'revoked' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke connection');
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteConnection(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete connection');
    }
  }

  async function copyKey(key: string) {
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* ignore */ }
  }

  function runConfirm() {
    if (!confirmAction) return;
    const { type, id } = confirmAction;
    setConfirmAction(null);
    if (type === 'rotate') handleRotate(id);
    else if (type === 'toggle') {
      const c = connections.find((x) => x.id === id);
      if (c) handleToggle(id, c.status);
    } else if (type === 'revoke') handleRevoke(id);
    else if (type === 'delete') handleDelete(id);
  }

  const confirmMeta = (() => {
    if (!confirmAction) return null;
    const { type, name } = confirmAction;
    switch (type) {
      case 'rotate':
        return {
          title: 'Rotate API key?',
          message: `The old key for "${name}" will stop working immediately. You'll need to update the TradeLogger EA with the new key. Continue?`,
          confirmLabel: 'Rotate key',
          danger: false,
        };
      case 'toggle': {
        const c = connections.find((x) => x.id === confirmAction.id);
        const enabling = c?.status !== 'active';
        return {
          title: enabling ? 'Enable connection?' : 'Disable connection?',
          message: enabling
            ? `"${name}" will be re-enabled and the EA can sync again. Continue?`
            : `"${name}" will be disabled. The EA will be rejected until you re-enable it. Continue?`,
          confirmLabel: enabling ? 'Enable' : 'Disable',
          danger: !enabling,
        };
      }
      case 'revoke':
        return {
          title: 'Revoke connection?',
          message: `"${name}" will be permanently revoked. The EA will be immediately rejected. This cannot be undone. Continue?`,
          confirmLabel: 'Revoke',
          danger: true,
        };
      case 'delete':
        return {
          title: 'Delete connection?',
          message: `"${name}" and all its synced deals will be permanently deleted. This cannot be undone. Continue?`,
          confirmLabel: 'Delete',
          danger: true,
        };
    }
  })();

  return (
    <div>
      <header className="mb-7">
        <p className="mb-1 text-xs font-mono uppercase tracking-[.2em] text-[color:var(--primary)]">MT5 Connections</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl text-[color:var(--foreground)]">Connect your terminals</h1>
        <p className="mt-2 max-w-2xl text-sm text-[color:var(--muted-foreground)]">
          Each MetaTrader 5 installation gets a unique connection ID and API key. The key is shown once — copy it
          into the EA inputs. Every request from the EA is authenticated with this key and bound to your account.
        </p>
      </header>

      {error && (
        <div className="mb-5 border border-[color:var(--loss)]/30 bg-[color:var(--loss)]/10 px-4 py-3 text-sm text-[color:var(--loss)]">
          {error}
        </div>
      )}

      {/* Create form */}
      <div className="mb-8 border border-[color:var(--border)] bg-[color:var(--card)] p-5">
        <h2 className="mb-4 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">
          <Plus className="h-4 w-4 text-[color:var(--primary)]" />
          Create a new connection
        </h2>
        <form onSubmit={handleCreate} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Main desktop terminal"
            className="flex-1 border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-2.5 text-sm text-[color:var(--foreground)] outline-none placeholder:text-[color:var(--muted-foreground)] focus:border-[color:var(--primary)]"
          />
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center justify-center gap-2 bg-[color:var(--primary)] px-4 py-2.5 text-sm font-mono text-[color:var(--primary-foreground)] hover:opacity-90 disabled:opacity-50"
          >
            {creating ? 'Creating…' : 'Generate key'}
          </button>
        </form>
      </div>

      {/* Key reveal */}
      {showKey && (
        <div className="mb-8 border border-[color:var(--primary)]/30 bg-[color:var(--primary)]/5 p-5">
          <div className="mb-2 flex items-center gap-2 text-[color:var(--primary)]">
            <ShieldAlert className="h-4 w-4" />
            <h3 className="font-mono text-xs uppercase tracking-widest">API key created — copy it now</h3>
          </div>
          <p className="mb-4 text-sm text-[color:var(--muted-foreground)]">
            This is the only time the full key is shown. Store it in the MT5 EA inputs{' '}
            <code className="border border-[color:var(--border)] bg-[color:var(--background)] px-1.5 py-0.5 text-xs">InpConnectionId</code> and{' '}
            <code className="border border-[color:var(--border)] bg-[color:var(--background)] px-1.5 py-0.5 text-xs">InpApiKey</code>.
          </p>
          <div className="mb-3 grid gap-3">
            <div className="border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-3">
              <div className="mb-1 text-xs font-mono uppercase tracking-wider text-[color:var(--muted-foreground)]">Connection ID</div>
              <div className="flex items-center justify-between gap-3">
                <code className="break-all font-mono text-sm text-[color:var(--primary)]">{showKey.connection.connection_id}</code>
                <button onClick={() => copyKey(showKey.connection.connection_id)} className="border border-[color:var(--border)] p-2 text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]">
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="border border-[color:var(--border)] bg-[color:var(--background)] px-4 py-3">
              <div className="mb-1 text-xs font-mono uppercase tracking-wider text-[color:var(--muted-foreground)]">API key</div>
              <div className="flex items-center justify-between gap-3">
                <code className="break-all font-mono text-sm text-[color:var(--primary)]">{showKey.apiKey}</code>
                <button onClick={() => copyKey(showKey.apiKey)} className="border border-[color:var(--border)] p-2 text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]">
                  {copied ? <CheckCircle2 className="h-4 w-4 text-[color:var(--profit)]" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
          <button
            onClick={() => setShowKey(null)}
            className="border border-[color:var(--primary)]/30 bg-[color:var(--primary)]/10 px-4 py-2 text-sm font-mono text-[color:var(--primary)] hover:bg-[color:var(--primary)]/20"
          >
            I have saved the key
          </button>
        </div>
      )}

      {/* List */}
      <div className="border border-[color:var(--border)] bg-[color:var(--card)] p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-mono text-xs uppercase tracking-widest text-[color:var(--muted-foreground)]">Your connections</h2>
          <span className="text-xs font-mono text-[color:var(--muted-foreground)]">{connections.length} total</span>
        </div>

        {loading ? (
          <div className="grid min-h-32 place-items-center font-mono text-sm text-[color:var(--muted-foreground)]">Loading…</div>
        ) : connections.length === 0 ? (
          <div className="grid min-h-32 place-items-center border border-dashed border-[color:var(--border)] text-center text-sm text-[color:var(--muted-foreground)]">
            No connections yet. Create one above to get your MT5 credentials.
          </div>
        ) : (
          <div className="space-y-3">
            {connections.map((c) => {
              const connected = c.last_heartbeat
                ? Date.now() / 1000 - new Date(c.last_heartbeat).getTime() / 1000 < 90
                : false;
              return (
                <div key={c.id} className="border border-[color:var(--border)] bg-[color:var(--background)] p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div className={`mt-0.5 grid h-9 w-9 place-items-center border ${c.status === 'active' ? 'border-[color:var(--primary)]/30 bg-[color:var(--primary)]/10 text-[color:var(--primary)]' : 'border-[color:var(--border)] bg-[color:var(--secondary)] text-[color:var(--muted-foreground)]'}`}>
                        <Radio className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-[color:var(--foreground)]">{c.name}</span>
                          <span className={`border px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider ${c.status === 'active' ? 'border-[color:var(--profit)] text-[color:var(--profit)]' : 'border-[color:var(--loss)] text-[color:var(--loss)]'}`}>
                            {c.status}
                          </span>
                          <span className={`border px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider ${c.verified ? 'border-[color:var(--primary)] text-[color:var(--primary)]' : 'border-[color:var(--loss)] text-[color:var(--loss)]'}`}>
                            {c.verified ? 'Verified account' : 'Awaiting verification'}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono text-[color:var(--muted-foreground)]">
                          <span>{c.connection_id}</span>
                          <span>key {c.key_hint}</span>
                          {c.account_login ? (
                            <>
                              <span>login #{c.account_login}</span>
                              <span>{c.account_server}</span>
                              <span>{c.account_currency}</span>
                              {c.account_leverage ? <span>1:{c.account_leverage}</span> : null}
                            </>
                          ) : null}
                          <span className={connected ? 'text-[color:var(--profit)]' : 'text-[color:var(--loss)]'}>
                            {connected ? '● online' : '○ offline'}
                          </span>
                          <span>{c.synced_deals} deals</span>
                          {c.ea_version ? <span>EA {c.ea_version}</span> : null}
                          {c.terminal_version ? <span>term {c.terminal_version}</span> : null}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => setConfirmAction({ type: 'rotate', id: c.id, name: c.name })}
                        title="Rotate API key"
                        className="inline-flex items-center gap-1.5 border border-[color:var(--border)] px-3 py-2 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Rotate key
                      </button>
                      <button
                        onClick={() => setConfirmAction({ type: 'toggle', id: c.id, name: c.name })}
                        className="inline-flex items-center gap-1.5 border border-[color:var(--border)] px-3 py-2 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)]"
                      >
                        {c.status === 'active' ? <XCircle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                        {c.status === 'active' ? 'Disable' : 'Enable'}
                      </button>
                      {c.status !== 'revoked' && (
                        <button
                          onClick={() => setConfirmAction({ type: 'revoke', id: c.id, name: c.name })}
                          title="Revoke connection"
                          className="inline-flex items-center gap-1.5 border border-[color:var(--loss)]/30 px-3 py-2 text-xs font-mono text-[color:var(--loss)] hover:bg-[color:var(--loss)]/10"
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Revoke
                        </button>
                      )}
                      <button
                        onClick={() => setConfirmAction({ type: 'delete', id: c.id, name: c.name })}
                        title="Delete connection"
                        className="inline-flex items-center gap-1.5 border border-[color:var(--border)] px-3 py-2 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--loss)]/10 hover:text-[color:var(--loss)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {c.status === 'revoked' && (
                    <div className="mt-3 border border-[color:var(--loss)]/30 bg-[color:var(--loss)]/5 px-3 py-2 text-xs text-[color:var(--loss)]">
                      This connection has been revoked. Any MT5 requests using its key are being rejected.
                    </div>
                  )}
                  {!c.verified && c.status === 'active' && (
                    <div className="mt-3 flex items-start gap-2 border border-[color:var(--loss)]/30 bg-[color:var(--loss)]/5 px-3 py-2 text-xs text-[color:var(--loss)]">
                      <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        Set <code className="border border-[color:var(--border)] bg-[color:var(--background)] px-1">InpConnectionId</code> to{' '}
                        <code className="border border-[color:var(--border)] bg-[color:var(--background)] px-1 font-mono">{c.connection_id}</code> and{' '}
                        <code className="border border-[color:var(--border)] bg-[color:var(--background)] px-1">InpApiKey</code> to your key in the TradeLogger EA,
                        then attach it in MT5. The first verified heartbeat binds this MT5 account.
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {confirmMeta && confirmAction && (
        <ConfirmDialog
          open
          title={confirmMeta.title}
          message={confirmMeta.message}
          confirmLabel={confirmMeta.confirmLabel}
          danger={confirmMeta.danger}
          onConfirm={runConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </div>
  );
}