const crypto = require('crypto');

const KEY_PREFIX = 'tlk_';

/**
 * Generate a cryptographically random MT5 API key.
 * Format: tlk_<32 hex chars> (34 chars total, ~128 bits of entropy)
 */
function generateApiKey() {
  return `${KEY_PREFIX}${crypto.randomBytes(16).toString('hex')}`;
}

/**
 * Generate a unique public connection ID.
 * Format: conn_<24 hex chars> — used as the EA's InpConnectionId.
 */
function generateConnectionId() {
  return `conn_${crypto.randomBytes(12).toString('hex')}`;
}

/**
 * Hash an API key with SHA-256 (hex). The raw key is shown to the user
 * exactly once at creation; only the hash is ever stored.
 */
function hashApiKey(apiKey) {
  return crypto.createHash('sha256').update(apiKey, 'utf8').digest('hex');
}

/**
 * A short hint for the dashboard so the user can identify a key without
 * exposing the secret. e.g. "tlk_…a1b2"
 */
function keyHint(apiKey) {
  if (!apiKey) return '';
  if (apiKey.length <= 8) return apiKey;
  return `${apiKey.slice(0, 4)}…${apiKey.slice(-4)}`;
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  // timingSafeEqual throws if lengths differ — guard so invalid keys return
  // false instead of crashing the request.
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Validate a raw API key format before hashing/comparing.
 */
function isValidApiKeyFormat(key) {
  return typeof key === 'string' && /^tlk_[a-f0-9]{32}$/.test(key);
}

function isValidConnectionId(id) {
  return typeof id === 'string' && /^conn_[a-f0-9]{24}$/.test(id);
}

module.exports = {
  KEY_PREFIX,
  generateApiKey,
  generateConnectionId,
  hashApiKey,
  keyHint,
  safeEqual,
  isValidApiKeyFormat,
  isValidConnectionId,
};

