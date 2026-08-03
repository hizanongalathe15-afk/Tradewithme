/**
 * Request validation & sanitization for every MT5 payload and dashboard input.
 */

function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function toFiniteNumberOrNull(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toIntOrNull(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? null : n;
}

function cleanString(v, maxLen = 200) {
  if (v === undefined || v === null) return null;
  return String(v).slice(0, maxLen).trim() || null;
}

function cleanSymbol(v) {
  const s = cleanString(v, 20);
  if (!s) return null;
  return s.toUpperCase();
}

function validateOpenPositions(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 500).flatMap((position) => {
    if (!position || typeof position !== 'object') return [];
    const ticket = toIntOrNull(position.ticket);
    const positionId = toIntOrNull(position.position_id ?? position.positionId);
    const symbol = cleanSymbol(position.symbol);
    const type = cleanString(position.type, 10)?.toUpperCase();
    if (ticket === null || !symbol || (type !== 'BUY' && type !== 'SELL')) return [];
    return [{ ticket, position_id: positionId, symbol, type,
      volume: toFiniteNumberOrNull(position.volume) ?? 0,
      price: toFiniteNumberOrNull(position.price) ?? 0,
      profit: toFiniteNumberOrNull(position.profit) ?? 0,
      time: toIntOrNull(position.time) }];
  });
}

/**
 * Validate an MT5 deal payload from /api/deal.
 * Returns { ok: true, deal } or { ok: false, error }.
 */
function validateDealPayload(d) {
  if (!d || typeof d !== 'object') return { ok: false, error: 'Invalid payload' };

  const ticket = toIntOrNull(d.ticket);
  if (ticket === null) return { ok: false, error: 'Missing or invalid ticket' };

  const type = cleanString(d.type, 20)?.toUpperCase();
  const allowedDealTypes = new Set([
    'BUY',
    'SELL',
    'BUY_LIMIT',
    'SELL_LIMIT',
    'BUY_STOP',
    'SELL_STOP',
    'BUY_STOP_LIMIT',
    'SELL_STOP_LIMIT',
  ]);
  if (!allowedDealTypes.has(type)) {
    return { ok: false, error: 'Only market and pending trade deal types are accepted' };
  }

  const entry = cleanString(d.entry, 20)?.toUpperCase();
  const allowedEntry = new Set(['IN', 'OUT', 'INOUT', 'OUT_BY']);
  if (entry && !allowedEntry.has(entry)) {
    return { ok: false, error: 'Invalid entry type' };
  }

  return {
    ok: true,
    deal: {
      ticket,
      time: toIntOrNull(d.time) ?? Math.floor(Date.now() / 1000),
      order_id: toIntOrNull(d.order),
      position_id: toIntOrNull(d.position),
      symbol: cleanSymbol(d.symbol),
      magic: toIntOrNull(d.magic),
      type,
      entry,
      volume: toFiniteNumberOrNull(d.volume),
      price: toFiniteNumberOrNull(d.price),
      sl: toFiniteNumberOrNull(d.sl),
      tp: toFiniteNumberOrNull(d.tp),
      profit: toFiniteNumberOrNull(d.profit),
      commission: toFiniteNumberOrNull(d.commission),
      swap: toFiniteNumberOrNull(d.swap),
      fee: toFiniteNumberOrNull(d.fee),
      comment: cleanString(d.comment, 500),
      reason: cleanString(d.reason, 50)?.toUpperCase(),
    },
  };
}

/**
 * Validate an MT5 heartbeat payload from /api/heartbeat.
 */
function validateHeartbeatPayload(h) {
  if (!h || typeof h !== 'object') return { ok: false, error: 'Invalid payload' };

  const account = h.account && typeof h.account === 'object' ? h.account : {};

   return {
     ok: true,
     heartbeat: {
       terminal: cleanString(h.terminal, 100) || 'MetaTrader 5',
       ea_version: cleanString(h.ea_version, 50),
       terminal_version: cleanString(h.terminal_version, 50),
       synced_deals: toIntOrNull(h.syncedDeals) ?? toIntOrNull(h.synced_deals) ?? 0,
       open_positions: toIntOrNull(h.openPositions) ?? toIntOrNull(h.open_positions) ?? 0,
       floating_pl: toFiniteNumberOrNull(h.floatingPl) ?? toFiniteNumberOrNull(h.floating_pl) ?? 0,
       initial_deposit: toFiniteNumberOrNull(h.initialDeposit) ?? toFiniteNumberOrNull(h.initial_deposit),
       positions: validateOpenPositions(h.positions),
       account: {
         login: toIntOrNull(account.login),
         server: cleanString(account.server, 100),
         company: cleanString(account.company, 150),
         currency: cleanString(account.currency, 10) || 'USD',
         balance: toFiniteNumberOrNull(account.balance),
         equity: toFiniteNumberOrNull(account.equity),
         margin: toFiniteNumberOrNull(account.margin),
         marginFree: toFiniteNumberOrNull(account.marginFree),
         marginLevel: toFiniteNumberOrNull(account.marginLevel),
         leverage: toIntOrNull(account.leverage),
       },
     },
   };
}

/**
 * Validate a connection-creation payload from the dashboard.
 */
function validateConnectionPayload(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Invalid payload' };
  return {
    ok: true,
    connection: {
      name: cleanString(body.name, 100) || 'MT5 Terminal',
    },
  };
}

function validateSettingsPayload(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Invalid payload' };
  return { ok: true, settings: body };
}

module.exports = {
  validateDealPayload,
  validateHeartbeatPayload,
  validateConnectionPayload,
  validateSettingsPayload,
  cleanString,
  cleanSymbol,
  toIntOrNull,
  toFiniteNumberOrNull,
};
