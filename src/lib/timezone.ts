const FALLBACK_TIMEZONE = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
})();

export function getPreferredTimeZone(profileTimezone?: string | null): string {
  const tz = profileTimezone?.trim();
  if (tz) return tz;
  if (typeof window !== 'undefined') {
    try {
      const stored = window.localStorage.getItem('tl-timezone');
      if (stored) return stored;
    } catch {
      // ignore localStorage errors
    }
  }
  return FALLBACK_TIMEZONE;
}

export function setPreferredTimeZone(timezone: string) {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem('tl-timezone', timezone);
    } catch {
      // ignore localStorage errors
    }
  }
}

export function getTimeZoneOptions(): string[] {
  const intlRef = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
  const supported = intlRef.supportedValuesOf?.('timeZone');
  if (Array.isArray(supported) && supported.length) return supported;
  return [
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'Europe/London',
    'Europe/Paris',
    'Europe/Berlin',
    'Asia/Dubai',
    'Asia/Kolkata',
    'Asia/Singapore',
    'Asia/Tokyo',
    'Australia/Sydney',
  ];
}

export function formatWithTimezone(
  value: Date | number | string | null | undefined,
  options: Intl.DateTimeFormatOptions = {},
  profileTimezone?: string | null
) {
  const timeZone = getPreferredTimeZone(profileTimezone);
  const date = value == null ? new Date() : value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat('en', { ...options, timeZone }).format(date);
}
