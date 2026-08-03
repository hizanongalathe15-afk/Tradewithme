import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useCurrency } from '../lib/CurrencyContext';
import { getCurrencyLabel, getCurrencySymbol, SUPPORTED_CURRENCIES } from '../lib/currency';

const ALL = [
  ...SUPPORTED_CURRENCIES,
  'JPY', 'AUD', 'CAD', 'CHF', 'NZD', 'INR', 'NGN', 'ZAR', 'CNY', 'AED',
];

export default function CurrencyPicker({
  compact = false,
  className = '',
}: {
  compact?: boolean;
  className?: string;
}) {
  const { currency, setCurrency } = useCurrency();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  return (
    <div className={`relative ${className}`} ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-2 border border-[color:var(--border)] bg-[color:var(--background)] text-[color:var(--foreground)] transition hover:border-[color:var(--primary)] ${
          compact ? 'rounded-full px-3 py-1.5 text-xs font-mono' : 'rounded-xl px-3.5 py-2.5 text-sm'
        }`}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="font-semibold">{getCurrencySymbol(currency)}</span>
        <span>{currency}</span>
        {!compact && <span className="hidden text-[color:var(--muted-foreground)] sm:inline">{getCurrencyLabel(currency)}</span>}
        <ChevronDown className={`h-3.5 w-3.5 text-[color:var(--muted-foreground)] transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          role="listbox"
          className="absolute right-0 z-50 mt-2 max-h-72 w-56 overflow-auto rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-1 shadow-xl"
        >
          {ALL.map((code) => {
            const active = code === currency;
            return (
              <button
                key={code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  setCurrency(code);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${
                  active
                    ? 'bg-[color:var(--primary)] text-[color:var(--primary-foreground)]'
                    : 'text-[color:var(--foreground)] hover:bg-[color:var(--secondary)]'
                }`}
              >
                <span className="w-8 font-mono text-xs opacity-80">{getCurrencySymbol(code)}</span>
                <span className="flex-1 font-medium">{code}</span>
                <span className={`text-xs ${active ? 'opacity-90' : 'text-[color:var(--muted-foreground)]'}`}>
                  {getCurrencyLabel(code)}
                </span>
                {active && <Check className="h-3.5 w-3.5" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
