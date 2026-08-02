/**
 * TradeLogger — Multi-user Vercel serverless API.
 *
 * Auth model:
 *  - Dashboard endpoints: Bearer JWT (Supabase Auth) -> verifyJwt()
 *  - MT5 endpoints (/api/deal, /api/heartbeat): X-Connection-Id + X-Api-Key
 *    headers -> authenticateConnection() (SHA-256 hash compare)
 *
 * Every query is scoped by user_id. The service-role client bypasses RLS,
 * so scoping is enforced here in code as the last line of defense.
 */

const { getServiceClient, isSupabaseConfigured } = require('../lib/db');
const {
  verifyJwt,
  authenticateConnection,
  auditLog,
  clientIp,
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
  const body = Buffer.from(JSON.stringify(obj));
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

function sendError(res, error, status = 400) {
  sendJson(res, { ok: false, error: error.message || String(error) }, status);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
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

function allowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // non-browser / curl / MT5
  const allowed = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!allowed.length) return true; // dev: allow all if not configured
  return allowed.includes(origin);
}

async function getUserFromBearer(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  return verifyJwt(token);
}

/**
 * Fetch ALL deals for a user (optionally filtered), newest first.
 */
async function fetchUserDeals(userId, filters = {}) {
  const supabase = getServiceClient();
  let query = supabase
    .from('deals')
    .select('*')
    .eq('user_id', userId);

  const { from, to, symbol, magic, connectionId } = filters;
  if (connectionId) query = query.eq('connection_id', connectionId);
  if (symbol) query = query.ilike('symbol', symbol.toUpperCase());
  if (magic != null) query = query.eq('magic', magic);
  if (from != null) query = query.gte('time', from);
  if (to != null) query = query.lte('time', to);

  query = query.order('time', { ascending: false }).limit(10000);
  const { data, error } = await query;
  if (error) throw new Error(`Failed to fetch deals: ${error.message}`);
  return data || [];
}

// ---------------------------------------------------------------------
// Route handlers — dashboard (JWT auth)
// ---------------------------------------------------------------------

async function handleMe(req, res, user) {
  const supabase = getServiceClient();
  const [profile, connections, unread] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase
      .from('mt5_connections')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('read', false),
  ]);

  const profileData = profile.data || {
    id: user.id,
    display_name: user.user_metadata?.display_name || user.email?.split('@')[0] || 'Trader',
    timezone: 'UTC',
  };

  sendJson(res, {
    user: {
      id: user.id,
      email: user.email,
      created_at: user.created_at,
    },
    profile: profileData,
    connections: connections.data || [],
    unreadNotifications: unread.count || 0,
  });
}

function serializeConnection(c) {
  return {
    id: c.id,
    connection_id: c.connection_id,
    name: c.name,
    key_hint: c.key_hint,
    status: c.status,
    verified: c.verified,
    verified_at: c.verified_at,
    account_login: c.account_login,
    account_server: c.account_server,
    account_company: c.account_company,
    account_currency: c.account_currency,
    account_leverage: c.account_leverage,
    ea_version: c.ea_version,
    terminal_version: c.terminal_version,
    last_heartbeat: c.last_heartbeat,
    synced_deals: c.synced_deals,
    expires_at: c.expires_at,
    created_at: c.created_at,
  };
}

async function handleListConnections(req, res, user) {
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from('mt5_connections')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });
  if (error) return sendError(res, error);
  sendJson(res, { connections: (data || []).map(serializeConnection) });
}

async function handleCreateConnection(req, res, user, ip) {
  const supabase = getServiceClient();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }

  const validation = validateConnectionPayload(body);
  if (!validation.ok) return sendError(res, new Error(validation.error));

  const apiKey = generateApiKey();
  const connectionId = generateConnectionId();

  const { data, error } = await supabase.from('mt5_connections').insert({
    user_id: user.id,
    connection_id: connectionId,
    api_key_hash: hashApiKey(apiKey),
    key_hint: keyHint(apiKey),
    name: validation.connection.name,
    ip_address: ip || null,
  }).select().single();

  if (error) return sendError(res, error, 500);

  await auditLog({ userId: user.id, action: 'connection_created', detail: { connection_id: connectionId, name: validation.connection.name }, ip });

  // The raw API key is returned EXACTLY ONCE. It cannot be retrieved again.
  sendJson(res, {
    connection: serializeConnection(data),
    apiKey, // show once
  }, 201);
}

