import { Suspense, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Columns2, PictureInPicture2, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSplitScreen } from '../lib/SplitScreenContext';
import { resolveWorkspacePath, WORKSPACE_LABELS, WORKSPACE_PAGES } from '../lib/workspacePages';

function PaneLoader() {
  return (
    <div className="grid min-h-[40vh] place-items-center text-sm text-[color:var(--muted-foreground)]">
      Loading pane…
    </div>
  );
}

function SecondaryPane({ path }: { path: string }) {
  const resolved = resolveWorkspacePath(path);
  const Page = WORKSPACE_PAGES[resolved];
  if (!Page) {
    return <p className="p-4 text-sm text-[color:var(--muted-foreground)]">Drop a workspace page here.</p>;
  }
  return (
    <Suspense fallback={<PaneLoader />}>
      <Page />
    </Suspense>
  );
}

/**
 * Workspace stage: real dual-pane split + Document Picture-in-Picture.
 * Drag sidebar/nav routes onto a pane to open them side-by-side.
 */
export default function WorkspaceStage({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { split, setSplit, secondaryPath, setSecondaryPath, draggingRoute, setDraggingRoute } = useSplitScreen();
  const [pipSupported] = useState(() => typeof window !== 'undefined' && 'documentPictureInPicture' in window);
  const [pipActive, setPipActive] = useState(false);
  const [splitRatio, setSplitRatio] = useState(50);
  const hostRef = useRef<HTMLDivElement>(null);
  const pipWindowRef = useRef<Window | null>(null);
  const draggingDivider = useRef(false);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingDivider.current || !hostRef.current) return;
      const rect = hostRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitRatio(Math.min(72, Math.max(28, pct)));
    };
    const onUp = () => {
      draggingDivider.current = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  useEffect(() => {
    if (!pipActive || !pipWindowRef.current) return;
    const pipDoc = pipWindowRef.current.document;
    const source = hostRef.current;
    if (!source || !pipDoc) return;
    const contentHost = pipDoc.getElementById('pip-content');
    if (!contentHost) return;
    contentHost.innerHTML = '';
    const clone = source.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('button, input, select, textarea, a, form').forEach((el) => {
      el.setAttribute('disabled', 'disabled');
      el.setAttribute('aria-hidden', 'true');
    });
    contentHost.appendChild(clone);
  }, [pipActive, children, split, secondaryPath, location.pathname]);

  useEffect(() => {
    if (!pipActive) return;
    const pipWindow = pipWindowRef.current;
    if (!pipWindow) return;
    const onPageHide = () => {
      setPipActive(false);
      pipWindowRef.current = null;
    };
    pipWindow.addEventListener('pagehide', onPageHide);
    return () => pipWindow.removeEventListener('pagehide', onPageHide);
  }, [pipActive]);

  async function openPip() {
    try {
      const dpip = (window as any).documentPictureInPicture;
      if (!dpip) return;
      const pipWindow = await dpip.requestWindow({ width: 480, height: 360 });
      const style = pipWindow.document.createElement('style');
      style.textContent = `
        * { box-sizing: border-box; }
        body { margin: 0; font-family: DM Sans, system-ui, sans-serif; background: #070a0e; color: #e6edf3; overflow: hidden; }
        .pip-header { display:flex; align-items:center; justify-content:space-between; padding:10px 14px; border-bottom:1px solid rgba(48,54,61,.9); background:rgba(12,16,22,.95); font-size:12px; font-weight:600; letter-spacing:.08em; text-transform:uppercase; color:#8b949e; }
        .pip-content { padding:12px; overflow:auto; max-height:calc(100vh - 40px); }
      `;
      pipWindow.document.head.appendChild(style);
      const header = pipWindow.document.createElement('div');
      header.className = 'pip-header';
      header.innerHTML = `<span>TradeWithMe · Live workspace</span><button id="pip-close" style="background:none;border:1px solid #30363d;color:#8b949e;border-radius:6px;padding:2px 8px;cursor:pointer">Close</button>`;
      pipWindow.document.body.appendChild(header);
      const content = pipWindow.document.createElement('div');
      content.className = 'pip-content';
      content.id = 'pip-content';
      pipWindow.document.body.appendChild(content);
      pipWindow.document.getElementById('pip-close')?.addEventListener('click', () => pipWindow.close());
      pipWindowRef.current = pipWindow;
      setPipActive(true);
    } catch (err) {
      console.warn('Picture-in-Picture was blocked or is unavailable:', err);
      setPipActive(false);
      pipWindowRef.current = null;
    }
  }

  function acceptDrop(e: DragEvent, side: 'primary' | 'secondary') {
    e.preventDefault();
    const route =
      e.dataTransfer.getData('text/tl-route') ||
      e.dataTransfer.getData('text/plain') ||
      draggingRoute ||
      '';
    const path = resolveWorkspacePath(route.trim());
    if (!WORKSPACE_PAGES[path]) return;
    if (!split) setSplit(true);
    if (side === 'secondary') setSecondaryPath(path);
    else if (path !== location.pathname) navigate(path);
    setDraggingRoute(null);
  }

  const primaryLabel = WORKSPACE_LABELS[resolveWorkspacePath(location.pathname)] || 'Workspace';
  const secondaryLabel = WORKSPACE_LABELS[resolveWorkspacePath(secondaryPath)] || 'Secondary';

  return (
    <div ref={hostRef} className="workspace-stage">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSplit(!split)}
          className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border)] px-3 py-1.5 text-xs font-mono text-[color:var(--muted-foreground)] hover:border-[color:var(--primary)] hover:text-[color:var(--primary)]"
        >
          {split ? <X className="h-3.5 w-3.5" /> : <Columns2 className="h-3.5 w-3.5" />}
          {split ? 'Exit split' : 'Split screen'}
        </button>
        {pipSupported && (
          <button
            type="button"
            onClick={pipActive ? () => pipWindowRef.current?.close() : openPip}
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-mono transition-colors ${
              pipActive
                ? 'border-[color:var(--primary)] bg-[color:var(--primary)]/10 text-[color:var(--primary)]'
                : 'border-[color:var(--border)] text-[color:var(--muted-foreground)] hover:border-[color:var(--primary)] hover:text-[color:var(--primary)]'
            }`}
          >
            <PictureInPicture2 className="h-3.5 w-3.5" />
            {pipActive ? 'Close picture in picture' : 'Picture in picture'}
          </button>
        )}
        {split && (
          <p className="text-[11px] text-[color:var(--muted-foreground)]">
            Drag sidebar pages onto either pane · drag the divider to resize
          </p>
        )}
      </div>

      {split ? (
        <div className="split-panes flex min-h-[60vh] flex-col gap-4 xl:flex-row xl:gap-0">
          <section
            className={`split-pane min-w-0 overflow-auto rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)]/40 p-3 ${
              draggingRoute ? 'split-pane-drop-ready' : ''
            }`}
            style={{ flex: `0 0 ${splitRatio}%` }}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }}
            onDrop={(e) => acceptDrop(e, 'primary')}
          >
            <div className="mb-2 px-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[color:var(--primary)]">{primaryLabel}</span>
            </div>
            {children}
          </section>

          <div
            className="hidden w-2.5 cursor-col-resize items-stretch justify-center xl:flex"
            onMouseDown={() => {
              draggingDivider.current = true;
            }}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize split panes"
          >
            <span className="my-6 w-[3px] rounded-full bg-[color:var(--border)]" />
          </div>

          <section
            className={`split-pane min-w-0 flex-1 overflow-auto rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)]/40 p-3 ${
              draggingRoute ? 'split-pane-drop-ready' : ''
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }}
            onDrop={(e) => acceptDrop(e, 'secondary')}
          >
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[color:var(--primary)]">{secondaryLabel}</span>
              <select
                value={resolveWorkspacePath(secondaryPath)}
                onChange={(e) => setSecondaryPath(e.target.value)}
                className="rounded-lg border border-[color:var(--border)] bg-[color:var(--background)] px-2 py-1 text-[11px] text-[color:var(--foreground)]"
              >
                {Object.entries(WORKSPACE_LABELS).map(([path, label]) => (
                  <option key={path} value={path}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <SecondaryPane path={secondaryPath} />
          </section>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            if (!draggingRoute && !e.dataTransfer.types.includes('text/tl-route')) return;
            e.preventDefault();
          }}
          onDrop={(e) => {
            const route = e.dataTransfer.getData('text/tl-route') || draggingRoute;
            if (!route) return;
            e.preventDefault();
            setSplit(true);
            setSecondaryPath(resolveWorkspacePath(route));
            setDraggingRoute(null);
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
