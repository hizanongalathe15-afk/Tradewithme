const { getPrisma } = require('./db');
const { hashApiKey, safeEqual } = require('./keys');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const FALLBACK_JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

const JWT_SECRET = () => {
  return process.env.JWT_SECRET || FALLBACK_JWT_SECRET;
};

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

/**
 * Hash a plain-text password with bcrypt.
 */
async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

/**
 * Compare a plain-text password against a bcrypt hash.
 */
async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

/**
 * Sign a JWT for a user.
 */
function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      displayName: user.displayName,
    },
    JWT_SECRET(),
    { expiresIn: JWT_EXPIRES_IN }
  );
}

/**
 * Verify a JWT and return the decoded payload.
 * Throws if the token is invalid or expired.
 */
function verifyJwt(token) {
  if (!token) throw new Error('Missing authorization token');
  try {
    const decoded = jwt.verify(token, JWT_SECRET());
    return decoded;
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new Error('Session expired. Please sign in again.');
    }
    throw new Error('Invalid or expired session');
  }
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

  const prisma = getPrisma();

  const connection = await prisma.mt5Connection.findUnique({
    where: { connectionId },
  });

  if (!connection) throw new Error('Unknown connection id');

  // Compare hashes using constant-time equality
  const presentedHash = hashApiKey(apiKey);
  const storedHash = String(connection.apiKeyHash || '');
  if (!safeEqual(presentedHash, storedHash)) {
    throw new Error('Invalid API key');
  }

  if (connection.status !== 'active') {
    throw new Error(`Connection is ${connection.status}`);
  }

  if (connection.expiresAt && new Date(connection.expiresAt).getTime() < Date.now()) {
    throw new Error('Connection key has expired');
  }

  // Fetch the owning user
  const user = await prisma.user.findUnique({
    where: { id: connection.userId },
  });

  if (!user) throw new Error('Connection owner not found');

  return { connection, user };
}

/**
 * Record an audit log entry (best-effort, non-fatal).
 */
async function auditLog({ userId, action, detail = {}, ip = null }) {
  try {
    const prisma = getPrisma();
    await prisma.auditLog.create({
      data: {
        userId: userId || null,
        action,
        detail: detail || undefined,
        ip: ip || undefined,
      },
    });
  } catch (err) {
    console.warn('auditLog failed:', err.message);
  }
}

/**
 * Extract client IP from request headers.
 */
function clientIp(req) {
  return (
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.headers['x-real-ip'] ||
    req.socket?.remoteAddress ||
    null
  );
}

module.exports = {
  verifyJwt,
  authenticateConnection,
  auditLog,
  clientIp,
  hashPassword,
  verifyPassword,
  signToken,
  JWT_SECRET,
};