async function handleRotateKey(req, res, user, ip, connectionId) {
  const supabase = getServiceClient();
  const { data: existing, error: findErr } = await supabase
    .from('mt5_connections')
    .select('*')
    .eq('id', connectionId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (findErr) return sendError(res, findErr, 500);
  if (!existing) return sendError(res, new Error('Connection not found'), 404);

  const apiKey = generateApiKey();
  const { data, error } = await supabase
    .from('mt5_connections')
    .update({ api_key_hash: hashApiKey(apiKey), key_hint: keyHint(apiKey), status: 'active' })
    .eq('id', connectionId)
    .eq('user_id', user.id)
    .select()
    .single();
  if (error) return sendError(res, error, 500);

  await auditLog({ userId: user.id, action: 'key_rotated', detail: { connection_id: existing.connection_id }, ip });

  sendJson(res, { connection: serializeConnection(data), apiKey });
}

async function handleUpdateConnection(req, res, user, connectionId) {
  const supabase = getServiceClient();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }

  const allowed = {};
  if (body.name !== undefined) allowed.name = String(body.name).slice(0, 100).trim() || 'MT5 Terminal';
  if (body.status !== undefined) {
    const s = String(body.status);
    if (!['active', 'disabled', 'revoked'].includes(s)) {
      return sendError(res, new Error('Invalid status'));
    }
    allowed.status = s;
  }

  const { data, error } = await supabase
    .from('mt5_connections')
    .update(allowed)
    .eq('id', connectionId)
    .eq('user_id', user.id)
    .select()
    .single();
  if (error) return sendError(res, error, 500);
  if (!data) return sendError(res, new Error('Connection not found'), 404);

  if (allowed.status === 'revoked') {
    await auditLog({ userId: user.id, action: 'connection_revoked', detail: { connection_id: data.connection_id } });
  }

  sendJson(res, { connection: serializeConnection(data) });
}

