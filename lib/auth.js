const { getServiceClient } = require('./db');
const { hashApiKey, safeEqual } = require('./keys');

/**
 * Verify a Supabase JWT (Bearer token) and return { user } or throw.
 * Uses the Supabase service client's auth API to introspect the token.
 */
async function verifyJwt(token) {
  if (!token) throw new Error('Missing authorization token');
  const supabase = getServiceClient();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    throw new Error('Invalid or expired session');
  }
  return data.user;
}

/**
 * Authenticate an MT5 connection via X-Connection-Id + X-Api-Key headers.
 * Loads the connection row by connection_id and compares the SHA-256 hash
 * of the presented key against the stored hash.
 *
 * Returns { connection, user } or throws with a clear message.
 */
async function authenticateConnection({ connectionId, apiKey, ip }) {
  if (!connectionId || !apiKey) {
    throw new Error('Missing MT5 connection credentials');
  }

  const supabase = getServiceClient();

  const { data: connection, error } = await supabase
    .from('mt5_connections')
    .select('*')
    .eq('connection_id', connectionId)
    .maybeSingle();

  if (error) throw new Error('Connection lookup failed');
  if (!connection) throw new Error('Unknown connection id');

  // Compare hashes using constant-time equality
  const presentedHash = hashApiKey(apiKey);
  const storedHash = String(connection.api_key_hash || '');
  if (!safeEqual(presentedHash, storedHash)) {
    throw new Error('Invalid API key');
  }

  if (connection.status !== 'active') {
    throw new Error(`Connection is ${connection.status}`);
  }

  if (connection.expires_at && new Date(connection.expires_at).getTime() < Date.now()) {
    throw new Error('Connection key has expired');
  }

  // Fetch the owning user (for user_id scoping)
  const { data: user } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', connection.user_id)
    .maybeSingle();

  if (!user) throw new Error('Connection owner not found');

  return { connection, user };
}

/**
 * Record an audit log entry (best-effort, non-fatal).
 */
async function auditLog({ userId, action, detail = {}, ip = null }) {
  try {
    const supabase = getServiceClient();
    await supabase.from('audit_logs').insert({
      user_id: userId || null,
      action,
      detail,
      ip,
    });
  } catch (err) {
    console.warn('auditLog failed:', err.message);
  }
}

/**
 * Extract client IP from request headers (Vercel-friendly).
 */
function clientIp(req) {
  return (
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.headers['x-real-ip'] ||
    req.socket?.remoteAddress ||
    null
  );
}

module.exports = { verifyJwt, authenticateConnection, auditLog, clientIp };

