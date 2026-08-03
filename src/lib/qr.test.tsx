import { describe, expect, it } from 'vitest';
import { extractChallengeId } from './qr';

describe('extractChallengeId', () => {
  it('extracts a challenge id from a login URL', () => {
    expect(extractChallengeId('https://example.com/login?qr=abc123def456')).toBe('abc123def456');
  });

  it('extracts a challenge id from a direct auth path', () => {
    expect(extractChallengeId('https://example.com/auth/qr/abcdef1234567890')).toBe('abcdef1234567890');
  });

  it('accepts a plain challenge id', () => {
    expect(extractChallengeId('abcdef1234567890')).toBe('abcdef1234567890');
  });

  it('returns null for invalid input', () => {
    expect(extractChallengeId('not a qr code')).toBeNull();
  });
});
