#!/usr/bin/env node
/**
 * TradeWithMe dashboard server (Node.js edition — no Python required).
 *
 * Receives deal records POSTed from the TradeWithMe MT5 EA (WebLogger.mqh),
 * stores them in a local JSON file, and serves a live browser dashboard.
 *
 * Zero external dependencies — only Node's built-in modules. Works
 * identically on Windows, macOS, and Linux (including Kali).
 *
 * Run with:
 *   node server.js                # binds 0.0.0.0:8787
 *   node server.js --port 9000
 *   node server.js --host 127.0.0.1
 *
 * Or just double-click run.bat (Windows) / run.command (macOS) / run.sh
 * (Linux). See README.md for the one-time Node.js install if you don't
 * have it yet.
 */

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const DIR = __dirname;
const DATA_PATH = path.join(DIR, 'tradelog.json');
const PUBLIC_DIR = path.join(DIR, 'public');

const CLOSING_ENTRIES = new Set(['OUT', 'INOUT', 'OUT_BY']);
const OPENING_ENTRIES = new Set(['IN', 'INOUT']);

// ---------------------------------------------------------------------
// Storage — a flat JSON file, keyed by ticket to dedupe, kept in memory
// and flushed to disk on every write. Plenty fast for a trade journal
// (thousands to tens of thousands of deals) and needs zero native
// dependencies, unlike sqlite3, so it installs/runs the same everywhere.
// ---------------------------------------------------------------------
let deals = new Map(); // ticket -> deal record

function loadData() {
  try {
    const raw = fs.readFileSync(DATA_PATH, 'utf8');
    const arr = JSON.parse(raw);
    for (const d of arr) deals.set(d.ticket, d);
    console.log(`Loaded ${deals.size} deals from ${DATA_PATH}`);
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('Could not read data file:', e.message);
  }
}

let saveTimer = null;
function saveData() {
  // Debounce writes slightly so a burst of deals doesn't thrash the disk.
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const arr = Array.from(deals.values());
    const tmp = DATA_PATH + '.tmp';
    fs.writeFile(tmp, JSON.stringify(arr), (err) => {
      if (err) return console.error('Save failed:', err.message);
      fs.rename(tmp, DATA_PATH, (err2) => {
        if (err2) console.error('Save rename failed:', err2.message);
      });
    });
  }, 150);
}

function insertDeal(d) {
  const ticket = d.ticket;
  if (ticket === undefined || ticket === null) throw new Error('missing ticket');
  if (deals.has(ticket)) return false; // INSERT OR IGNORE semantics
  deals.set(ticket, {
    ticket,
    time: d.time ?? null,
    order: d.order ?? null,
    position: d.position ?? null,
    symbol: d.symbol ?? null,
    magic: d.magic ?? null,
    type: d.type ?? null,
    entry: d.entry ?? null,
    volume: d.volume ?? null,
    price: d.price ?? null,
    sl: d.sl ?? null,
    tp: d.tp ?? null,
    profit: d.profit ?? null,
    commission: d.commission ?? null,
    swap: d.swap ?? null,
    fee: d.fee ?? null,
    comment: d.comment ?? null,
    reason: d.reason ?? null,
    received_at: Math.floor(Date.now() / 1000),
  });
  saveData();
  return true;
}

function fetchDeals({ from, to, symbol, magic, limit = 500 }) {
  let rows = Array.from(deals.values()).filter(
    (r) => r.type === 'BUY' || r.type === 'SELL'
  );
  if (from != null) rows = rows.filter((r) => r.time >= from);
  if (to != null) rows = rows.filter((r) => r.time <= to);
  if (symbol) rows = rows.filter((r) => r.symbol === symbol);
  if (magic != null) rows = rows.filter((r) => r.magic === magic);
  rows.sort((a, b) => b.time - a.time);
  return rows.slice(0, limit);
}

function buildSummary({ from, to, symbol, magic }) {
  let windowDeals = Array.from(deals.values()).filter(
    (r) => (r.type === 'BUY' || r.type === 'SELL') && r.time >= from && r.time <= to
  );
  if (symbol) windowDeals = windowDeals.filter((r) => r.symbol === symbol);
  if (magic != null) windowDeals = windowDeals.filter((r) => r.magic === magic);

  const dealsCount = windowDeals.length;
  const seen = new Set();
  const closedPositions = [];
  for (const r of windowDeals) {
    if (CLOSING_ENTRIES.has(r.entry) && !seen.has(r.position)) {
      seen.add(r.position);
      closedPositions.push(r.position);
    }
  }

  const s = {
    from, to, deals: dealsCount, closedTrades: 0,
    wins: 0, losses: 0, breakeven: 0, netProfit: 0, grossProfit: 0,
    grossLoss: 0, profitFactor: 0, winRatePct: 0, avgWin: 0,
    avgLoss: 0, largestWin: 0, largestLoss: 0, totalVolume: 0,
    expectancy: 0,
  };

  const bySymbol = new Map();
  const equityPoints = [];

  for (const pos of closedPositions) {
    let posDeals = Array.from(deals.values()).filter(
      (r) => r.position === pos && (r.type === 'BUY' || r.type === 'SELL')
    );
    if (symbol) posDeals = posDeals.filter((r) => r.symbol === symbol);
    if (magic != null) posDeals = posDeals.filter((r) => r.magic === magic);

    const net = posDeals.reduce(
      (sum, r) => sum + (r.profit || 0) + (r.swap || 0) + (r.commission || 0) + (r.fee || 0),
      0
    );
    const vol = posDeals
      .filter((r) => OPENING_ENTRIES.has(r.entry))
      .reduce((sum, r) => sum + (r.volume || 0), 0);
    const closeTime = Math.max(...posDeals.map((r) => r.time || 0));
    const posSymbol = posDeals[0]?.symbol || 'UNKNOWN';

    s.closedTrades += 1;
    s.netProfit += net;
    s.totalVolume += vol;

    if (net > 0) {
      s.wins += 1;
      s.grossProfit += net;
      s.largestWin = Math.max(s.largestWin, net);
    } else if (net < 0) {
      s.losses += 1;
      s.grossLoss += -net;
      s.largestLoss = Math.min(s.largestLoss, net);
    } else {
      s.breakeven += 1;
    }

    if (!bySymbol.has(posSymbol)) {
      bySymbol.set(posSymbol, { symbol: posSymbol, trades: 0, net: 0, wins: 0 });
    }
    const bs = bySymbol.get(posSymbol);
    bs.trades += 1;
    bs.net += net;
    if (net > 0) bs.wins += 1;

    equityPoints.push({ time: closeTime, net });
  }

  equityPoints.sort((a, b) => a.time - b.time);
  let running = 0;
  const equityCurve = equityPoints.map((p) => {
    running += p.net;
    return { time: p.time, equity: running };
  });

  if (s.closedTrades > 0) {
    s.winRatePct = (100 * s.wins) / s.closedTrades;
    s.expectancy = s.netProfit / s.closedTrades;
  }
  if (s.wins > 0) s.avgWin = s.grossProfit / s.wins;
  if (s.losses > 0) s.avgLoss = s.grossLoss / s.losses;
  if (s.grossLoss > 0) s.profitFactor = s.grossProfit / s.grossLoss;
  else if (s.grossProfit > 0) s.profitFactor = 999.99;

  s.bySymbol = Array.from(bySymbol.values()).sort((a, b) => b.net - a.net);
  s.equityCurve = equityCurve;

  return s;
}

