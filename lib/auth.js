const { getPrisma } = require('./db');
const { hashApiKey, safeEqual } = require('./keys');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

// Prefer env. If missing, derive a stable process-local fallback so hot-reloads
// in the same Node process don't invalidate existing sessions. Production must
// set JWT_SECRET — a random per-boot secret is what causes "logged out on refresh".
let cachedSecret = process.env.JWT_SECRET || null;

const JWT_SECRET = () => {
  if (process.env.JWT_SECRET) {
    cachedSecret = process.env.JWT_SECRET;
    return cachedSecret;
  }
  if (!cachedSecret) {
    cachedSecret = crypto.randomBytes(32).toString('hex');
    console.warn('WARN: JWT_SECRET is not set. Sessions will not survive server restarts.');
  }
  return cachedSecret;
};

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

function generateJti() {
  return crypto.randomBytes(24).toString('hex');
}

function parseJwtExpiry(expiresIn) {
  const unit = expiresIn.slice(-1);
  const value = parseInt(expiresIn.slice(0, -1), 10);
  const now = Date.now();
  if (unit === 'd') return new Date(now + value * 24 * 60 * 60 * 1000);
  if (unit === 'h') return new Date(now + value * 60 * 60 * 1000);
  if (unit === 'm') return new Date(now + value * 60 * 1000);
  if (unit === 's') return new Date(now + value * 1000);
  return new Date(now + 7 * 24 * 60 * 60 * 1000);
}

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
function signToken(user, jti) {
  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      displayName: user.displayName,
      jti,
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
 * Create a session record for a new login/signup.
 */
async function createSession(userId, token, req) {
  try {
    const prisma = getPrisma();
    const decoded = jwt.decode(token);
    const jti = decoded?.jti || generateJti();
    const expiresAt = parseJwtExpiry(JWT_EXPIRES_IN);

    const userAgent = String(req.headers['user-agent'] || '').slice(0, 255);
    const ip = (
      req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.headers['x-real-ip'] ||
      req.socket?.remoteAddress ||
      null
    );
    const location =
      (req.headers['x-vercel-ip-city'] && req.headers['x-vercel-ip-country']
        ? `${req.headers['x-vercel-ip-city']}, ${req.headers['x-vercel-ip-country']}`
        : null) ||
      req.headers['x-vercel-ip-country'] ||
      req.headers['cf-ipcountry'] ||
      req.headers['x-geo-country'] ||
      null;

    let deviceName = 'Unknown device';
    try {
      const s = userAgent;
      let os = 'Unknown OS';
      if (/Windows NT/i.test(s)) os = 'Windows';
      else if (/Mac OS X|Macintosh/i.test(s)) os = 'macOS';
      else if (/Android/i.test(s)) os = 'Android';
      else if (/iPhone|iPad|iPod/i.test(s)) os = 'iOS';
      else if (/Linux/i.test(s)) os = 'Linux';
      let browser = 'Browser';
      if (/Edg\//i.test(s)) browser = 'Edge';
      else if (/Chrome\//i.test(s) && !/Edg\//i.test(s)) browser = 'Chrome';
      else if (/Safari\//i.test(s) && !/Chrome\//i.test(s)) browser = 'Safari';
      else if (/Firefox\//i.test(s)) browser = 'Firefox';
      deviceName = `${browser} on ${os}`;
    } catch {
      /* ignore */
    }

    const existingCount = await prisma.session.count({
      where: { userId, revoked: false },
    });

    await prisma.session.create({
      data: {
        userId,
        tokenJti: jti,
        ipAddress: ip,
        userAgent,
        deviceName: deviceName.slice(0, 120),
        location: location ? String(location).slice(0, 100) : null,
        isOriginal: existingCount === 0,
        confirmed: true,
        scanCount: 0,
        expiresAt,
      },
    });

    return jti;
  } catch (err) {
    console.warn('createSession failed:', err.message);
    return null;
  }
}

/**
 * Look up a session by JTI and ensure it is valid.
 */
async function validateSession(jti) {
  if (!jti) return null;
  try {
    const prisma = getPrisma();
    const session = await prisma.session.findUnique({
      where: { tokenJti: jti },
    });
    if (!session || session.revoked || session.expiresAt < new Date()) {
      return null;
    }
    await prisma.session.update({
      where: { id: session.id },
      data: { lastSeenAt: new Date() },
    });
    return session;
  } catch (err) {
    console.warn('validateSession failed:', err.message);
    return null;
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
  createSession,
  validateSession,
  generateJti,
  JWT_SECRET,
};
