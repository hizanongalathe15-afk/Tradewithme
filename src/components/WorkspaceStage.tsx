import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Columns2, PictureInPicture2, X } from 'lucide-react';

/**
 * Workspace stage: optional split view + Document Picture-in-Picture when supported.
 */
export default function WorkspaceStage({ children }: { children: ReactNode }) {
  const [split, setSplit] = useState(false);
  const [pipSupported] = useState(() => typeof window !== 'undefined' && 'documentPictureInPicture' in window);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem('tl-split-screen');
    if (saved === '1') setSplit(true);
  }, []);

  useEffect(() => {
    localStorage.setItem('tl-split-screen', split ? '1' : '0');
  }, [split]);

  async function openPip() {
    try {
      const dpip = (window as any).documentPictureInPicture;
      if (!dpip) return;
      const pipWindow = await dpip.requestWindow({ width: 420, height: 320 });
      const style = pipWindow.document.createElement('style');
      style.textContent = `
        body { margin: 0; font-family: DM Sans, system-ui, sans-serif; background: #0d1117; color: #e6edf3; }
        .pip { padding: 16px; }
        .pip h1 { font-size: 16px; margin: 0 0 8px; }
        .pip p { font-size: 12px; opacity: .7; margin: 0; }
      `;
      pipWindow.document.head.appendChild(style);
      const mount = pipWindow.document.createElement('div');
      mount.className = 'pip';
      mount.innerHTML = `<h1>TradeLogger</h1><p>Picture-in-picture workspace is live. Keep this floating while you trade.</p>`;
      pipWindow.document.body.appendChild(mount);
    } catch {
      /* user blocked or unsupported */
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
            onClick={openPip}
            className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border)] px-3 py-1.5 text-xs font-mono text-[color:var(--muted-foreground)] hover:border-[color:var(--primary)] hover:text-[color:var(--primary)]"
          >
            <PictureInPicture2 className="h-3.5 w-3.5" />
            Picture in picture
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
