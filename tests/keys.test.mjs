import { describe, it, expect } from 'vitest';
import {
  generateApiKey,
  generateConnectionId,
  hashApiKey,
  keyHint,
  isValidApiKeyFormat,
  isValidConnectionId,
} from '../lib/keys.js';

describe('keys', () => {
  it('generates a valid tlk_ API key with 32 hex chars', () => {
    const key = generateApiKey();
    expect(isValidApiKeyFormat(key)).toBe(true);
    expect(key.startsWith('tlk_')).toBe(true);
  });

  it('generates a valid conn_ connection id with 24 hex chars', () => {
    const id = generateConnectionId();
    expect(isValidConnectionId(id)).toBe(true);
    expect(id.startsWith('conn_')).toBe(true);
  });

  it('hashes API keys deterministically with sha256', () => {
    const key = 'tlk_abc123';
    const h1 = hashApiKey(key);
    const h2 = hashApiKey(key);
    expect(h1).toBe(h2);
    expect(h1).not.toContain(key);
    expect(h1).toMatch(/^[a-f0-9]{64}$/);
  });

  it('produces a short key hint', () => {
    const hint = keyHint('tlk_abcdef1234567890abcdef1234567890');
    expect(hint.length).toBeLessThan(12);
    expect(hint).toContain('…');
  });

  it('rejects malformed keys and ids', () => {
    expect(isValidApiKeyFormat('not-a-key')).toBe(false);
    expect(isValidApiKeyFormat('tlk_short')).toBe(false);
    expect(isValidConnectionId('conn_xyz')).toBe(false);
  });
});

