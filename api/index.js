/**
 * TradeWithMe — Multi-user API (Vercel serverless or Express).
 *
 * Auth model:
 *  - Dashboard endpoints: Bearer JWT -> verifyJwt()
 *  - MT5 endpoints (/api/deal, /api/heartbeat): X-Connection-Id + X-Api-Key
 *    headers -> authenticateConnection() (SHA-256 hash compare)
 *
 * Every query is scoped by user_id.
 */

const { getPrisma, getPrismaOrNull, isDbConfigured, healthCheck, warmupDb } = require('../lib/db');
const {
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
} = require('../lib/auth');
const {
  generateApiKey,
  generateConnectionId,
  hashApiKey,
  keyHint,
  isValidApiKeyFormat,
  isValidConnectionId,
} = require('../lib/keys');
const {
  validateDealPayload,
  validateHeartbeatPayload,
  validateConnectionPayload,
  validateSettingsPayload,
  cleanString,
  toIntOrNull,
} = require('../lib/validate');
const { defaultLimiter, mt5Limiter } = require('../lib/rateLimit');
const {
  buildTrades,
  buildSummary,
  buildAdvancedStats,
  buildTimeAnalysis,
  buildSymbolAnalysis,
  buildRiskMetrics,
  applyDealFilters,
} = require('../lib/stats');
const { pushNotification, evaluateAlerts, getSettings } = require('../lib/notifications');

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------

function sendJson(res, obj, status = 200) {
  // Prisma represents PostgreSQL BIGINT columns as JavaScript BigInt values.
  // JSON.stringify throws on those values, which used to make connection
  // creation fail after the database row had already been saved.
  const body = Buffer.from(JSON.stringify(obj, (_key, value) =>
    typeof value === 'bigint' ? Number(value) : value
  ));
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

function sendError(res, error, status = 400) {
  sendJson(res, { ok: false, error: error.message || String(error) }, status);
}

const USERNAME_RE = /^[a-z0-9_]{1,32}$/;
const USERNAME_EMAIL_DOMAIN = (process.env.AUTH_USERNAME_EMAIL_DOMAIN || 'users.tradelogger.local')
  .trim()
  .toLowerCase();

function usernameToEmail(username) {
  return `${username}@${USERNAME_EMAIL_DOMAIN}`;
}

function normalizeUsername(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

function validPassword(password) {
  return typeof password === 'string'
    && password.length >= 10
    && /[a-z]/.test(password)
    && /[A-Z]/.test(password)
    && /\d/.test(password)
    && /[^A-Za-z0-9]/.test(password);
}

function sessionPayload(user, req, res) {
  const jti = generateJti();
  const token = signToken(user, jti);

  createSession(user.id, token, req).catch((err) => {
    console.warn('session creation failed:', err.message);
  });

  return {
    access_token: token,
    token_type: 'Bearer',
    expires_in: 7 * 24 * 60 * 60,
    user: {
      id: user.id,
      username: user.username,
      display_name: user.displayName,
      created_at: user.createdAt,
      avatar_url: user.avatarUrl || null,
    },
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    try {
      if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
        resolve(req.body);
        return;
      }
    } catch {
      // ignore
    }
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function buildDealQuerySelect() {
  return {
    id: true,
    ticket: true,
    time: true,
    orderId: true,
    positionId: true,
    symbol: true,
    magic: true,
    type: true,
    entry: true,
    volume: true,
    price: true,
    sl: true,
    tp: true,
    profit: true,
    commission: true,
    swap: true,
    fee: true,
    comment: true,
    reason: true,
    read: true,
    createdAt: true,
    receivedAt: true,
  };
}

function serializeDeal(deal) {
  if (!deal) return null;
  return {
    id: deal.id != null ? Number(deal.id) : undefined,
    ticket: deal.ticket != null ? Number(deal.ticket) : null,
    time: deal.time != null ? Number(deal.time) : null,
    order_id: deal.orderId ?? null,
    position_id: deal.positionId ?? null,
    symbol: deal.symbol ?? null,
    magic: deal.magic != null ? Number(deal.magic) : null,
    type: deal.type ?? null,
    entry: deal.entry ?? null,
    volume: deal.volume ?? null,
    price: deal.price ?? null,
    sl: deal.sl ?? null,
    tp: deal.tp ?? null,
    profit: deal.profit ?? null,
    commission: deal.commission ?? null,
    swap: deal.swap ?? null,
    fee: deal.fee ?? null,
    comment: deal.comment ?? null,
    reason: deal.reason ?? null,
    read: deal.read === true,
  };
}

function allowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const allowed = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!allowed.length) return true;
  if (allowed.includes(origin)) return true;
  // Same-origin full-stack deploys (e.g. Vercel preview URLs): browser Origin
  // matches the API host even when that host isn't listed in ALLOWED_ORIGINS.
  try {
    const originHost = new URL(origin).host;
    const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim();
    if (originHost && reqHost && originHost === reqHost) return true;
  } catch {
    /* ignore invalid Origin */
  }
  return false;
}

async function getUserFromBearer(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const decoded = verifyJwt(token);

  // Enforce session revocation immediately: if the session was logged out
  // (revoked) on any device, reject this token right away instead of waiting
  // for the JWT to expire naturally.
  if (decoded?.jti) {
    const session = await validateSession(decoded.jti);
    if (!session) {
      throw new Error('Session has been logged out. Please sign in again.');
    }
  }

  return decoded;
}

// ---------------------------------------------------------------------
// Public authentication — username + password with bcrypt + JWT
// ---------------------------------------------------------------------

async function readCredentials(req, { requireStrongPassword = false } = {}) {
  const body = await readBody(req);
  const username = normalizeUsername(body.username || body.displayName);
  const password = body.password;
  const displayName = cleanString(body.displayName, 100) || username;

  if (!USERNAME_RE.test(username)) {
    throw new Error('Enter a username or display name to create your account.');
  }
  if (typeof password !== 'string' || !password) {
    throw new Error('Enter your password.');
  }
  if (requireStrongPassword && !validPassword(password)) {
    throw new Error('Password must be at least 10 characters and include upper-case, lower-case, a number, and a symbol.');
  }

  return { username, password, displayName };
}

async function handleSignup(req, res, ip) {
  let credentials;
  try {
    credentials = await readCredentials(req, { requireStrongPassword: true });
  } catch (err) {
    return sendError(res, err, 422);
  }

  try {
    const prisma = getPrisma();

    // Check if username already exists
    const existing = await prisma.user.findUnique({
      where: { username: credentials.username },
    });
    if (existing) {
      return sendError(res, new Error('That username is already taken.'), 409);
    }

    // Create user with hashed password
    const passwordHash = await hashPassword(credentials.password);
    const user = await prisma.user.create({
      data: {
        username: credentials.username,
        displayName: credentials.displayName,
        passwordHash,
        email: usernameToEmail(credentials.username),
      },
    });

    // Create profile and settings
    await prisma.profile.create({
      data: { id: user.id, displayName: credentials.displayName },
    });
    await prisma.settings.create({
      data: { userId: user.id },
    });

    // Log signup
    await auditLog({
      userId: user.id,
      action: 'signup',
      detail: { username: credentials.username },
      ip,
    });

    // Return session
    return sendJson(res, sessionPayload(user, req, res), 201);
  } catch (err) {
    console.error('signup failed:', err.message);
    return sendError(res, new Error('Could not create your account. Please try again.'), 500);
  }
}

async function handleLogin(req, res, ip) {
  let credentials;
  try {
    credentials = await readCredentials(req);
  } catch (err) {
    return sendError(res, err, 422);
  }

  try {
    const prisma = getPrisma();

    const user = await prisma.user.findUnique({
      where: { username: credentials.username },
    });
    if (!user) {
      return sendError(res, new Error('Incorrect username or password.'), 401);
    }

    if (!user.passwordHash) {
      return sendError(res, new Error('This account uses Google sign-in. Continue with Google.'), 401);
    }

    const valid = await verifyPassword(credentials.password, user.passwordHash);
    if (!valid) {
      return sendError(res, new Error('Incorrect username or password.'), 401);
    }

    const payload = sessionPayload(user, req, res);

    // Fire-and-forget audit log — it has its own error handling and
    // should not delay the login response.
    auditLog({
      userId: user.id,
      action: 'login',
      detail: { username: credentials.username },
      ip,
    });

    return sendJson(res, payload);
  } catch (err) {
    console.error('login failed:', err.message);
    return sendError(res, new Error('Could not sign you in. Please try again.'), 500);
  }
}

async function verifyGoogleIdToken(idToken) {
  const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  if (!clientId) {
    throw new Error('Google sign-in is not configured on the server.');
  }
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Missing Google credential.');
  }

  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!res.ok) {
    throw new Error('Google credential could not be verified.');
  }
  const payload = await res.json();
  if (payload.aud !== clientId) {
    throw new Error('Google credential audience mismatch.');
  }
  const verified = payload.email_verified === true || payload.email_verified === 'true';
  if (!verified || !payload.email) {
    throw new Error('Google email is not verified.');
  }
  if (!payload.sub) {
    throw new Error('Invalid Google account.');
  }
  return payload;
}

async function uniqueGoogleUsername(prisma, email, preferredName) {
  const base = normalizeUsername(preferredName || String(email).split('@')[0] || 'trader') || 'trader';
  let candidate = base.slice(0, 28);
  let n = 0;
  while (n < 50) {
    const tryName = n === 0 ? candidate : `${candidate}_${n}`.slice(0, 32);
    if (!USERNAME_RE.test(tryName)) {
      n += 1;
      continue;
    }
    const exists = await prisma.user.findUnique({ where: { username: tryName }, select: { id: true } });
    if (!exists) return tryName;
    n += 1;
  }
  return `g_${Date.now().toString(36)}`.slice(0, 32);
}

async function handleGoogleAuth(req, res, ip) {
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err, 422);
  }

  try {
    const idToken = String(body.id_token || body.credential || '').trim();
    const google = await verifyGoogleIdToken(idToken);
    const prisma = getPrisma();
    const email = String(google.email).trim().toLowerCase();
    const googleId = String(google.sub);
    const displayName = String(google.name || email.split('@')[0] || 'Trader').slice(0, 100);
    const picture = typeof google.picture === 'string' ? google.picture.slice(0, 500) : null;

    let user = await prisma.user.findFirst({
      where: {
        OR: [{ googleId }, { email }],
      },
    });

    if (user) {
      const data = {};
      if (!user.googleId) data.googleId = googleId;
      if (!user.email) data.email = email;
      if (picture && !user.avatarUrl) data.avatarUrl = picture;
      if (Object.keys(data).length) {
        user = await prisma.user.update({ where: { id: user.id }, data });
      }
      if (picture) {
        await prisma.profile.updateMany({
          where: { id: user.id, avatarUrl: null },
          data: { avatarUrl: picture },
        });
      }
      auditLog({ userId: user.id, action: 'login_google', detail: { email }, ip });
      return sendJson(res, sessionPayload(user, req, res));
    }

    const username = await uniqueGoogleUsername(prisma, email, displayName);
    user = await prisma.user.create({
      data: {
        username,
        displayName,
        email,
        googleId,
        avatarUrl: picture,
        passwordHash: null,
      },
    });
    await prisma.profile.create({
      data: { id: user.id, displayName, avatarUrl: picture },
    });
    await prisma.settings.create({
      data: { userId: user.id },
    });
    auditLog({ userId: user.id, action: 'signup_google', detail: { email, username }, ip });
    return sendJson(res, sessionPayload(user, req, res), 201);
  } catch (err) {
    console.error('google auth failed:', err.message);
    const msg = err.message || 'Google sign-in failed.';
    const status = /not configured|Missing Google|could not be verified|audience|not verified|Invalid Google/i.test(msg)
      ? 401
      : 500;
    return sendError(res, new Error(msg), status === 500 ? 500 : 401);
  }
}