async function handleDeleteConnection(req, res, user, connectionId) {
  const supabase = getServiceClient();
  const { data: existing, error: findErr } = await supabase
    .from('mt5_connections')
    .select('connection_id')
    .eq('id', connectionId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (findErr) return sendError(res, findErr, 500);
  if (!existing) return sendError(res, new Error('Connection not found'), 404);

  const { error } = await supabase
    .from('mt5_connections')
    .delete()
    .eq('id', connectionId)
    .eq('user_id', user.id);
  if (error) return sendError(res, error, 500);

  await auditLog({ userId: user.id, action: 'connection_deleted', detail: { connection_id: existing.connection_id } });
  sendJson(res, { ok: true });
}

// --- Dashboard analytics (JWT auth) ---

async function handleDeals(req, res, user) {
  try {
    const from = toIntOrNull(req.query.from);
    const to = toIntOrNull(req.query.to);
    const symbol = req.query.symbol || null;
    const magic = toIntOrNull(req.query.magic);
    const connectionId = req.query.connectionId || null;
    const deals = await fetchUserDeals(user.id, { from, to, symbol, magic, connectionId });
    sendJson(res, deals);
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
    const deals = await fetchUserDeals(user.id, { from, to, symbol, magic, connectionId });
    const filtered = applyDealFilters(deals, { from, to, symbol, magic });
    const trades = buildTrades(filtered);
    sendJson(res, buildSummary(trades));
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
    const deals = await fetchUserDeals(user.id, { from, to, symbol, magic, connectionId });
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
    const deals = await fetchUserDeals(user.id, { from, to, symbol, magic, connectionId });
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
    const deals = await fetchUserDeals(user.id, { from, to, symbol, magic, connectionId });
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
    const deals = await fetchUserDeals(user.id, { from, to, symbol, magic, connectionId });
    const filtered = applyDealFilters(deals, { from, to, symbol, magic });
    const trades = buildTrades(filtered);
    sendJson(res, buildRiskMetrics(trades));
  } catch (err) {
    sendError(res, err, 500);
  }
}

async function handleLiveStatus(req, res, user) {
  const supabase = getServiceClient();
  const { data: connections, error } = await supabase
    .from('mt5_connections')
    .select('*')
    .eq('user_id', user.id);
  if (error) return sendError(res, error, 500);

  const now = Math.floor(Date.now() / 1000);
  const list = (connections || []).map((c) => {
    const lastHeartbeat = c.last_heartbeat
      ? Math.floor(new Date(c.last_heartbeat).getTime() / 1000)
      : null;
    return {
      connection_id: c.connection_id,
      name: c.name,
      connected: Boolean(lastHeartbeat && now - lastHeartbeat < 90),
      lastHeartbeat,
      verified: c.verified,
      account_login: c.account_login,
      account_server: c.account_server,
      account_currency: c.account_currency,
      ea_version: c.ea_version,
      terminal_version: c.terminal_version,
      synced_deals: c.synced_deals,
    };
  });

  sendJson(res, {
    serverTime: now,
    connections: list,
    connected: list.some((c) => c.connected),
  });
}

async function handleAccountInfo(req, res, user) {
  const supabase = getServiceClient();
  const { data: connections, error } = await supabase
    .from('mt5_connections')
    .select('*')
    .eq('user_id', user.id);
  if (error) return sendError(res, error, 500);

  const deals = await fetchUserDeals(user.id, {});
  const openPositions = deals.filter((d) => d.entry === 'IN' || d.entry === 'INOUT');
  const pendingOrders = deals.filter((d) => d.type === 'PENDING');

  sendJson(res, {
    connections: (connections || []).map((c) => ({
      connection_id: c.connection_id,
      name: c.name,
      verified: c.verified,
      account_login: c.account_login,
      account_server: c.account_server,
      account_company: c.account_company,
      account_currency: c.account_currency,
      account_leverage: c.account_leverage,
      balance: null,
      equity: null,
      marginFree: null,
      marginLevel: null,
    })),
    openPositions: openPositions.length,
    pendingOrders: pendingOrders.length,
    lastUpdate: Math.floor(Date.now() / 1000),
  });
}

async function handleExportCsv(req, res, user) {
  try {
    const from = toIntOrNull(req.query.from);
    const to = toIntOrNull(req.query.to);
    const symbol = req.query.symbol || null;
    const magic = toIntOrNull(req.query.magic);
    const connectionId = req.query.connectionId || null;
    const deals = await fetchUserDeals(user.id, { from, to, symbol, magic, connectionId });

    const cols = ['ticket', 'time', 'symbol', 'type', 'entry', 'volume', 'price', 'profit', 'swap', 'commission', 'reason', 'comment', 'magic', 'position_id'];
    const lines = [cols.join(',')];
    for (const r of deals) {
      lines.push(
        cols
          .map((c) => {
            let v = r[c];
            if (v === null || v === undefined) v = '';
            v = String(v).replace(/"/g, '""');
            return /[,"\n]/.test(v) ? `"${v}"` : v;
          })
          .join(',')
      );
    }

    await auditLog({ userId: user.id, action: 'export', detail: { from, to, symbol, magic } });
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
  const supabase = getServiceClient();
  const limit = Math.min(parseInt(req.query.limit || '50', 10) || 50, 200);
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return sendError(res, error, 500);
  sendJson(res, { notifications: data || [] });
}

async function handleMarkNotificationsRead(req, res, user) {
  const supabase = getServiceClient();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }
  let query = supabase.from('notifications').update({ read: true }).eq('user_id', user.id);
  if (Array.isArray(body.ids) && body.ids.length) {
    query = query.in('id', body.ids);
  }
  const { error } = await query;
  if (error) return sendError(res, error, 500);
  sendJson(res, { ok: true });
}

// --- Settings & profile (JWT auth) ---

async function handleGetSettings(req, res, user) {
  const supabase = getServiceClient();
  const { data } = await supabase.from('settings').select('*').eq('user_id', user.id).maybeSingle();
  sendJson(res, { settings: data || null });
}

async function handleUpdateSettings(req, res, user) {
  const supabase = getServiceClient();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }
  const validation = validateSettingsPayload(body);
  if (!validation.ok) return sendError(res, new Error(validation.error));

  const { data, error } = await supabase
    .from('settings')
    .upsert({ user_id: user.id, ...validation.settings })
    .select()
    .single();
  if (error) return sendError(res, error, 500);
  sendJson(res, { settings: data });
}

async function handleUpdateProfile(req, res, user) {
  const supabase = getServiceClient();
  let body = {};
  try {
    body = await readBody(req);
  } catch (err) {
    return sendError(res, err);
  }
  const allowed = {};
  if (body.display_name !== undefined) allowed.display_name = String(body.display_name).slice(0, 100).trim() || 'Trader';
  if (body.timezone !== undefined) allowed.timezone = String(body.timezone).slice(0, 64).trim() || 'UTC';

  const { data, error } = await supabase
    .from('profiles')
    .update(allowed)
    .eq('id', user.id)
    .select()
    .single();
  if (error) return sendError(res, error, 500);
  sendJson(res, { profile: data });
}

// ---------------------------------------------------------------------
// MT5 endpoints (connection-key auth)
// ---------------------------------------------------------------------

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

  const supabase = getServiceClient();
  const { error } = await supabase.from('deals').insert({
    user_id: auth.user.id,
    connection_id: auth.connection.connection_id,
    ...validation.deal,
  });

  // Unique violation (connection_id, ticket) => idempotent, ignore
  if (error) {
    if (error.code === '23505') {
      return sendJson(res, { ok: true, duplicate: true });
    }
    return sendError(res, error, 500);
  }

  // Update connection's synced_deals count + last activity
  await supabase
    .from('mt5_connections')
    .update({
      synced_deals: (auth.connection.synced_deals || 0) + 1,
      ip_address: ip || auth.connection.ip_address,
    })
    .eq('id', auth.connection.id);

  // Notify on new trade / closed position
  const settings = await getSettings(auth.user.id);
  const deal = validation.deal;
  if (settings) {
    if (deal.type === 'BUY' || deal.type === 'SELL') {
      const closed = ['OUT', 'INOUT', 'OUT_BY'].includes(deal.entry);
      if (closed && settings.notify_closed_trade) {
        await pushNotification({
          userId: auth.user.id,
          type: 'trade_closed',
          title: `${deal.symbol} ${deal.type} closed`,
          body: `${deal.type} ${deal.symbol} closed at ${deal.price} — P/L ${deal.profit} ${deal.comment ? '(' + deal.comment + ')' : ''}`,
          severity: (deal.profit || 0) >= 0 ? 'info' : 'warning',
          data: deal,
        });
      } else if (settings.notify_new_trade) {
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
  const supabase = getServiceClient();
  const now = new Date().toISOString();
  const nowSec = Math.floor(Date.now() / 1000);

  // --- Account verification & binding ---
  const accountLogin = acc.login ?? null;
  let verifyNote = null;
  let updateFields = {
    ea_version: hb.ea_version || auth.connection.ea_version,
    terminal_version: hb.terminal_version || auth.connection.terminal_version,
    last_heartbeat: now,
    synced_deals: hb.synced_deals ?? auth.connection.synced_deals,
    ip_address: ip || auth.connection.ip_address,
  };

  if (accountLogin != null) {
    if (!auth.connection.verified || auth.connection.account_login == null) {
      // First verified heartbeat: bind this account to the connection
      updateFields.account_login = accountLogin;
      updateFields.account_server = acc.server || auth.connection.account_server;
      updateFields.account_company = acc.company || auth.connection.account_company;
      updateFields.account_currency = acc.currency || auth.connection.account_currency;
      updateFields.account_leverage = acc.leverage || auth.connection.account_leverage;
      updateFields.verified = true;
      updateFields.verified_at = now;
      verifyNote = 'bound';
    } else if (auth.connection.account_login !== accountLogin) {
      // A different account is trying to use this connection key
      updateFields.verified = false;
      updateFields.status = 'disabled';
      await auditLog({
        userId: auth.user.id,
        action: 'account_mismatch',
        detail: { connection_id: auth.connection.connection_id, expected: auth.connection.account_login, received: accountLogin },
        ip,
      });
      return sendError(res, new Error('Account mismatch: this connection key is bound to a different MT5 account'), 409);
    } else {
      updateFields.account_server = acc.server || auth.connection.account_server;
      updateFields.account_company = acc.company || auth.connection.account_company;
      updateFields.account_currency = acc.currency || auth.connection.account_currency;
      updateFields.account_leverage = acc.leverage || auth.connection.account_leverage;
    }
  }

  const { data: updated, error: updateErr } = await supabase
    .from('mt5_connections')
    .update(updateFields)
    .eq('id', auth.connection.id)
    .select()
    .single();
  if (updateErr) return sendError(res, updateErr, 500);

  // --- Record heartbeat row ---
  await supabase.from('heartbeats').insert({
    user_id: auth.user.id,
    connection_id: auth.connection.connection_id,
    time: nowSec,
    terminal: hb.terminal,
    ea_version: hb.ea_version,
    terminal_version: hb.terminal_version,
    account_login: acc.login,
    account_server: acc.server,
    account_company: acc.company,
    account_currency: acc.currency,
    balance: acc.balance,
    equity: acc.equity,
    margin: acc.margin,
    margin_free: acc.marginFree,
    margin_level: acc.marginLevel,
    leverage: acc.leverage,
    synced_deals: hb.synced_deals,
  });

  // --- Evaluate alert conditions ---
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

// ---------------------------------------------------------------------
// Main handler
// ---------------------------------------------------------------------

module.exports = async function handler(req, res) {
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

  // If Supabase isn't configured, fail fast with a clear message
  if (!isSupabaseConfigured()) {
    return sendJson(res, { ok: false, error: 'Server is not configured. Set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.' }, 500);
  }

  const url = new URL(req.url, `https://${req.headers.host || 'localhost'}`);
  const p = url.pathname;

  // Rate limit (per-IP)
  const ip = clientIp(req);
  const limiter = p === '/api/deal' || p === '/api/heartbeat' ? mt5Limiter : defaultLimiter;
  const limitCheck = limiter.check(p + ':' + (ip || 'unknown'));
  if (!limitCheck.ok) {
    res.setHeader('Retry-After', String(limitCheck.retryAfter));
    return sendJson(res, { ok: false, error: 'Rate limit exceeded. Try again shortly.' }, 429);
  }

  // ---- Public endpoints ----
  if (req.method === 'GET' && p === '/api/health') {
    const supabase = getServiceClient();
    let dbOk = false;
    try {
      const { error } = await supabase.from('profiles').select('id').limit(1);
      dbOk = !error;
    } catch { dbOk = false; }
    return sendJson(res, { ok: true, db: dbOk, ts: Math.floor(Date.now() / 1000) });
  }

  // Public contact form (no auth needed — validated + rate-limited)
  if (req.method === 'POST' && p === '/api/contact') {
    let body = {};
    try {
      body = await readBody(req);
    } catch (err) {
      return sendError(res, err);
    }
    const name = cleanString(body?.name, 120);
    const email = cleanString(body?.email, 200);
    const subject = cleanString(body?.subject, 150) || 'TradeLogger enquiry';
    const message = cleanString(body?.message, 5000);
    if (!name || !email || !message) {
      return sendError(res, new Error('name, email and message are required'), 422);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendError(res, new Error('Invalid email address'), 422);
    }
    try {
      const supabase = getServiceClient();
      const { error } = await supabase.from('contact_messages').insert({
        name, email, subject, message, ip: ip || null,
      });
      if (error) throw error;
    } catch (err) {
      return sendError(res, err, 500);
    }
    return sendJson(res, { ok: true });
  }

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

  if (req.method === 'GET' && p === '/api/me') return handleMe(req, res, user);
  if (req.method === 'GET' && p === '/api/connections') return handleListConnections(req, res, user);
  if (req.method === 'POST' && p === '/api/connections') return handleCreateConnection(req, res, user, ip);
  if (req.method === 'POST' && rotateMatch) {
    return handleRotateKey(req, res, user, ip, rotateMatch[1]);
  }
  if (req.method === 'PATCH' && connMatch) return handleUpdateConnection(req, res, user, connMatch[1]);
  if (req.method === 'DELETE' && connMatch) return handleDeleteConnection(req, res, user, connMatch[1]);

  if (req.method === 'GET' && p === '/api/deals') return handleDeals(req, res, user);
  if (req.method === 'GET' && p === '/api/summary') return handleSummary(req, res, user);
  if (req.method === 'GET' && p === '/api/advanced-stats') return handleAdvancedStats(req, res, user);
  if (req.method === 'GET' && p === '/api/time-analysis') return handleTimeAnalysis(req, res, user);
  if (req.method === 'GET' && p === '/api/symbol-analysis') return handleSymbolAnalysis(req, res, user);
  if (req.method === 'GET' && p === '/api/risk-metrics') return handleRiskMetrics(req, res, user);
  if (req.method === 'GET' && p === '/api/live-status') return handleLiveStatus(req, res, user);
  if (req.method === 'GET' && p === '/api/account-info') return handleAccountInfo(req, res, user);
  if (req.method === 'GET' && p === '/api/export.csv') return handleExportCsv(req, res, user);
  if (req.method === 'GET' && p === '/api/notifications') return handleListNotifications(req, res, user);
  if (req.method === 'POST' && p === '/api/notifications/read') return handleMarkNotificationsRead(req, res, user);
  if (req.method === 'GET' && p === '/api/settings') return handleGetSettings(req, res, user);
  if (req.method === 'POST' && p === '/api/settings') return handleUpdateSettings(req, res, user);
  if (req.method === 'PATCH' && p === '/api/profile') return handleUpdateProfile(req, res, user);

  res.statusCode = 404;
  res.end('Not found');
};

