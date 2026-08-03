import { Download, Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';

export default function ChartModal({
  open,
  title,
  children,
  onClose,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  if (!open) return null;

  const downloadChart = () => {
    const svg = document.querySelector('.chart-modal-svg svg') as SVGSVGElement | null;
    if (!svg) {
      alert('Chart not ready for download');
      return;
    }
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svg);
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/\s+/g, '_').toLowerCase()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-5xl border border-[color:var(--border)] bg-[color:var(--card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[color:var(--border)] px-5 py-3">
          <h3 className="font-mono text-sm font-semibold text-[color:var(--foreground)]">{title}</h3>
          <div className="flex items-center gap-1">
            <button onClick={downloadChart} className="p-1.5 text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] hover:text-[color:var(--foreground)]" title="Download SVG">
              <Download className="h-4 w-4" />
            </button>
            <button onClick={onClose} className="p-1.5 text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] hover:text-[color:var(--foreground)]">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="chart-modal-svg p-5" style={{ height: 500, overflow: 'auto' }}>
          {children}
        </div>
      </div>
    </div>
  );
}