// ---------------------------------------------------------------------
// Password reset
// ---------------------------------------------------------------------

function validateNewPasswordStrength(password) {
  if (!password || password.length < 10) {
    return 'New password must be at least 10 characters';
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return 'New password must include upper-case, lower-case, a number, and a symbol';
  }
  return null;
}

async function handleResetPassword(req, res, ip) {
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err, 422);
  }

  const username = normalizeUsername(body.username);
  if (!USERNAME_RE.test(username)) {
    return sendError(res, new Error('Enter a valid username.'), 422);
  }

  try {
    const prisma = getPrisma();
    const user = await prisma.user.findUnique({
      where: { username },
      select: { id: true, username: true, passwordHash: true },
    });

    // Always return success to prevent username enumeration.
    if (!user || !user.passwordHash) {
      return sendJson(res, {
        ok: true,
        message: 'If that account exists, continue with the reset form to set a new password.',
      });
    }

    // Invalidate prior unused tokens for this user.
    await prisma.passwordReset.updateMany({
      where: { userId: user.id, used: false },
      data: { used: true },
    });

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await prisma.passwordReset.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    await auditLog({
      userId: user.id,
      action: 'password_reset_requested',
      detail: { username: user.username },
      ip,
    });

    // Username-based accounts have no outbound email channel yet, so the
    // one-time token is returned for the same-session reset UI (and deep links).
    return sendJson(res, {
      ok: true,
      message: 'Enter your new password to finish resetting this account.',
      resetToken: token,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (err) {
    console.error('password reset failed:', err.message);
    return sendError(res, new Error('Could not initiate password reset. Please try again.'), 500);
  }
}

async function handleResetPasswordConfirm(req, res, ip) {
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err, 422);
  }

  const resetToken = String(body.token || '').trim();
  const newPassword = String(body.new_password || '').trim();
  const confirmPassword = body.confirm_password != null ? String(body.confirm_password).trim() : null;

  if (!resetToken) {
    return sendError(res, new Error('A reset token is required'), 422);
  }
  const strengthError = validateNewPasswordStrength(newPassword);
  if (strengthError) {
    return sendError(res, new Error(strengthError), 422);
  }
  if (confirmPassword != null && confirmPassword !== newPassword) {
    return sendError(res, new Error('Passwords do not match.'), 422);
  }

  try {
    const prisma = getPrisma();
    const tokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');

    const resetRecord = await prisma.passwordReset.findFirst({
      where: {
        tokenHash,
        used: false,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });

    if (!resetRecord) {
      return sendError(res, new Error('Invalid or expired reset token. Request a new password reset.'), 400);
    }

    const newHash = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: resetRecord.userId },
      data: { passwordHash: newHash },
    });

    await prisma.passwordReset.updateMany({
      where: { userId: resetRecord.userId, used: false },
      data: { used: true },
    });

    // Revoke all existing sessions so every device must sign in again.
    await prisma.session.updateMany({
      where: { userId: resetRecord.userId, revoked: false },
      data: { revoked: true },
    });

    await auditLog({
      userId: resetRecord.userId,
      action: 'password_reset',
      detail: { username: resetRecord.user.username },
      ip,
    });

    return sendJson(res, {
      ok: true,
      message: 'Password has been reset. You can now sign in with your new password.',
    });
  } catch (err) {
    console.error('password reset confirm failed:', err.message);
    return sendError(res, new Error('Could not reset password. Please try again.'), 500);
  }
}

// ---------------------------------------------------------------------
// Prisma-based data helpers
// ---------------------------------------------------------------------

/**
 * Fetch ALL deals for a user (optionally filtered), newest first.
 */
async function fetchUserDeals(userId, filters = {}) {
  const prisma = getPrismaOrNull();
  if (!prisma) return [];

  const where = { userId };

  const { from, to, symbol, magic, connectionId } = filters;
  if (connectionId) where.connectionId = connectionId;
  if (symbol) where.symbol = { equals: symbol.toUpperCase(), mode: 'insensitive' };
  if (magic != null) where.magic = magic;
  if (from != null) where.time = { ...where.time, gte: from };
  if (to != null) where.time = { ...where.time, lte: to };

  try {
    const deals = await prisma.deal.findMany({
      where,
      orderBy: { time: 'desc' },
      take: 10000,
      select: buildDealQuerySelect(),
    });
    return (deals || []).map(serializeDeal);
  } catch (err) {
    console.warn('fetchUserDeals failed:', err.message);
    return [];
  }
}

/**
 * Fetch ONE PAGE of deals with exact total count.
 */
