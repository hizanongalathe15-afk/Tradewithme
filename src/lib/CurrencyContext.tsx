import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  SUPPORTED_CURRENCIES,
  getStoredDisplayCurrency,
  setStoredDisplayCurrency,
  normalizeCurrencyCode,
  getCurrencyLabel,
  getCurrencySymbol,
  formatCurrency,
  convertAmount,
} from './currency';

interface CurrencyContextValue {
  currency: string;
  setCurrency: (code: string) => void;
  label: string;
  symbol: string;
  format: (value: number | null | undefined, options?: { fromCurrency?: string }) => string;
  convert: (value: number | null | undefined, fromCurrency?: string) => number;
  supported: readonly string[];
}

const CurrencyContext = createContext<CurrencyContextValue>({
  currency: 'USD',
  setCurrency: () => {},
  label: 'US Dollar',
  symbol: '$',
  format: (v) => String(v ?? 0),
  convert: (v) => Number(v ?? 0),
  supported: SUPPORTED_CURRENCIES,
});

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrencyState] = useState(() => getStoredDisplayCurrency('USD'));

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'tradelogger.displayCurrency' && e.newValue) {
        setCurrencyState(normalizeCurrencyCode(e.newValue));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setCurrency = (code: string) => {
    const normalized = normalizeCurrencyCode(code);
    setCurrencyState(normalized);
    setStoredDisplayCurrency(normalized);
    window.dispatchEvent(new CustomEvent('tl-currency', { detail: normalized }));
  };

  useEffect(() => {
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail) setCurrencyState(normalizeCurrencyCode(detail));
    };
    window.addEventListener('tl-currency', onCustom as EventListener);
    return () => window.removeEventListener('tl-currency', onCustom as EventListener);
  }, []);

  const value: CurrencyContextValue = {
    currency,
    setCurrency,
    label: getCurrencyLabel(currency),
    symbol: getCurrencySymbol(currency),
    format: (value, options) => formatCurrency(value, currency, { fromCurrency: options?.fromCurrency || 'USD' }),
    convert: (value, fromCurrency = 'USD') => convertAmount(value, fromCurrency, currency),
    supported: SUPPORTED_CURRENCIES,
  };

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  return useContext(CurrencyContext);
}