// ---------------------------------------------------------------------
// HTTP server
// ---------------------------------------------------------------------

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
};

function sendJson(res, obj, status = 200) {
  const body = Buffer.from(JSON.stringify(obj));
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': body.length,
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': data.length,
    });
    res.end(data);
  });
}

function intOrNull(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? null : n;
}

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    res.writeHead(400);
    res.end();
    return;
  }
  const p = url.pathname;
  const q = url.searchParams;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  if (req.method === 'GET') {
    if (p === '/' || p === '/index.html') {
      sendFile(res, path.join(PUBLIC_DIR, 'index.html'));
      return;
    }
    if (p === '/app.js' || p === '/styles.css') {
      sendFile(res, path.join(PUBLIC_DIR, p.slice(1)));
      return;
    }
    if (p === '/api/deals') {
      fetchAndSendDeals(res, q);
      return;
    }
    if (p === '/api/summary') {
      const from = intOrNull(q.get('from')) ?? 0;
      const to = intOrNull(q.get('to')) ?? nowSec();
      const symbol = (q.get('symbol') || '').trim() || null;
      const magic = intOrNull(q.get('magic'));
      sendJson(res, buildSummary({ from, to, symbol, magic }));
      return;
    }
    if (p === '/api/export.csv') {
      exportCsv(res, q);
      return;
    }
    if (p === '/api/health') {
      sendJson(res, { ok: true, deals: deals.size, ts: nowSec() });
      return;
    }
    res.writeHead(404);
    res.end();
    return;
  }

  if (req.method === 'POST' && p === '/api/deal') {
    let body = [];
    req.on('data', (chunk) => body.push(chunk));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(body).toString('utf8');
        const d = JSON.parse(raw);
        insertDeal(d);
        sendJson(res, { ok: true });
      } catch (e) {
        sendJson(res, { ok: false, error: e.message }, 400);
      }
    });
    return;
  }

  if (req.method === 'POST' && p === '/api/heartbeat') {
    let body = [];
    req.on('data', (chunk) => body.push(chunk));
    req.on('end', () => {
      sendJson(res, { ok: true });
    });
    return;
  }

  res.writeHead(404);
  res.end();
});

function fetchAndSendDeals(res, q) {
  const from = intOrNull(q.get('from'));
  const to = intOrNull(q.get('to'));
  const symbol = (q.get('symbol') || '').trim() || null;
  const magic = intOrNull(q.get('magic'));
  sendJson(res, fetchDeals({ from, to, symbol, magic }));
}

function exportCsv(res, q) {
  const from = intOrNull(q.get('from'));
  const to = intOrNull(q.get('to'));
  const symbol = (q.get('symbol') || '').trim() || null;
  const magic = intOrNull(q.get('magic'));
  const rows = fetchDeals({ from, to, symbol, magic, limit: 1000000 });
  const cols = ['ticket', 'time', 'symbol', 'type', 'entry', 'volume', 'price', 'profit', 'swap', 'commission', 'reason', 'comment'];
  const lines = [cols.join(',')];
  for (const r of rows) {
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
  const body = Buffer.from(lines.join('\n'));
  res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="tradelog_export.csv"',
    'Content-Length': body.length,
  });
  res.end(body);
}

// ---------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------

function parseArgs(argv) {
  const out = { host: '0.0.0.0', port: 8787 };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--host') out.host = argv[++i];
    else if (argv[i] === '--port') out.port = parseInt(argv[++i], 10);
  }
  return out;
}

function main() {
  const { host, port } = parseArgs(process.argv.slice(2));
  loadData();
  server.listen(port, host, () => {
    console.log(`TradeWithMe dashboard running at http://${host}:${port}`);
    console.log(`  Data file: ${DATA_PATH}`);
    console.log(`  Point MT5's InpWebServerUrl at http://127.0.0.1:${port} (or this machine's LAN IP)`);
    console.log('  Press Ctrl+C to stop.');
  });
}

main();