async function fetchDealsPage(userId, filters = {}) {
  const prisma = getPrismaOrNull();
  if (!prisma) return { deals: [], total: 0, page: 1, limit: 200 };

  const where = { userId };

  const { from, to, symbol, magic, connectionId } = filters;
  if (connectionId) where.connectionId = connectionId;
  if (symbol) where.symbol = { equals: symbol.toUpperCase(), mode: 'insensitive' };
  if (magic != null) where.magic = magic;
  if (from != null) where.time = { ...where.time, gte: from };
  if (to != null) where.time = { ...where.time, lte: to };

  const page = Math.max(parseInt(filters.page || '1', 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(filters.limit || '200', 10) || 200, 1), 500);

  try {
    const [deals, total] = await Promise.all([
      prisma.deal.findMany({
        where,
        orderBy: { time: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: buildDealQuerySelect(),
      }),
      prisma.deal.count({ where }),
    ]);

    return { deals: (deals || []).map(serializeDeal), total, page, limit };
  } catch (err) {
    console.warn('fetchDealsPage failed:', err.message);
    return { deals: [], total: 0, page, limit };
  }
}

/**
 * Serialize a connection for the API response.
 */
function serializeConnection(c) {
  return {
    id: c.id,
    connection_id: c.connectionId,
    name: c.name,
    key_hint: c.keyHint,
    status: c.status,
    verified: c.verified,
    verified_at: c.verifiedAt,
    account_login: c.accountLogin,
    account_server: c.accountServer,
    account_company: c.accountCompany,
    account_currency: c.accountCurrency,
    account_leverage: c.accountLeverage,
    ea_version: c.eaVersion,
    terminal_version: c.terminalVersion,
    last_heartbeat: c.lastHeartbeat,
    initial_balance: c.initialBalance,
    initial_balance_at: c.initialBalanceAt,
    synced_deals: c.syncedDeals,
    expires_at: c.expiresAt,
    created_at: c.createdAt,
  };
}

function serializeProfile(profile) {
  return {
    id: profile.id,
    display_name: profile.displayName,
    timezone: profile.timezone,
    accent_color: profile.accentColor,
    avatar_url: profile.avatarUrl,
    bio: profile.bio,
    trading_experience: profile.tradingExperience,
    risk_tolerance: profile.riskTolerance,
    updated_at: profile.updatedAt,
  };
}

function serializeSettings(settings) {
  const layout = settings.dashboardLayout && typeof settings.dashboardLayout === 'object'
    ? settings.dashboardLayout
    : {};
  return {
    user_id: settings.userId,
    daily_loss_limit: Number(settings.dailyLossLimit),
    weekly_loss_limit: Number(settings.weeklyLossLimit),
    daily_profit_alert: Number(settings.dailyProfitAlert),
    equity_drop_pct: Number(settings.equityDropPct),
    big_trade_threshold: Number(settings.bigTradeThreshold),
    daily_loss_pct: Number(settings.dailyLossPct),
    margin_warning_pct: Number(settings.marginWarningPct),
    quiet_hours_enabled: settings.quietHoursEnabled,
    quiet_hours_start: settings.quietHoursStart,
    quiet_hours_end: settings.quietHoursEnd,
    notify_email: settings.notifyEmail,
    notify_telegram: settings.notifyTelegram,
    notify_push: settings.notifyPush,
    notify_new_trade: settings.notifyNewTrade,
    notify_closed_trade: settings.notifyClosedTrade,
    notify_tp_sl: settings.notifyTpSl,
    notify_large_loss: settings.notifyLargeLoss,
    notify_daily_loss: settings.notifyDailyLoss,
    notify_drawdown: settings.notifyDrawdown,
    notify_disconnect: settings.notifyDisconnect,
    notify_margin: settings.notifyMargin,
    email: settings.email,
    telegram_chat_id: settings.telegramChatId,
    display_currency: layout.displayCurrency || layout.display_currency || 'USD',
    notify_vibration: layout.notifyVibration !== false,
    high_contrast: Boolean(layout.highContrast),
    reduce_motion: Boolean(layout.reduceMotion),
    trading_target: layout.tradingTarget != null ? String(layout.tradingTarget).slice(0, 120) : null,
  };
}

// ---------------------------------------------------------------------
// Route handlers — dashboard (JWT auth)
// ---------------------------------------------------------------------

async function handleMe(req, res, user) {
  try {
    const prisma = getPrisma();

    const [profile, connections, unreadCount] = await Promise.all([
      prisma.profile.findUnique({ where: { id: user.sub } }),
      prisma.mt5Connection.findMany({
        where: { userId: user.sub },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.notification.count({
        where: { userId: user.sub, read: false },
      }),
    ]);

    const profileData = profile || {
      id: user.sub,
      displayName: user.displayName || user.username?.split('@')[0] || 'Trader',
      timezone: 'UTC',
      accentColor: null,
      updatedAt: null,
    };

    sendJson(res, {
      user: {
        id: user.sub,
        username: user.username,
        display_name: user.displayName,
        email: user.username ? `${user.username}@${USERNAME_EMAIL_DOMAIN}` : null,
        created_at: user.createdAt || null,
        avatar_url: user.avatarUrl,
      },
      profile: serializeProfile(profileData),
      connections: (connections || []).map(serializeConnection),
      unreadNotifications: unreadCount || 0,
    });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleListConnections(req, res, user) {
  try {
    const prisma = getPrisma();
    const connections = await prisma.mt5Connection.findMany({
      where: { userId: user.sub },
      orderBy: { createdAt: 'desc' },
    });
    sendJson(res, { connections: (connections || []).map(serializeConnection) });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleCreateConnection(req, res, user, ip) {
  const prisma = getPrisma();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }

  const validation = validateConnectionPayload(body);
  if (!validation.ok) return sendError(res, new Error(validation.error));

  try {
    const apiKey = generateApiKey();
    const connectionId = generateConnectionId();

    const connection = await prisma.mt5Connection.create({
      data: {
        userId: user.sub,
        connectionId,
        apiKeyHash: hashApiKey(apiKey),
        keyHint: keyHint(apiKey),
        name: validation.connection.name,
        ipAddress: ip || null,
      },
    });

    await auditLog({
      userId: user.sub,
      action: 'connection_created',
      detail: { connection_id: connectionId, name: validation.connection.name },
      ip,
    });

    sendJson(res, {
      connection: serializeConnection(connection),
      apiKey,
    }, 201);
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleRotateKey(req, res, user, ip, connectionId) {
  try {
    const prisma = getPrisma();
    const existing = await prisma.mt5Connection.findFirst({
      where: { id: connectionId, userId: user.sub },
    });
    if (!existing) return sendError(res, new Error('Connection not found'), 404);

    const apiKey = generateApiKey();
    const updated = await prisma.mt5Connection.update({
      where: { id: connectionId },
      data: {
        apiKeyHash: hashApiKey(apiKey),
        keyHint: keyHint(apiKey),
        status: 'active',
      },
    });

    await auditLog({
      userId: user.sub,
      action: 'key_rotated',
      detail: { connection_id: existing.connectionId },
      ip,
    });

    sendJson(res, { connection: serializeConnection(updated), apiKey });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleUpdateConnection(req, res, user, connectionId) {
  const prisma = getPrisma();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }

  try {
    const allowed = {};
    if (body.name !== undefined) allowed.name = String(body.name).slice(0, 100).trim() || 'MT5 Terminal';
    if (body.status !== undefined) {
      const s = String(body.status);
      if (!['active', 'disabled', 'revoked'].includes(s)) {
        return sendError(res, new Error('Invalid status'));
      }
      allowed.status = s;
    }

    const updated = await prisma.mt5Connection.updateMany({
      where: { id: connectionId, userId: user.sub },
      data: allowed,
    });

    if (updated.count === 0) return sendError(res, new Error('Connection not found'), 404);

    const connection = await prisma.mt5Connection.findUnique({ where: { id: connectionId } });

    if (allowed.status === 'revoked') {
      await auditLog({
        userId: user.sub,
        action: 'connection_revoked',
        detail: { connection_id: connection.connectionId },
      });
    }

    sendJson(res, { connection: serializeConnection(connection) });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleDeleteConnection(req, res, user, connectionId) {
  try {
    const prisma = getPrisma();
    const existing = await prisma.mt5Connection.findFirst({
      where: { id: connectionId, userId: user.sub },
    });
    if (!existing) return sendError(res, new Error('Connection not found'), 404);

    await prisma.mt5Connection.delete({ where: { id: connectionId } });

    await auditLog({
      userId: user.sub,
      action: 'connection_deleted',
      detail: { connection_id: existing.connectionId },
    });
    sendJson(res, { ok: true });
  } catch (err) {
    sendError(res, err, 500);
  }
}

// --- Dashboard analytics (JWT auth) ---

async function handleDeals(req, res, user) {
  try {
    const from = toIntOrNull(req.query.from);
    const to = toIntOrNull(req.query.to);
    const symbol = req.query.symbol || null;
    const magic = toIntOrNull(req.query.magic);
    const connectionId = req.query.connectionId || null;
    const page = req.query.page || req.query.limit ? req.query : null;
    if (page) {
      const { deals, total, page: p, limit } = await fetchDealsPage(user.sub, {
        from, to, symbol, magic, connectionId,
        page: req.query.page, limit: req.query.limit,
      });
      res.setHeader('X-Total-Count', String(total));
      res.setHeader('X-Page', String(p));
      res.setHeader('X-Limit', String(limit));
      return sendJson(res, deals);
    }
    const deals = await fetchUserDeals(user.sub, { from, to, symbol, magic, connectionId });
    sendJson(res, deals);
  } catch (err) {
    sendError(res, err, 500);
  }
}

/** Convert a JSON deal id to a safe BigInt, or null for invalid values. */
function toDealIdBigInt(value) {
  try {
    const n = BigInt(value);
    return n;
  } catch {
    return null;
  }
}

async function handleMarkDealsRead(req, res, user) {
  const prisma = getPrisma();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }

  try {
    const where = { userId: user.sub };
    if (Array.isArray(body.ids) && body.ids.length) {
      const ids = body.ids.map(toDealIdBigInt).filter((n) => n !== null);
      where.id = { in: ids };
    }

    // Persist the read state so it survives reloads / polling.
    const result = await prisma.deal.updateMany({
      where: { ...where, read: false },
      data: { read: true },
    });

    await auditLog({
      userId: user.sub,
      action: 'deals_marked_read',
      detail: { count: result.count, ids: body.ids || null },
    });

    sendJson(res, { ok: true, count: result.count });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleDeleteDeals(req, res, user) {
  const prisma = getPrisma();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }

  try {
    const where = { userId: user.sub };
    if (Array.isArray(body.ids) && body.ids.length) {
      const ids = body.ids.map(toDealIdBigInt).filter((n) => n !== null);
      where.id = { in: ids };
    }

    const result = await prisma.deal.deleteMany({ where });

    await auditLog({
      userId: user.sub,
      action: 'deals_deleted',
      detail: { count: result.count, ids: body.ids || null },
    });

    sendJson(res, { ok: true, count: result.count });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleUpdateDealComment(req, res, user) {
  const prisma = getPrisma();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }

  try {
    const id = toDealIdBigInt(body.id);
    if (id === null) return sendError(res, new Error('Missing or invalid deal id'));
    if (typeof body.comment !== 'string' || body.comment.length > 500) {
      return sendError(res, new Error('Comment must be a string under 500 characters'));
    }

    const comment = cleanString(body.comment) || '';
    const result = await prisma.deal.updateMany({
      where: { id, userId: user.sub },
      data: { comment },
    });

    if (result.count === 0) {
      return sendError(res, new Error('Deal not found'), 404);
    }

    await auditLog({
      userId: user.sub,
      action: 'deal_comment_updated',
      detail: { id: body.id },
    });

    sendJson(res, { ok: true, comment });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleSummary(req, res, user) {
  try {
    const from = toIntOrNull(req.query.from) ?? 0;
    const to = toIntOrNull(req.query.to) ?? Math.floor(Date.now() / 1000);
    const symbol = req.query.symbol || null;
    const magic = toIntOrNull(req.query.magic);
    const connectionId = req.query.connectionId || null;
    const deals = await fetchUserDeals(user.sub, { from, to, symbol, magic, connectionId });
    const filtered = applyDealFilters(deals, { from, to, symbol, magic });
    const trades = buildTrades(filtered);

    const prisma = getPrismaOrNull();
    let floatingPl = 0;
    if (prisma) {
      const connections = await prisma.mt5Connection.findMany({
        where: { userId: user.sub },
      });
      const connectionIds = (connections || []).map((c) => c.connectionId);
      if (connectionIds.length) {
        const heartbeats = await prisma.heartbeat.findMany({
          where: { userId: user.sub, connectionId: { in: connectionIds } },
          orderBy: { time: 'desc' },
          take: connectionIds.length,
        });
        const byConnection = new Map();
        for (const hb of heartbeats) {
          if (!byConnection.has(hb.connectionId)) byConnection.set(hb.connectionId, hb);
        }
        for (const hb of byConnection.values()) {
          floatingPl += Number(hb.floatingPl || 0);
        }
      }
    }

    sendJson(res, buildSummary(trades, floatingPl));
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleAdvancedStats(req, res, user) {
  try {
    const from = toIntOrNull(req.query.from) ?? 0;
    const to = toIntOrNull(req.query.to) ?? Math.floor(Date.now() / 1000);
    const symbol = req.query.symbol || null;
    const magic = toIntOrNull(req.query.magic);
    const connectionId = req.query.connectionId || null;
    const deals = await fetchUserDeals(user.sub, { from, to, symbol, magic, connectionId });
    const filtered = applyDealFilters(deals, { from, to, symbol, magic });
    const trades = buildTrades(filtered);
    sendJson(res, buildAdvancedStats(trades));
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleTimeAnalysis(req, res, user) {
  try {
    const from = toIntOrNull(req.query.from) ?? 0;
    const to = toIntOrNull(req.query.to) ?? Math.floor(Date.now() / 1000);
    const symbol = req.query.symbol || null;
    const magic = toIntOrNull(req.query.magic);
    const connectionId = req.query.connectionId || null;
    const deals = await fetchUserDeals(user.sub, { from, to, symbol, magic, connectionId });
    const filtered = applyDealFilters(deals, { from, to, symbol, magic });
    const trades = buildTrades(filtered);
    sendJson(res, buildTimeAnalysis(trades));
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleSymbolAnalysis(req, res, user) {
  try {
    const from = toIntOrNull(req.query.from) ?? 0;
    const to = toIntOrNull(req.query.to) ?? Math.floor(Date.now() / 1000);
    const symbol = req.query.symbol || null;
    const magic = toIntOrNull(req.query.magic);
    const connectionId = req.query.connectionId || null;
    const deals = await fetchUserDeals(user.sub, { from, to, symbol, magic, connectionId });
    const filtered = applyDealFilters(deals, { from, to, symbol, magic });
    const trades = buildTrades(filtered);
    sendJson(res, buildSymbolAnalysis(trades));
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleRiskMetrics(req, res, user) {
  try {
    const from = toIntOrNull(req.query.from) ?? 0;
    const to = toIntOrNull(req.query.to) ?? Math.floor(Date.now() / 1000);
    const symbol = req.query.symbol || null;
    const magic = toIntOrNull(req.query.magic);
    const connectionId = req.query.connectionId || null;
    const deals = await fetchUserDeals(user.sub, { from, to, symbol, magic, connectionId });
    const filtered = applyDealFilters(deals, { from, to, symbol, magic });
    const trades = buildTrades(filtered);

    const closingEntries = new Set(['OUT', 'OUT_BY']);
    const openingEntries = new Set(['IN', 'INOUT']);
    const positionState = new Map();
    for (const d of deals) {
      if (d.position_id == null) continue;
      if (!positionState.has(d.position_id)) {
        positionState.set(d.position_id, { hasOpening: false, hasClosing: false });
      }
      const state = positionState.get(d.position_id);
      if (openingEntries.has(d.entry)) state.hasOpening = true;
      if (closingEntries.has(d.entry)) state.hasClosing = true;
    }
    const openPositions = [...positionState.values()].filter(
      (s) => s.hasOpening && !s.hasClosing
    ).length;

    sendJson(res, buildRiskMetrics(trades, openPositions));
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleLiveStatus(req, res, user) {
  try {
    const prisma = getPrisma();
    const connections = await prisma.mt5Connection.findMany({
      where: { userId: user.sub },
    });

    const now = Math.floor(Date.now() / 1000);
    const list = (connections || []).map((c) => {
      const lastHeartbeat = c.lastHeartbeat
        ? Math.floor(new Date(c.lastHeartbeat).getTime() / 1000)
        : null;
      return {
        connection_id: c.connectionId,
        name: c.name,
        connected: Boolean(lastHeartbeat && now - lastHeartbeat < 90),
        lastHeartbeat,
        verified: c.verified,
        account_login: c.accountLogin,
        account_server: c.accountServer,
        account_currency: c.accountCurrency,
        ea_version: c.eaVersion,
        terminal_version: c.terminalVersion,
        synced_deals: Number(c.syncedDeals),
      };
    });

    sendJson(res, {
      serverTime: now,
      connections: list,
      connected: list.some((c) => c.connected),
    });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleAccountInfo(req, res, user) {
  try {
    const prisma = getPrismaOrNull();
    const connections = prisma
      ? await prisma.mt5Connection.findMany({
          where: { userId: user.sub },
        })
      : [];
    const deals = await fetchUserDeals(user.sub, {});
    const closingEntries = new Set(['OUT', 'OUT_BY']);
    const openingEntries = new Set(['IN', 'INOUT']);
    const positionState = new Map();
    for (const d of deals) {
      if (d.position_id == null) continue;
      if (!positionState.has(d.position_id)) {
        positionState.set(d.position_id, { hasOpening: false, hasClosing: false });
      }
      const state = positionState.get(d.position_id);
      if (openingEntries.has(d.entry)) state.hasOpening = true;
      if (closingEntries.has(d.entry)) state.hasClosing = true;
    }
    const openPositions = [...positionState.values()].filter(
      (s) => s.hasOpening && !s.hasClosing
    ).length;
    const pendingOrders = deals.filter((d) => d.type === 'PENDING');

    // Fetch the most recent heartbeat for each connection to get real
    // account balance / equity / margin reported by the MT5 expert.
    const connectionIds = (connections || []).map((c) => c.connectionId);
    const heartbeats = prisma && connectionIds.length
      ? await prisma.heartbeat.findMany({
          where: { userId: user.sub, connectionId: { in: connectionIds } },
          orderBy: { time: 'desc' },
          take: connectionIds.length,
        })
      : [];

    const byConnection = new Map();
    for (const hb of heartbeats) {
      if (!byConnection.has(hb.connectionId)) byConnection.set(hb.connectionId, hb);
    }

    const totalOpenPositions = (connections || []).reduce((sum, c) => {
      const hb = byConnection.get(c.connectionId);
      return sum + (hb?.openPositions || 0);
    }, 0);

    sendJson(res, {
      connections: (connections || []).map((c) => {
        const latestHeartbeat = byConnection.get(c.connectionId);
        const lastUpdate = latestHeartbeat ? Number(latestHeartbeat.time) : null;
        const balance = latestHeartbeat?.balance ?? null;
        const equity = latestHeartbeat?.equity ?? null;
        const heartbeatFloatingPl = latestHeartbeat?.floatingPl ?? null;
        const floatingPl = (heartbeatFloatingPl === null || heartbeatFloatingPl === 0)
          && balance !== null && equity !== null
          ? Math.round((equity - balance) * 100) / 100
          : heartbeatFloatingPl;
        return {
          connection_id: c.connectionId,
          name: c.name,
          verified: c.verified,
          account_login: c.accountLogin,
          account_server: c.accountServer,
          account_company: c.accountCompany,
          account_currency: c.accountCurrency,
          account_leverage: c.accountLeverage,
          balance,
          equity,
          margin: latestHeartbeat?.margin ?? null,
          marginFree: latestHeartbeat?.marginFree ?? null,
          marginLevel: latestHeartbeat?.marginLevel ?? null,
          floatingPl,
          initialBalance: c.initialBalance ?? null,
          initialBalanceAt: c.initialBalanceAt ? Math.floor(new Date(c.initialBalanceAt).getTime() / 1000) : null,
          positions: Array.isArray(latestHeartbeat?.positions) ? latestHeartbeat.positions : [],
          lastUpdate,
        };
      }),
      // A heartbeat is the live source of truth, but retain the deal-history
      // count while an older EA heartbeat reports zero or is still catching up.
      openPositions: Math.max(totalOpenPositions, openPositions.length),
      pendingOrders: pendingOrders.length,
      lastUpdate: Math.floor(Date.now() / 1000),
    });
  } catch (err) {
    sendError(res, err, 500);
  }
}

// --- Public share (read-only) ---

function generateShareToken() {
  return 'share_' + require('crypto').randomBytes(24).toString('hex');
}

async function handleCreateShare(req, res, user) {
  try {
    const prisma = getPrisma();
    const token = generateShareToken();
    const updated = await prisma.user.update({
      where: { id: user.sub },
      data: {
        shareToken: token,
        shareEnabled: true,
        shareCreatedAt: new Date(),
      },
    });
    await auditLog({ userId: user.sub, action: 'share_created', detail: { token } });
    sendJson(res, { shareToken: updated.shareToken, shareEnabled: updated.shareEnabled });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleRevokeShare(req, res, user) {
  try {
    const prisma = getPrisma();
    const updated = await prisma.user.update({
      where: { id: user.sub },
      data: {
        shareToken: null,
        shareEnabled: false,
        shareCreatedAt: null,
      },
    });
    await auditLog({ userId: user.sub, action: 'share_revoked' });
    sendJson(res, { shareToken: null, shareEnabled: false });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleGetShare(req, res, user) {
  try {
    const prisma = getPrisma();
    const u = await prisma.user.findUnique({ where: { id: user.sub } });
    sendJson(res, { shareToken: u?.shareToken || null, shareEnabled: u?.shareEnabled || false });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handlePublicSummary(req, res, token) {
  try {
    const prisma = getPrisma();
    const user = await prisma.user.findUnique({ where: { shareToken: token } });
    if (!user || !user.shareEnabled) {
      return sendError(res, new Error('Share link not found or has been revoked'), 404);
    }

    const deals = await fetchUserDeals(user.id, {});
    const filtered = applyDealFilters(deals, { from: 0, to: Math.floor(Date.now() / 1000) });
    const trades = buildTrades(filtered);
    const summary = buildSummary(trades);

    sendJson(res, {
      trader: user.displayName,
      summary,
    });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handlePublicDeals(req, res, token) {
  try {
    const prisma = getPrisma();
    const user = await prisma.user.findUnique({ where: { shareToken: token } });
    if (!user || !user.shareEnabled) {
      return sendError(res, new Error('Share link not found or has been revoked'), 404);
    }

    const page = Math.max(parseInt(req.query.page || '1', 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit || '50', 10) || 50, 1), 200);

    const [deals, total] = await Promise.all([
      prisma.deal.findMany({
        where: { userId: user.id },
        orderBy: { time: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: buildDealQuerySelect(),
      }),
      prisma.deal.count({ where: { userId: user.id } }),
    ]);

    res.setHeader('X-Total-Count', String(total || 0));
    res.setHeader('X-Page', String(page));
    res.setHeader('X-Limit', String(limit));
    sendJson(res, (deals || []).map(serializeDeal));
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleExportCsv(req, res, user) {
  try {
    const from = toIntOrNull(req.query.from);
    const to = toIntOrNull(req.query.to);
    const symbol = req.query.symbol || null;
    const magic = toIntOrNull(req.query.magic);
    const connectionId = req.query.connectionId || null;
    const deals = await fetchUserDeals(user.sub, { from, to, symbol, magic, connectionId });

    const cols = ['ticket', 'time', 'symbol', 'type', 'entry', 'volume', 'price', 'profit', 'swap', 'commission', 'reason', 'comment', 'magic', 'position_id'];
    const lines = [cols.join(',')];
    for (const r of deals) {
      lines.push(
        cols
          .map((c) => {
            let v = r[c] === undefined ? r[c === 'position_id' ? 'positionId' : c] : r[c];
            if (v === null || v === undefined) v = '';
            v = String(v).replace(/"/g, '""');
            return /[,"\n]/.test(v) ? `"${v}"` : v;
          })
          .join(',')
      );
    }

    await auditLog({ userId: user.sub, action: 'export', detail: { from, to, symbol, magic } });
    const body = Buffer.from(lines.join('\n'));
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="tradelog_export.csv"');
    res.setHeader('Cache-Control', 'no-store');
    res.end(body);
  } catch (err) {
    sendError(res, err, 500);
  }
}

// --- Notifications (JWT auth) ---

async function handleListNotifications(req, res, user) {
  try {
    const prisma = getPrisma();
    const page = Math.max(parseInt(req.query.page || '1', 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit || '50', 10) || 50, 1), 200);

    const [notifications, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: user.sub },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.notification.count({ where: { userId: user.sub } }),
      prisma.notification.count({ where: { userId: user.sub, read: false } }),
    ]);

    res.setHeader('X-Total-Count', String(total || 0));
    res.setHeader('X-Page', String(page));
    res.setHeader('X-Limit', String(limit));
    sendJson(res, { notifications: notifications || [], unreadCount: unreadCount || 0 });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleMarkNotificationsRead(req, res, user) {
  const prisma = getPrisma();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }

  try {
    const where = { userId: user.sub };
    if (Array.isArray(body.ids) && body.ids.length) {
      where.id = { in: body.ids };
    }

    await prisma.notification.updateMany({
      where,
      data: { read: true },
    });
    sendJson(res, { ok: true });
  } catch (err) {
    sendError(res, err, 500);
  }
}

// --- Settings & profile (JWT auth) ---

async function handleGetSettings(req, res, user) {
  try {
    const prisma = getPrisma();
    const settings = await prisma.settings.findUnique({
      where: { userId: user.sub },
    });
    sendJson(res, { settings: settings ? serializeSettings(settings) : null });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleUpdateSettings(req, res, user) {
  const prisma = getPrisma();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }
  const validation = validateSettingsPayload(body);
  if (!validation.ok) return sendError(res, new Error(validation.error));

  // Map camelCase fields from frontend to snake_case database
  const data = {};
  const fieldMap = {
    daily_loss_limit: 'dailyLossLimit',
    weekly_loss_limit: 'weeklyLossLimit',
    daily_profit_alert: 'dailyProfitAlert',
    equity_drop_pct: 'equityDropPct',
    big_trade_threshold: 'bigTradeThreshold',
    daily_loss_pct: 'dailyLossPct',
    margin_warning_pct: 'marginWarningPct',
    quiet_hours_enabled: 'quietHoursEnabled',
    quiet_hours_start: 'quietHoursStart',
    quiet_hours_end: 'quietHoursEnd',
    notify_email: 'notifyEmail',
    notify_telegram: 'notifyTelegram',
    notify_push: 'notifyPush',
    notify_new_trade: 'notifyNewTrade',
    notify_closed_trade: 'notifyClosedTrade',
    notify_tp_sl: 'notifyTpSl',
    notify_large_loss: 'notifyLargeLoss',
    notify_daily_loss: 'notifyDailyLoss',
    notify_drawdown: 'notifyDrawdown',
    notify_disconnect: 'notifyDisconnect',
    notify_margin: 'notifyMargin',
    notify_goal_completed: 'notifyGoalCompleted',
    email: 'email',
    telegram_chat_id: 'telegramChatId',
    telegram_bot_token: 'telegramBotToken',
    pushbullet_api_key: 'pushbulletApiKey',
  };

  for (const [snake, camel] of Object.entries(fieldMap)) {
    if (body[snake] !== undefined) {
      data[camel] = body[snake];
    }
  }

  const prefKeys = ['display_currency', 'notify_vibration', 'high_contrast', 'reduce_motion', 'trading_target'];
  if (prefKeys.some((k) => body[k] !== undefined) || body.dashboard_layout !== undefined) {
    const existing = await prisma.settings.findUnique({ where: { userId: user.sub } });
    const layout = {
      ...((existing?.dashboardLayout && typeof existing.dashboardLayout === 'object') ? existing.dashboardLayout : {}),
      ...((body.dashboard_layout && typeof body.dashboard_layout === 'object') ? body.dashboard_layout : {}),
    };
    if (body.display_currency !== undefined) layout.displayCurrency = String(body.display_currency).toUpperCase().slice(0, 8);
    if (body.notify_vibration !== undefined) layout.notifyVibration = Boolean(body.notify_vibration);
    if (body.high_contrast !== undefined) layout.highContrast = Boolean(body.high_contrast);
    if (body.reduce_motion !== undefined) layout.reduceMotion = Boolean(body.reduce_motion);
    if (body.trading_target !== undefined) {
      const t = String(body.trading_target || '').trim().slice(0, 120);
      layout.tradingTarget = t || null;
    }
    data.dashboardLayout = layout;
  }

  try {
    const settings = await prisma.settings.upsert({
      where: { userId: user.sub },
      create: { userId: user.sub, ...data },
      update: data,
    });

    sendJson(res, { settings: serializeSettings(settings) });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleUpdateProfile(req, res, user) {
  const prisma = getPrisma();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }

  const data = {};
  if (body.display_name !== undefined) data.displayName = String(body.display_name).slice(0, 100).trim() || 'Trader';
  if (body.timezone !== undefined) data.timezone = String(body.timezone).slice(0, 64).trim() || 'UTC';
  if (body.accent_color !== undefined) data.accentColor = String(body.accent_color).slice(0, 32).trim() || null;
  if (body.bio !== undefined) data.bio = String(body.bio).slice(0, 500).trim() || null;
  if (body.trading_experience !== undefined) data.tradingExperience = String(body.trading_experience).slice(0, 32).trim() || null;
  if (body.risk_tolerance !== undefined) data.riskTolerance = String(body.risk_tolerance).slice(0, 32).trim() || null;

  try {
    const profile = await prisma.profile.upsert({
      where: { id: user.sub },
      create: { id: user.sub, displayName: data.displayName || 'Trader', ...data },
      update: data,
    });

    if (data.displayName) {
      await prisma.user.update({
        where: { id: user.sub },
        data: { displayName: data.displayName },
      });
    }

    sendJson(res, { profile: serializeProfile(profile) });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleChangePassword(req, res, user) {
  const prisma = getPrisma();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err, 422);
  }

  const currentPassword = String(body.current_password || '').trim();
  const newPassword = String(body.new_password || '').trim();
  const confirmPassword = body.confirm_password != null ? String(body.confirm_password).trim() : null;

  if (!currentPassword || !newPassword) {
    return sendError(res, new Error('Current password and new password are required'), 422);
  }

  const strengthError = validateNewPasswordStrength(newPassword);
  if (strengthError) {
    return sendError(res, new Error(strengthError), 422);
  }
  if (confirmPassword != null && confirmPassword !== newPassword) {
    return sendError(res, new Error('Passwords do not match.'), 422);
  }
  if (currentPassword === newPassword) {
    return sendError(res, new Error('New password must be different from your current password.'), 422);
  }

  try {
    const account = await prisma.user.findUnique({
      where: { id: user.sub },
      select: { passwordHash: true },
    });
    if (!account) {
      return sendError(res, new Error('Account not found'), 404);
    }
    if (!account.passwordHash) {
      return sendError(res, new Error('This Google account has no password. Set one after linking, or keep using Google.'), 400);
    }

    const valid = await verifyPassword(currentPassword, account.passwordHash);
    if (!valid) {
      return sendError(res, new Error('Current password is incorrect'), 401);
    }

    const newHash = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: user.sub },
      data: { passwordHash: newHash },
    });

    // Keep the current session; revoke every other device.
    if (user.jti) {
      await prisma.session.updateMany({
        where: { userId: user.sub, revoked: false, NOT: { tokenJti: user.jti } },
        data: { revoked: true },
      });
    }

    await auditLog({ userId: user.sub, action: 'password_changed', ip: clientIp(req) });
    sendJson(res, { ok: true, message: 'Password updated.' });
  } catch (err) {
    sendError(res, err, 500);
  }
}

function parseMultipartFile(buffer, boundary) {
  const delim = Buffer.from(`\r\n--${boundary}`);
  const startDelim = Buffer.from(`--${boundary}`);
  let start = buffer.indexOf(startDelim);
  if (start === -1) return null;
  start += startDelim.length;

  while (start < buffer.length) {
    if (buffer[start] === 45 && buffer[start + 1] === 45) break;
    if (buffer[start] === 13 && buffer[start + 1] === 10) start += 2;

    const next = buffer.indexOf(delim, start);
    const end = next === -1 ? buffer.length : next;
    const part = buffer.subarray(start, end);
    const headerSep = Buffer.from('\r\n\r\n');
    const sepIdx = part.indexOf(headerSep);
    if (sepIdx !== -1) {
      const headers = part.subarray(0, sepIdx).toString('utf8');
      let body = part.subarray(sepIdx + 4);
      if (body.length >= 2 && body[body.length - 2] === 13 && body[body.length - 1] === 10) {
        body = body.subarray(0, body.length - 2);
      }
      const nameMatch = headers.match(/name="([^"]+)"/i);
      if (nameMatch && nameMatch[1] === 'file') {
        const fnameMatch = headers.match(/filename="([^"]*)"/i);
        const mimeMatch = headers.match(/Content-Type:\s*([^\r\n]+)/i);
        return {
          buffer: Buffer.from(body),
          filename: fnameMatch?.[1] || 'avatar.png',
          mime: (mimeMatch?.[1] || '').trim().toLowerCase(),
        };
      }
    }
    if (next === -1) break;
    start = next + delim.length;
  }
  return null;
}

async function handleUploadAvatar(req, res, user) {
  const prisma = getPrisma();

  if (!req.headers['content-type']?.startsWith('multipart/form-data')) {
    return sendError(res, new Error('Expected multipart/form-data'), 422);
  }

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const buffer = Buffer.concat(chunks);

  const contentType = req.headers['content-type'] || '';
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^\s;]+))/);
  if (!match) {
    return sendError(res, new Error('Missing multipart boundary'), 422);
  }
  const boundary = match[1] || match[2];
  const parsed = parseMultipartFile(buffer, boundary);

  if (!parsed?.buffer?.length) {
    return sendError(res, new Error('No file uploaded'), 422);
  }

  const fileBuffer = parsed.buffer;
  if (fileBuffer.length > 2 * 1024 * 1024) {
    return sendError(res, new Error('File must be under 2MB'), 422);
  }

  const filename = parsed.filename || 'avatar.png';
  const ext = filename.split('.').pop()?.toLowerCase() || 'png';
  const mimeFromExt = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
  };
  if (!mimeFromExt[ext] && !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(parsed.mime)) {
    return sendError(res, new Error('Unsupported image format. Use PNG, JPG, WEBP or GIF'), 422);
  }
  const mime = mimeFromExt[ext] || parsed.mime || 'image/png';

  try {
    // Data-URL storage works on read-only hosts (Vercel). File write is best-effort for local.
    let avatarUrl = `data:${mime};base64,${fileBuffer.toString('base64')}`;
    try {
      const storedPath = `/avatars/${user.sub}-${Date.now()}.${ext}`;
      const fullPath = `${process.cwd()}/public${storedPath}`;
      const dir = require('path').dirname(fullPath);
      require('fs').mkdirSync(dir, { recursive: true });
      require('fs').writeFileSync(fullPath, fileBuffer);
      if (!process.env.VERCEL) avatarUrl = storedPath;
    } catch (fsErr) {
      console.warn('avatar filesystem write skipped:', fsErr.message);
    }

    await prisma.profile.upsert({
      where: { id: user.sub },
      create: { id: user.sub, displayName: user.username || 'Trader', avatarUrl },
      update: { avatarUrl },
    });
    await prisma.user.update({
      where: { id: user.sub },
      data: { avatarUrl },
    });

    await auditLog({ userId: user.sub, action: 'avatar_uploaded', detail: { stored: avatarUrl.startsWith('data:') ? 'data-url' : 'file' }, ip: clientIp(req) });
    sendJson(res, { avatarUrl });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleDeleteAvatar(req, res, user) {
  const prisma = getPrisma();
  try {
    const profile = await prisma.profile.findUnique({
      where: { id: user.sub },
      select: { avatarUrl: true },
    });

    if (profile?.avatarUrl) {
      const fullPath = `${process.cwd()}/public${profile.avatarUrl}`;
      try { require('fs').unlinkSync(fullPath); } catch {}
    }

    await prisma.profile.update({
      where: { id: user.sub },
      data: { avatarUrl: null },
    });
    await prisma.user.update({
      where: { id: user.sub },
      data: { avatarUrl: null },
    });

    await auditLog({ userId: user.sub, action: 'avatar_deleted', ip: clientIp(req) });
    sendJson(res, { ok: true });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleListSessions(req, res, user) {
  const prisma = getPrisma();
  try {
    const sessions = await prisma.session.findMany({
      where: { userId: user.sub, revoked: false },
      orderBy: { createdAt: 'asc' },
    });

    const auth = req.headers.authorization || '';
    const currentToken = auth.startsWith('Bearer ') ? auth.slice(7) : null;
    let currentJti = null;
    try {
      const decoded = require('jsonwebtoken').verify(currentToken, require('../lib/auth').JWT_SECRET());
      currentJti = decoded?.jti;
    } catch {}

    const account = await prisma.user.findUnique({
      where: { id: user.sub },
      select: { username: true, displayName: true, avatarUrl: true },
    });

    const items = sessions.map((s) => ({
      id: s.id,
      jti: s.tokenJti,
      ip: s.ipAddress,
      userAgent: s.userAgent,
      device_name: s.deviceName || parseDeviceName(s.userAgent),
      location: s.location || resolveRequestLocation(req) || 'Unknown location',
      is_original: Boolean(s.isOriginal),
      confirmed: s.confirmed !== false,
      scan_count: Number(s.scanCount || 0),
      username: account?.username || user.username,
      display_name: account?.displayName || user.displayName,
      avatar_url: account?.avatarUrl || null,
      created_at: s.createdAt,
      last_seen_at: s.lastSeenAt,
      expires_at: s.expiresAt,
      current: s.tokenJti === currentJti,
    }));

    sendJson(res, { sessions: items, count: items.length });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleConfirmSession(req, res, user, sessionId) {
  const prisma = getPrisma();
  try {
    const session = await prisma.session.findFirst({ where: { id: sessionId, userId: user.sub, revoked: false } });
    if (!session) return sendError(res, new Error('Session not found'), 404);
    await prisma.session.update({ where: { id: session.id }, data: { confirmed: true } });
    sendJson(res, { ok: true });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleMarkOriginalSession(req, res, user, sessionId) {
  const prisma = getPrisma();
  try {
    const session = await prisma.session.findFirst({ where: { id: sessionId, userId: user.sub, revoked: false } });
    if (!session) return sendError(res, new Error('Session not found'), 404);
    await prisma.session.updateMany({ where: { userId: user.sub }, data: { isOriginal: false } });
    await prisma.session.update({ where: { id: session.id }, data: { isOriginal: true, confirmed: true } });
    sendJson(res, { ok: true });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleDeleteSession(req, res, user, sessionId) {
  const prisma = getPrisma();
  try {
    const session = await prisma.session.findFirst({
      where: { id: sessionId, userId: user.sub },
    });
    if (!session) {
      return sendError(res, new Error('Session not found'), 404);
    }

    await prisma.session.update({
      where: { id: session.id },
      data: { revoked: true },
    });

    await auditLog({ userId: user.sub, action: 'session_revoked', detail: { session_id: session.id }, ip: clientIp(req) });
    sendJson(res, { ok: true });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleDeleteAllSessions(req, res, user) {
  const prisma = getPrisma();
  try {
    const auth = req.headers.authorization || '';
    const currentToken = auth.startsWith('Bearer ') ? auth.slice(7) : null;
    let currentJti = null;
    try {
      const decoded = require('jsonwebtoken').verify(currentToken, require('../lib/auth').JWT_SECRET());
      currentJti = decoded?.jti;
    } catch {}

    const currentSession = await prisma.session.findFirst({
      where: { userId: user.sub, tokenJti: currentJti },
    });

    await prisma.session.updateMany({
      where: {
        userId: user.sub,
        revoked: false,
        ...(currentSession ? { id: { not: currentSession.id } } : {}),
      },
      data: { revoked: true },
    });

    await auditLog({ userId: user.sub, action: 'all_sessions_revoked', ip: clientIp(req) });
    sendJson(res, { ok: true });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleDeleteAccount(req, res, user) {
  const prisma = getPrisma();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err, 422);
  }

  const password = String(body.password || '').trim();
  const reason = String(body.reason || '').slice(0, 500).trim();

  if (!password) {
    return sendError(res, new Error('Password is required to delete your account'), 422);
  }

  try {
    const account = await prisma.user.findUnique({
      where: { id: user.sub },
      select: { passwordHash: true },
    });
    if (!account) {
      return sendError(res, new Error('Account not found'), 404);
    }

    if (account.passwordHash) {
      const valid = await verifyPassword(password, account.passwordHash);
      if (!valid) {
        return sendError(res, new Error('Incorrect password'), 401);
      }
    } else if (password !== 'DELETE' && password.toLowerCase() !== 'delete') {
      // Google-only accounts confirm deletion by typing DELETE
      return sendError(res, new Error('Type DELETE to confirm account deletion for Google sign-in accounts.'), 401);
    }

    await prisma.user.delete({
      where: { id: user.sub },
    });

    await auditLog({ userId: user.sub, action: 'account_deleted', detail: { reason: reason || null }, ip: clientIp(req) });
    sendJson(res, { ok: true });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleMt5Deal(req, res) {
  const connectionId = req.headers['x-connection-id'] || req.headers['x_connection_id'];
  const apiKey = req.headers['x-api-key'] || req.headers['x_api_key'];
  const ip = clientIp(req);

  let auth;
  try {
    auth = await authenticateConnection({ connectionId, apiKey, ip });
  } catch (err) {
    return sendError(res, err, 401);
  }

  let body;
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }

  const validation = validateDealPayload(body);
  if (!validation.ok) return sendError(res, new Error(validation.error), 422);

  const prisma = getPrisma();

  // The validator returns snake_case keys (order_id, position_id), but the
  // Prisma Deal model uses camelCase (orderId, positionId). Map them to the
  // camelCase fields and drop the snake_case keys so Prisma can persist the row.
  const dealData = {
    ...validation.deal,
    orderId: validation.deal.order_id,
    positionId: validation.deal.position_id,
  };
  delete dealData.order_id;
  delete dealData.position_id;

  try {
    await prisma.deal.create({
      data: {
        userId: auth.user.id,
        connectionId: auth.connection.connectionId,
        ...dealData,
      },
    });
  } catch (err) {
    // Unique violation (connection_id, ticket) => idempotent
    if (err.code === 'P2002') {
      return sendJson(res, { ok: true, duplicate: true });
    }
    return sendError(res, err, 500);
  }

  // Update connection's synced_deals count + last activity
  await prisma.mt5Connection.update({
    where: { id: auth.connection.id },
    data: {
      syncedDeals: { increment: 1 },
      ipAddress: ip || auth.connection.ipAddress,
    },
  });

  // Notify on new trade / closed position
  const settings = await getSettings(auth.user.id);
  const deal = validation.deal;
  if (settings) {
    if (deal.type === 'BUY' || deal.type === 'SELL') {
      const closed = ['OUT', 'INOUT', 'OUT_BY'].includes(deal.entry);
      if (closed && settings.notifyClosedTrade) {
        await pushNotification({
          userId: auth.user.id,
          type: 'trade_closed',
          title: `${deal.symbol} ${deal.type} closed`,
          body: `${deal.type} ${deal.symbol} closed at ${deal.price} — P/L ${deal.profit} ${deal.comment ? '(' + deal.comment + ')' : ''}`,
          severity: (deal.profit || 0) >= 0 ? 'info' : 'warning',
          data: deal,
        });
      } else if (settings.notifyNewTrade) {
        await pushNotification({
          userId: auth.user.id,
          type: 'new_trade',
          title: `${deal.symbol} ${deal.type} opened`,
          body: `${deal.type} ${deal.symbol} ${deal.volume} lots @ ${deal.price}`,
          severity: 'info',
          data: deal,
        });
      }
    }
  }

  sendJson(res, { ok: true });
}

async function handleMt5Heartbeat(req, res) {
  const connectionId = req.headers['x-connection-id'] || req.headers['x_connection_id'];
  const apiKey = req.headers['x-api-key'] || req.headers['x_api_key'];
  const ip = clientIp(req);

  let auth;
  try {
    auth = await authenticateConnection({ connectionId, apiKey, ip });
  } catch (err) {
    return sendError(res, err, 401);
  }

  let body;
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }

  const validation = validateHeartbeatPayload(body);
  if (!validation.ok) return sendError(res, new Error(validation.error), 422);

  const hb = validation.heartbeat;
  const acc = hb.account;
  const prisma = getPrisma();
  const now = new Date().toISOString();
  const nowSec = Math.floor(Date.now() / 1000);

  // Account verification & binding
  const accountLogin = acc.login ?? null;
  let verifyNote = null;
  const updateFields = {};

  updateFields.eaVersion = hb.ea_version || auth.connection.eaVersion;
  updateFields.terminalVersion = hb.terminal_version || auth.connection.terminalVersion;
  updateFields.lastHeartbeat = new Date(now);
  updateFields.syncedDeals = hb.synced_deals ?? auth.connection.syncedDeals;
  updateFields.ipAddress = ip || auth.connection.ipAddress;
  // Preserve the first observed balance as this connection's initial deposit.
  const initialBalance = hb.initial_deposit != null && hb.initial_deposit > 0
    ? hb.initial_deposit
    : acc.balance;
  if (auth.connection.initialBalance == null && initialBalance != null) {
    updateFields.initialBalance = initialBalance;
    updateFields.initialBalanceAt = new Date(now);
  }

  if (accountLogin != null) {
    if (!auth.connection.verified || auth.connection.accountLogin == null) {
      updateFields.accountLogin = accountLogin;
      updateFields.accountServer = acc.server || auth.connection.accountServer;
      updateFields.accountCompany = acc.company || auth.connection.accountCompany;
      updateFields.accountCurrency = acc.currency || auth.connection.accountCurrency;
      updateFields.accountLeverage = acc.leverage || auth.connection.accountLeverage;
      updateFields.verified = true;
      updateFields.verifiedAt = new Date(now);
      verifyNote = 'bound';
    } else if (Number(auth.connection.accountLogin) !== accountLogin) {
      await prisma.mt5Connection.update({
        where: { id: auth.connection.id },
        data: { verified: false, status: 'disabled' },
      });
      await auditLog({
        userId: auth.user.id,
        action: 'account_mismatch',
        detail: { connection_id: auth.connection.connectionId, expected: Number(auth.connection.accountLogin), received: accountLogin },
        ip,
      });
      return sendError(res, new Error('Account mismatch: this connection key is bound to a different MT5 account'), 409);
    } else {
      updateFields.accountServer = acc.server || auth.connection.accountServer;
      updateFields.accountCompany = acc.company || auth.connection.accountCompany;
      updateFields.accountCurrency = acc.currency || auth.connection.accountCurrency;
      updateFields.accountLeverage = acc.leverage || auth.connection.accountLeverage;
    }
  }

  const updated = await prisma.mt5Connection.update({
    where: { id: auth.connection.id },
    data: updateFields,
  });

   // Record heartbeat row
   await prisma.heartbeat.create({
     data: {
       userId: auth.user.id,
       connectionId: auth.connection.connectionId,
       time: nowSec,
       terminal: hb.terminal,
       eaVersion: hb.ea_version,
       terminalVersion: hb.terminal_version,
       accountLogin: acc.login,
       accountServer: acc.server,
       accountCompany: acc.company,
       accountCurrency: acc.currency,
       balance: acc.balance,
       equity: acc.equity,
       margin: acc.margin,
       marginFree: acc.marginFree,
       marginLevel: acc.marginLevel,
       leverage: acc.leverage,
       syncedDeals: hb.synced_deals,
       openPositions: hb.open_positions,
       floatingPl: hb.floating_pl,
       positions: hb.positions,
     },
   });

  // Evaluate alert conditions
  const settings = await getSettings(auth.user.id);
  if (settings) {
    const alerts = await evaluateAlerts({ connection: updated, user: auth.user, heartbeat: hb, settings });
    for (const alert of alerts) {
      await pushNotification({ userId: auth.user.id, ...alert });
    }
  }

  sendJson(res, {
    ok: true,
    verified: updated.verified,
    verifyNote,
    serverTime: nowSec,
  });
}


function parseDeviceName(ua = '') {
  const s = String(ua || '');
  if (!s) return 'Unknown device';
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
  return `${browser} on ${os}`;
}

function resolveRequestLocation(req) {
  return (
    req.headers['x-vercel-ip-city'] && req.headers['x-vercel-ip-country']
      ? `${req.headers['x-vercel-ip-city']}, ${req.headers['x-vercel-ip-country']}`
      : req.headers['cf-ipcity'] && req.headers['cf-ipcountry']
        ? `${req.headers['cf-ipcity']}, ${req.headers['cf-ipcountry']}`
        : req.headers['x-vercel-ip-country'] ||
          req.headers['cf-ipcountry'] ||
          req.headers['x-geo-country'] ||
          null
  );
}

async function handleCreateQrChallenge(req, res) {
  // Legacy public create — kept for compatibility; prefer host endpoint when signed in.
  try {
    const prisma = getPrisma();
    const challengeId = generateJti();
    const expiresAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();
    await prisma.auditLog.create({
      data: {
        action: 'qr_challenge',
        detail: { challengeId, status: 'pending', mode: 'login_scan', expiresAt },
        ip: clientIp(req) || undefined,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 255) || undefined,
      },
    });
    const origin = `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host}`;
    sendJson(res, {
      challengeId,
      expiresAt,
      approveUrl: `${origin.replace(/\/$/, '')}/login?qr=${challengeId}`,
      approvePath: `/login?qr=${challengeId}`,
    });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleHostQrChallenge(req, res, user) {
  // Signed-in profile creates a QR for another device to scan on the auth page.
  try {
    const prisma = getPrisma();
    const challengeId = generateJti();
    const expiresAt = new Date(Date.now() + 3 * 60 * 1000).toISOString();
    await prisma.auditLog.create({
      data: {
        userId: user.sub,
        action: 'qr_challenge',
        detail: {
          challengeId,
          status: 'waiting_scan',
          mode: 'profile_host',
          hostUserId: user.sub,
          expiresAt,
          scanCount: 0,
        },
        ip: clientIp(req) || undefined,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 255) || undefined,
      },
    });
    const origin = `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host}`;
    const payload = `${origin.replace(/\/$/, '')}/login?qr=${challengeId}`;
    sendJson(res, { challengeId, expiresAt, qrPayload: payload, scanCount: 0 });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handlePcLoginQrChallenge(req, res) {
  // Public PC-auth-page creates a QR for a signed-in phone to scan & approve.
  // The PC device is NOT signed in yet — approval issues a session for the PC.
  try {
    const prisma = getPrisma();
    const challengeId = generateJti();
    const expiresAt = new Date(Date.now() + 3 * 60 * 1000).toISOString();
    await prisma.auditLog.create({
      data: {
        action: 'qr_challenge',
        detail: {
          challengeId,
          status: 'waiting_scan',
          mode: 'pc_login',
          hostUserId: null,
          expiresAt,
          scanCount: 0,
        },
        ip: clientIp(req) || undefined,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 255) || undefined,
      },
    });
    const origin = `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host}`;
    const payload = `${origin.replace(/\/$/, '')}/login?qr=${challengeId}`;
    sendJson(res, { challengeId, expiresAt, qrPayload: payload, scanCount: 0 });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function findQrRows(prisma, challengeId) {
  const rows = await prisma.auditLog.findMany({
    where: {
      action: {
        in: ['qr_challenge', 'qr_challenge_claimed', 'qr_challenge_approved', 'qr_challenge_denied', 'qr_challenge_redeemed', 'qr_challenge_failed'],
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 300,
  });
  return rows.filter((r) => r.detail && r.detail.challengeId === challengeId);
}

async function handleQrChallengeStatus(req, res, challengeId) {
  try {
    const prisma = getPrisma();
    const related = await findQrRows(prisma, challengeId);
    if (!related.length) return sendError(res, new Error('QR challenge not found'), 404);

    const created = related.find((r) => r.action === 'qr_challenge');
    const claimed = related.find((r) => r.action === 'qr_challenge_claimed');
    const approved = related.find((r) => r.action === 'qr_challenge_approved');
    const denied = related.find((r) => r.action === 'qr_challenge_denied');
    const redeemed = related.find((r) => r.action === 'qr_challenge_redeemed');
    const failed = related.find((r) => r.action === 'qr_challenge_failed');
    const expiresAt = created?.detail?.expiresAt ? new Date(created.detail.expiresAt) : null;
    const scanCount = Number(created?.detail?.scanCount || claimed?.detail?.scanCount || 0);

    if (expiresAt && expiresAt.getTime() < Date.now() && !approved) {
      return sendJson(res, { status: 'expired', scanCount });
    }
    if (denied) return sendJson(res, { status: 'denied', scanCount });
    if (failed) return sendJson(res, { status: 'failed', scanCount, error: failed.detail?.error || 'Scan failed' });
    if (redeemed) return sendJson(res, { status: 'redeemed', scanCount });
    if (approved?.detail?.session) {
      await prisma.auditLog.create({
        data: {
          userId: approved.userId || null,
          action: 'qr_challenge_redeemed',
          detail: { challengeId },
          ip: clientIp(req) || undefined,
        },
      });
      return sendJson(res, { status: 'approved', scanCount, ...approved.detail.session });
    }
    if (claimed) {
      // For `pc_login` challenges the phone scanner should see the PC/device
      // that requested the login so the user can confirm where they're signing in.
      const hostDevice = created?.detail?.mode === 'pc_login'
        ? {
            device_name: parseDeviceName(created.userAgent || ''),
            ip: created.ip,
            location: created.ip ? created.ip : 'Unknown location',
            requested_at: created.createdAt,
          }
        : null;
      return sendJson(res, {
        status: 'pending_approval',
        scanCount,
        claimant: claimed.detail?.claimant || null,
        host: hostDevice,
        mode: created?.detail?.mode || null,
      });
    }
    return sendJson(res, {
      status: created?.detail?.status || 'waiting_scan',
      scanCount,
      expiresAt: created?.detail?.expiresAt || null,
      mode: created?.detail?.mode || null,
    });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleClaimQrChallenge(req, res, challengeId) {
  // Auth-page device scanned the profile QR — ask host to approve.
  try {
    const prisma = getPrisma();
    const related = await findQrRows(prisma, challengeId);
    const created = related.find((r) => r.action === 'qr_challenge');
    if (!created) return sendError(res, new Error('QR challenge not found'), 404);
    if (created.detail?.expiresAt && new Date(created.detail.expiresAt).getTime() < Date.now()) {
      return sendError(res, new Error('QR challenge expired'), 410);
    }
    if (related.some((r) => r.action === 'qr_challenge_approved')) {
      return sendJson(res, { ok: true, status: 'approved' });
    }

    const scanCount = Number(created.detail?.scanCount || 0) + 1;
    // bump scan count on a new log row for simplicity
    await prisma.auditLog.create({
      data: {
        userId: created.userId || created.detail?.hostUserId || null,
        action: 'qr_challenge',
        detail: { ...created.detail, challengeId, status: 'pending_approval', scanCount },
        ip: clientIp(req) || undefined,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 255) || undefined,
      },
    });

    const claimant = {
      device_name: parseDeviceName(req.headers['user-agent']),
      ip: clientIp(req),
      location: resolveRequestLocation(req) || 'Unknown location',
      userAgent: String(req.headers['user-agent'] || '').slice(0, 255),
      scanned_at: new Date().toISOString(),
    };

    await prisma.auditLog.create({
      data: {
        userId: created.userId || created.detail?.hostUserId || null,
        action: 'qr_challenge_claimed',
        detail: { challengeId, claimant, scanCount },
        ip: clientIp(req) || undefined,
        userAgent: claimant.userAgent || undefined,
      },
    });

    sendJson(res, { ok: true, status: 'pending_approval', scanCount, claimant });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleApproveQrChallenge(req, res, user, challengeId) {
  try {
    const prisma = getPrisma();
    let body = {};
    try { body = await readBody(req); } catch { body = {}; }
    const decision = String(body.decision || 'approve').toLowerCase();

    const related = await findQrRows(prisma, challengeId);
    const created = related.find((r) => r.action === 'qr_challenge');
    if (!created) return sendError(res, new Error('QR challenge not found'), 404);
    // For `pc_login` challenges ANY signed-in user may approve (a phone scanning
    // the PC's QR approves on behalf of the same account). For `profile_host`
    // challenges only the host may approve (as before).
    const isPcLogin = created.detail?.mode === 'pc_login';
    if (!isPcLogin && created.detail?.hostUserId && created.detail.hostUserId !== user.sub && created.userId !== user.sub) {
      return sendError(res, new Error('Not allowed to approve this challenge'), 403);
    }
    if (created.detail?.expiresAt && new Date(created.detail.expiresAt).getTime() < Date.now()) {
      return sendError(res, new Error('QR challenge expired'), 410);
    }

    if (decision === 'deny') {
      await prisma.auditLog.create({
        data: {
          userId: user.sub,
          action: 'qr_challenge_denied',
          detail: { challengeId },
          ip: clientIp(req) || undefined,
        },
      });
      return sendJson(res, { ok: true, status: 'denied' });
    }

    const account = await prisma.user.findUnique({ where: { id: user.sub } });
    if (!account) return sendError(res, new Error('Account not found'), 404);
    const session = sessionPayload(account, req, res);

    // Increment scan_count on the host's current session
    try {
      const auth = req.headers.authorization || '';
      const currentToken = auth.startsWith('Bearer ') ? auth.slice(7) : null;
      const decoded = require('jsonwebtoken').verify(currentToken, require('../lib/auth').JWT_SECRET());
      if (decoded?.jti) {
        await prisma.session.updateMany({
          where: { userId: user.sub, tokenJti: decoded.jti },
          data: { scanCount: { increment: 1 } },
        });
      }
    } catch { /* ignore */ }

    await prisma.auditLog.create({
      data: {
        userId: user.sub,
        action: 'qr_challenge_approved',
        detail: {
          challengeId,
          session,
          approver: {
            id: account.id,
            username: account.username,
            display_name: account.displayName,
            avatar_url: account.avatarUrl,
          },
        },
        ip: clientIp(req) || undefined,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 255) || undefined,
      },
    });
    sendJson(res, { ok: true, status: 'approved' });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleFailQrChallenge(req, res, challengeId) {
  try {
    const prisma = getPrisma();
    let body = {};
    try { body = await readBody(req); } catch { body = {}; }
    await prisma.auditLog.create({
      data: {
        action: 'qr_challenge_failed',
        detail: { challengeId, error: String(body.error || 'Scan failed').slice(0, 200) },
        ip: clientIp(req) || undefined,
      },
    });
    sendJson(res, { ok: true, status: 'failed' });
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleDeleteNotification(req, res, user, notificationId) {
  try {
    const prisma = getPrisma();
    await prisma.notification.deleteMany({ where: { id: notificationId, userId: user.sub } });
    sendJson(res, { ok: true });
  } catch (err) {
    sendError(res, err, 500);
  }
}

// ---------------------------------------------------------------------
// Main handler
// ---------------------------------------------------------------------

async function handler(req, res) {
  try {
    // CORS
    if (!allowedOrigin(req)) {
      res.statusCode = 403;
      res.end('Forbidden origin');
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Connection-Id, X-Api-Key');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    const url = new URL(req.url, `https://${req.headers.host || 'localhost'}`);
    const p = url.pathname;
    // Vercel supplies a raw Node request rather than Express's `req.query`.
    // Populate it here so the shared handlers work in both environments.
    if (!req.query) req.query = Object.fromEntries(url.searchParams.entries());

    // If database isn't configured, allow health checks to respond and fail
    // other API routes cleanly until the database is wired up.
    if (!isDbConfigured() && !(req.method === 'GET' && p === '/api/health')) {
      const isAuthRoute = req.method === 'POST' && (
        p === '/api/auth/login' ||
        p === '/api/auth/signup' ||
        p === '/api/auth/qr' ||
        p === '/api/auth/qr/session' ||
        p === '/api/auth/reset-password' ||
        p === '/api/auth/reset-password/confirm' ||
        /^\/api\/auth\/qr\/[^/]+(?:\/claim|\/fail|\/approve)?$/.test(p)
      );
      return sendJson(
        res,
        {
          ok: false,
          error: isAuthRoute
            ? 'Authentication service is unavailable until the database is configured.'
            : 'Server is not configured. Set DATABASE_URL.',
        },
        isAuthRoute ? 503 : 500
      );
    }

    // Warm up the database connection (handles Neon auto-pause on cold starts).
    // Health check endpoint is exempt — it must respond regardless of DB state.
    if (!(req.method === 'GET' && p === '/api/health')) {
      try {
        await warmupDb();
      } catch (err) {
        console.warn('[handler] Database warmup failed:', err.message);
        return sendJson(
          res,
          { ok: false, error: 'Database is warming up. Please try again in a few seconds.' },
          503
        );
      }
    }

    // Rate limit (per-IP)
  const ip = clientIp(req);
  const limiter = p === '/api/deal' || p === '/api/heartbeat' ? mt5Limiter : defaultLimiter;
  const limitCheck = limiter.check(p + ':' + (ip || 'unknown'));
  if (!limitCheck.ok) {
    res.setHeader('Retry-After', String(limitCheck.retryAfter));
    return sendJson(res, { ok: false, error: 'Rate limit exceeded. Try again shortly.' }, 429);
  }

  // ---- Public share endpoints (no auth, token-based) ----
  const publicSummaryMatch = p.match(/^\/api\/public\/([^/]+)\/summary$/);
  const publicDealsMatch = p.match(/^\/api\/public\/([^/]+)\/deals$/);
  if (req.method === 'GET' && publicSummaryMatch) return handlePublicSummary(req, res, publicSummaryMatch[1]);
  if (req.method === 'GET' && publicDealsMatch) return handlePublicDeals(req, res, publicDealsMatch[1]);

  // ---- Public endpoints ----
  if (req.method === 'GET' && p === '/api/health') {
    const dbOk = await healthCheck();
    return sendJson(res, { ok: true, db: dbOk, ts: Math.floor(Date.now() / 1000) });
  }

  // Public contact form
  if (req.method === 'POST' && p === '/api/contact') {
    let body = {};
    try {
      body = await readBody(req);
    } catch (err) {
      return sendError(res, err);
    }
    const name = cleanString(body?.name, 120);
    const email = cleanString(body?.email, 200);
    const subject = cleanString(body?.subject, 150) || 'TradeWithMe enquiry';
    const message = cleanString(body?.message, 5000);
    if (!name || !email || !message) {
      return sendError(res, new Error('name, email and message are required'), 422);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendError(res, new Error('Invalid email address'), 422);
    }
    try {
      const prisma = getPrisma();
      await prisma.contactMessage.create({
        data: { name, email, subject, message, ip: ip || null },
      });
    } catch (err) {
      return sendError(res, err, 500);
    }
    return sendJson(res, { ok: true });
  }

  // Username-only authentication with bcrypt + JWT
  if (req.method === 'POST' && p === '/api/auth/signup') return handleSignup(req, res, ip);
  if (req.method === 'POST' && p === '/api/auth/login') return handleLogin(req, res, ip);
  if (req.method === 'POST' && p === '/api/auth/google') return handleGoogleAuth(req, res, ip);
  if (req.method === 'POST' && p === '/api/auth/reset-password') return handleResetPassword(req, res, ip);
  if (req.method === 'POST' && p === '/api/auth/reset-password/confirm') return handleResetPasswordConfirm(req, res, ip);
  if (req.method === 'POST' && p === '/api/auth/qr') return handleCreateQrChallenge(req, res);
  if (req.method === 'POST' && p === '/api/auth/qr/session') return handlePcLoginQrChallenge(req, res);
  const qrStatusMatch = p.match(/^\/api\/auth\/qr\/([^/]+)$/);
  if (req.method === 'GET' && qrStatusMatch) return handleQrChallengeStatus(req, res, qrStatusMatch[1]);
  const qrClaimMatch = p.match(/^\/api\/auth\/qr\/([^/]+)\/claim$/);
  if (req.method === 'POST' && qrClaimMatch) return handleClaimQrChallenge(req, res, qrClaimMatch[1]);
  const qrFailMatch = p.match(/^\/api\/auth\/qr\/([^/]+)\/fail$/);
  if (req.method === 'POST' && qrFailMatch) return handleFailQrChallenge(req, res, qrFailMatch[1]);


  // ---- MT5 endpoints (connection-key auth) ----
  if (req.method === 'POST' && p === '/api/deal') return handleMt5Deal(req, res);
  if (req.method === 'POST' && p === '/api/heartbeat') return handleMt5Heartbeat(req, res);

  // ---- Dashboard endpoints (JWT auth) ----
  let user;
  try {
    user = await getUserFromBearer(req);
  } catch (err) {
    return sendError(res, err, 401);
  }

  // Route helpers: extract trailing ids
  const connMatch = p.match(/^\/api\/connections\/([^/]+)$/);
  const rotateMatch = p.match(/^\/api\/connections\/([^/]+)\/rotate$/);

  const qrApproveMatch = p.match(/^\/api\/auth\/qr\/([^/]+)\/approve$/);
  if (req.method === 'POST' && qrApproveMatch) return handleApproveQrChallenge(req, res, user, qrApproveMatch[1]);
  if (req.method === 'POST' && p === '/api/auth/qr/host') return handleHostQrChallenge(req, res, user);
  if (req.method === 'POST' && p === '/api/account/delete') return handleDeleteAccount(req, res, user);
  if (req.method === 'GET' && p === '/api/session-status') return sendJson(res, { ok: true });
  if (req.method === 'GET' && p === '/api/me') return handleMe(req, res, user);
  if (req.method === 'GET' && p === '/api/connections') return handleListConnections(req, res, user);
  if (req.method === 'POST' && p === '/api/connections') return handleCreateConnection(req, res, user, ip);
  if (req.method === 'POST' && rotateMatch) {
    return handleRotateKey(req, res, user, ip, rotateMatch[1]);
  }
  if (req.method === 'PATCH' && connMatch) return handleUpdateConnection(req, res, user, connMatch[1]);
  if (req.method === 'DELETE' && connMatch) return handleDeleteConnection(req, res, user, connMatch[1]);

  if (req.method === 'GET' && p === '/api/deals') return handleDeals(req, res, user);
  if (req.method === 'POST' && p === '/api/deals/read') return handleMarkDealsRead(req, res, user);
  if (req.method === 'POST' && p === '/api/deals/delete') return handleDeleteDeals(req, res, user);
  if (req.method === 'POST' && p === '/api/deals/comment') return handleUpdateDealComment(req, res, user);
  if (req.method === 'GET' && p === '/api/summary') return handleSummary(req, res, user);
  if (req.method === 'GET' && p === '/api/advanced-stats') return handleAdvancedStats(req, res, user);
  if (req.method === 'GET' && p === '/api/time-analysis') return handleTimeAnalysis(req, res, user);
  if (req.method === 'GET' && p === '/api/symbol-analysis') return handleSymbolAnalysis(req, res, user);
  if (req.method === 'GET' && p === '/api/risk-metrics') return handleRiskMetrics(req, res, user);
  if (req.method === 'GET' && p === '/api/live-status') return handleLiveStatus(req, res, user);
  if (req.method === 'GET' && p === '/api/account-info') return handleAccountInfo(req, res, user);
  if (req.method === 'GET' && p === '/api/share') return handleGetShare(req, res, user);
  if (req.method === 'POST' && p === '/api/share') return handleCreateShare(req, res, user);
  if (req.method === 'DELETE' && p === '/api/share') return handleRevokeShare(req, res, user);
  if (req.method === 'GET' && p === '/api/export.csv') return handleExportCsv(req, res, user);
  if (req.method === 'GET' && p === '/api/notifications') return handleListNotifications(req, res, user);
  if (req.method === 'POST' && p === '/api/notifications/read') return handleMarkNotificationsRead(req, res, user);
  const notifMatch = p.match(/^\/api\/notifications\/([^/]+)$/);
  if (req.method === 'DELETE' && notifMatch) return handleDeleteNotification(req, res, user, notifMatch[1]);

  if (req.method === 'GET' && p === '/api/settings') return handleGetSettings(req, res, user);
  if (req.method === 'POST' && p === '/api/settings') return handleUpdateSettings(req, res, user);
  if (req.method === 'PATCH' && p === '/api/profile') return handleUpdateProfile(req, res, user);
  if (req.method === 'POST' && p === '/api/profile/password') return handleChangePassword(req, res, user);
  if (req.method === 'POST' && p === '/api/profile/avatar') return handleUploadAvatar(req, res, user);
  if (req.method === 'DELETE' && p === '/api/profile/avatar') return handleDeleteAvatar(req, res, user);
  if (req.method === 'GET' && p === '/api/sessions') return handleListSessions(req, res, user);
  if (req.method === 'DELETE' && p === '/api/sessions') return handleDeleteAllSessions(req, res, user);
  const sessionMatch = p.match(/^\/api\/sessions\/([^/]+)$/);
  if (req.method === 'DELETE' && sessionMatch) return handleDeleteSession(req, res, user, sessionMatch[1]);
  const sessionConfirmMatch = p.match(/^\/api\/sessions\/([^/]+)\/confirm$/);
  if (req.method === 'POST' && sessionConfirmMatch) return handleConfirmSession(req, res, user, sessionConfirmMatch[1]);
  const sessionOriginalMatch = p.match(/^\/api\/sessions\/([^/]+)\/original$/);
  if (req.method === 'POST' && sessionOriginalMatch) return handleMarkOriginalSession(req, res, user, sessionOriginalMatch[1]);
  if (req.method === 'DELETE' && p === '/api/account') return handleDeleteAccount(req, res, user);

  res.statusCode = 404;
  res.end('Not found');
  } catch (err) {
    console.error('Unhandled API error:', err instanceof Error ? err.message : err);
    return sendJson(res, { ok: false, error: 'Internal server error. Please try again later.' }, 500);
  }
}

module.exports = handler;
module.exports.buildDealQuerySelect = buildDealQuerySelect;
