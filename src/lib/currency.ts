export type CurrencyCode = string;

export const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'KES'] as const;
const STORAGE_KEY = 'tradelogger.displayCurrency';
const FALLBACK_RATES: Record<string, Record<string, number>> = {
  USD: { USD: 1, EUR: 0.92, GBP: 0.79, KES: 129.5 },
  EUR: { USD: 1.09, EUR: 1, GBP: 0.86, KES: 140.7 },
  GBP: { USD: 1.27, EUR: 1.16, GBP: 1, KES: 163.8 },
  KES: { USD: 0.0077, EUR: 0.0071, GBP: 0.0061, KES: 1 },
};

export function normalizeCurrencyCode(code: string | null | undefined): string {
  if (!code) return 'USD';
  const raw = String(code).trim().toUpperCase();
  const aliases: Record<string, string> = {
    KSH: 'KES',
    KESHO: 'KES',
    US$: 'USD',
    USD$: 'USD',
    EUR: 'EUR',
    'GB£': 'GBP',
    GBP: 'GBP',
    '£': 'GBP',
    '€': 'EUR',
  };
  if (aliases[raw]) return aliases[raw];
  return raw.slice(0, 3);
}

export function getStoredDisplayCurrency(defaultCurrency = 'USD'): string {
  if (typeof window === 'undefined') return defaultCurrency;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (!stored) return defaultCurrency;
  const normalized = normalizeCurrencyCode(stored);
  return SUPPORTED_CURRENCIES.includes(normalized as (typeof SUPPORTED_CURRENCIES)[number]) ? normalized : defaultCurrency;
}

export function setStoredDisplayCurrency(currency: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, normalizeCurrencyCode(currency));
}

export function getCurrencyLabel(currency: string): string {
  const normalized = normalizeCurrencyCode(currency);
  const labels: Record<string, string> = {
    USD: 'US Dollar',
    EUR: 'Euro',
    GBP: 'British Pound',
    KES: 'Kenyan Shilling',
  };
  return labels[normalized] || normalized;
}

export function getCurrencySymbol(currency: string): string {
  const normalized = normalizeCurrencyCode(currency);
  const symbols: Record<string, string> = {
    USD: '$',
    EUR: '€',
    GBP: '£',
    KES: 'KSh',
  };
  return symbols[normalized] || normalized;
}

export function getRate(fromCurrency: string, toCurrency: string, rates: Record<string, number> = {}): number {
  const from = normalizeCurrencyCode(fromCurrency);
  const to = normalizeCurrencyCode(toCurrency);
  if (from === to) return 1;
  if (rates[from] != null && rates[to] != null) {
    return rates[to] / rates[from];
  }
  const fromFallback = FALLBACK_RATES[from] || FALLBACK_RATES.USD;
  const toFallback = FALLBACK_RATES[to] || FALLBACK_RATES.USD;
  if (fromFallback && fromFallback[to] != null) return fromFallback[to];
  if (toFallback[from] != null) return 1 / toFallback[from];
  return 1;
}

export function convertAmount(value: number | null | undefined, fromCurrency: string, toCurrency: string, rates: Record<string, number> = {}): number {
  const amount = Number(value ?? 0);
  return amount * getRate(fromCurrency, toCurrency, rates);
}

export function formatCurrency(value: number | null | undefined, currency: string, options: { fromCurrency?: string; rates?: Record<string, number>; locale?: string } = {}): string {
  const amount = convertAmount(value, options.fromCurrency || 'USD', currency, options.rates);
  const formatter = new Intl.NumberFormat(options.locale || 'en-US', {
    style: 'currency',
    currency: normalizeCurrencyCode(currency),
    maximumFractionDigits: 2,
  });
  return formatter.format(amount);
}

export function formatCurrencyWithConversion(value: number | null | undefined, fromCurrency: string, toCurrency: string, options: { rates?: Record<string, number>; locale?: string } = {}) {
  const normalizedFrom = normalizeCurrencyCode(fromCurrency);
  const normalizedTo = normalizeCurrencyCode(toCurrency);
  const rate = getRate(normalizedFrom, normalizedTo, options.rates);
  const converted = convertAmount(value, normalizedFrom, normalizedTo, options.rates);
  const formatter = new Intl.NumberFormat(options.locale || 'en-US', {
    style: 'currency',
    currency: normalizedTo,
    maximumFractionDigits: 2,
  });
  const originalFormatter = new Intl.NumberFormat(options.locale || 'en-US', {
    style: 'currency',
    currency: normalizedFrom,
    maximumFractionDigits: 2,
  });
  return {
    converted,
    formatted: formatter.format(converted),
    originalFormatted: originalFormatter.format(Number(value ?? 0)),
    rate,
    rateLabel: `${getCurrencySymbol(normalizedFrom)}1 = ${getCurrencySymbol(normalizedTo)}${rate.toFixed(2)}`,
  };
}
