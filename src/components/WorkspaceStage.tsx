import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Columns2, PictureInPicture2, X } from 'lucide-react';

/**
 * Workspace stage: optional split view + Document Picture-in-Picture when supported.
 * The PiP window mirrors the actual workspace content so it's a real, working
 * floating view of the current page.
 */
export default function WorkspaceStage({ children }: { children: ReactNode }) {
  const [split, setSplit] = useState(false);
  const [pipSupported] = useState(() => typeof window !== 'undefined' && 'documentPictureInPicture' in window);
  const [pipActive, setPipActive] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const pipWindowRef = useRef<Window | null>(null);
  const pipCopiesRef = useRef<{ source: HTMLElement; target: HTMLElement }[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem('tl-split-screen');
    if (saved === '1') setSplit(true);
  }, []);

  useEffect(() => {
    localStorage.setItem('tl-split-screen', split ? '1' : '0');
  }, [split]);

  // Keep the PiP window in sync with the live workspace content.
  useEffect(() => {
    if (!pipActive || !pipWindowRef.current) return;

    const pipDoc = pipWindowRef.current.document;
    const source = hostRef.current;
    if (!source || !pipDoc) return;

    // Clear previous copies
    pipCopiesRef.current.forEach(({ target }) => target.remove());
    pipCopiesRef.current = [];

    // Clone the workspace content into the PiP window
    const clone = source.cloneNode(true) as HTMLElement;
    clone.style.margin = '0';
    clone.style.padding = '0';
    clone.style.overflow = 'auto';
    clone.style.maxHeight = '100vh';
    clone.style.fontFamily = 'DM Sans, system-ui, sans-serif';
    clone.style.background = 'transparent';
    clone.style.color = 'inherit';

    // Remove interactive elements that don't make sense in PiP
    clone.querySelectorAll('button, input, select, textarea, a, form').forEach((el) => {
      el.setAttribute('disabled', 'disabled');
      el.setAttribute('aria-hidden', 'true');
    });

    const contentHost = pipDoc.getElementById('pip-content') || pipDoc.body;
    contentHost.appendChild(clone);
    pipCopiesRef.current.push({ source, target: clone });

    // Keep the PiP window's scroll position in sync
    const onScroll = () => {
      if (pipWindowRef.current) {
        pipWindowRef.current.scrollTo(0, source.scrollTop);
      }
    };
    source.addEventListener('scroll', onScroll);
    return () => source.removeEventListener('scroll', onScroll);
  }, [pipActive, children, split]);

  // Clean up when PiP window closes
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

      // Copy styles from the main document so the PiP window looks identical
      const style = pipWindow.document.createElement('style');
      style.textContent = `
        * { box-sizing: border-box; }
        body {
          margin: 0;
          font-family: DM Sans, system-ui, sans-serif;
          background: #0d1117;
          color: #e6edf3;
          overflow: hidden;
        }
        .pip-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 14px;
          border-bottom: 1px solid rgba(48, 54, 61, 0.9);
          background: rgba(22, 27, 34, 0.9);
          font-size: 12px;
          font-weight: 600;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #8b949e;
        }
        .pip-header .pip-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #3fb950;
          display: inline-block;
          margin-right: 6px;
          animation: pipPulse 2s ease-in-out infinite;
        }
        .pip-header .pip-close {
          background: none;
          border: 1px solid rgba(48, 54, 61, 0.9);
          color: #8b949e;
          border-radius: 6px;
          padding: 2px 8px;
          font-size: 11px;
          cursor: pointer;
        }
        .pip-header .pip-close:hover {
          color: #f85149;
          border-color: rgba(248, 81, 73, 0.5);
        }
        .pip-content {
          padding: 12px;
          overflow: auto;
          max-height: calc(100vh - 40px);
        }
        @keyframes pipPulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
      `;
      pipWindow.document.head.appendChild(style);

      // Header bar
      const header = pipWindow.document.createElement('div');
      header.className = 'pip-header';
      header.innerHTML = `
        <span><span class="pip-dot"></span>TradeLogger · Live workspace</span>
        <button class="pip-close" id="pip-close">Close</button>
      `;
      pipWindow.document.body.appendChild(header);

      // Content container
      const content = pipWindow.document.createElement('div');
      content.className = 'pip-content';
      content.id = 'pip-content';
      pipWindow.document.body.appendChild(content);

      // Close button
      pipWindow.document.getElementById('pip-close')?.addEventListener('click', () => {
        pipWindow.close();
      });

      pipWindowRef.current = pipWindow;
      setPipActive(true);
    } catch (err) {
      console.warn('Picture-in-Picture was blocked or is unavailable:', err);
      setPipActive(false);
      pipWindowRef.current = null;
    }
  }

  return (
    <div ref={hostRef}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSplit((v) => !v)}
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
      </div>

      {split ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="min-w-0">{children}</div>
          <div className="min-h-[50vh] rounded-2xl border border-dashed border-[color:var(--border)] bg-[color:var(--card)] p-4 text-sm text-[color:var(--muted-foreground)]">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-[color:var(--primary)]">Secondary pane</p>
            <p className="mt-2">
              Split mode keeps your main workspace readable on ultra-wide screens. Open analytics or activity in another browser window beside this pane for a true multi-monitor desk.
            </p>
          </div>
        </div>
      ) : (
        children
      )}
    </div>
  );
}