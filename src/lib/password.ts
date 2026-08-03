export const PASSWORD_RULES = [
  { id: 'length', label: 'At least 10 characters', test: (value: string) => value.length >= 10 },
  { id: 'lower', label: 'One lower-case letter', test: (value: string) => /[a-z]/.test(value) },
  { id: 'upper', label: 'One upper-case letter', test: (value: string) => /[A-Z]/.test(value) },
  { id: 'number', label: 'One number', test: (value: string) => /\d/.test(value) },
  { id: 'symbol', label: 'One symbol', test: (value: string) => /[^A-Za-z0-9]/.test(value) },
] as const;

export type StrengthLevel = 'empty' | 'weak' | 'fair' | 'good' | 'strong';

export function scorePassword(value: string): {
  level: StrengthLevel;
  passed: number;
  total: number;
} {
  const passed = PASSWORD_RULES.filter((rule) => rule.test(value)).length;
  const total = PASSWORD_RULES.length;
  const level: StrengthLevel = !value
    ? 'empty'
    : passed <= 2
      ? 'weak'
      : passed === 3
        ? 'fair'
        : passed === 4
          ? 'good'
          : 'strong';
  return { level, passed, total };
}

export function passwordValidationError(password: string, confirmation: string): string | null {
  if (PASSWORD_RULES.some((rule) => !rule.test(password))) {
    return 'Use a stronger password that meets all the requirements below.';
  }
  if (password !== confirmation) return 'Passwords do not match.';
  return null;
}

const WELCOME_KEY = 'tradelogger:welcome-message';

export function markWelcomePending(message: string) {
  try {
    window.sessionStorage.setItem(WELCOME_KEY, message);
  } catch {
    // Storage can be unavailable in strict privacy modes; signup still works.
  }
}

export function consumeWelcomePending(): string | null {
  try {
    const message = window.sessionStorage.getItem(WELCOME_KEY);
    window.sessionStorage.removeItem(WELCOME_KEY);
    return message;
  } catch {
    return null;
  }
}
