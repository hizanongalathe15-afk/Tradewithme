# TradeLogger — Multi-User MT5 Trade Journal

A private, multi-user MetaTrader 5 trade journal with live sync, advanced analytics,
and notifications. Built on **React + Vite** frontend, **Node.js API**, and **PostgreSQL with Prisma ORM**.

![stack](https://img.shields.io/badge/stack-Node%20%2B%20Prisma%20%2B%20PostgreSQL%20%2B%20React%20%2B%20MQL5-blue)

---

## Features

### 🔐 Multi-user & security
- Sign up / sign in / sign out (bcrypt passwords + JWT tokens)
- Every user gets a permanent `userId`; dashboard requires login
- Data scoped by `user_id` on every query (no Row-Level Security needed — enforced in code)
- MT5 connections identified by a unique `connectionId` + long random API key
- API keys are **SHA-256 hashed** in the database (never stored in plaintext)
- API keys shown once at creation, with rotation + instant revocation
- MT5 requests rejected for missing / invalid / disabled / expired keys
- CORS restricted to your deployed domain; rate limiting on MT5 endpoints
- Audit logs for logins, connection creation, key rotation, revocations, exports, and sync failures

### 📊 Data collection from MT5
- All historical trades (idempotent startup history sync — no duplicates)
- Live BUY/SELL deals (entry/exit time, symbol, type, volume, price, SL/TP, P/L, swap, commission, magic, comment, reason)
- Account info in heartbeats: login, server, company, currency, balance, equity, margin, free margin, margin level, leverage
- First verified heartbeat **binds** the MT5 account to the connection; a mismatched account is blocked

### 📈 Analytics
- Net/gross P&L, win rate, profit factor, expectancy, avg win/loss, largest win/loss
- Equity curve, maximum drawdown, recovery factor, Sharpe ratio
- Max consecutive wins/losses, average trade duration, best/worst trade
- Daily/weekly/monthly P&L, best/worst hour, best/worst day of week
- Profit by symbol, total volume by symbol, exposure, risk per trade, Value at Risk (95/99)
- Filters for date range, symbol, magic, and connection

### 🔔 Notifications
- In-app notification history with read/unread state
- Desktop notification permission (browser)
- Alerts for new trades, closed trades, large losses, daily-loss limit, drawdown, MT5 disconnect, margin warnings
- Configurable thresholds, quiet hours, and notification channels (email / Telegram / push)
- Per-user notification settings

---

## Architecture

```
MT5 terminal (TradeLogger EA)
   │  POST /api/deal, /api/heartbeat
   │  Headers: X-Connection-Id, X-Api-Key
   ▼
Node.js API (api/index.js)
   │  authenticateConnection() -> SHA-256 hash compare
   │  every query scoped by user_id
   ▼
PostgreSQL (via Prisma ORM)
   ├── users, profiles, mt5_connections, deals, heartbeats
   ├── notifications, settings, audit_logs
   └── + 15 more feature tables

Browser (React + Vite)
   │  JWT in localStorage (Bearer token)
   ▼
/api/me, /api/summary, /api/deals, /api/connections, ...
```

---

## Setup

### 1. Provision a PostgreSQL database
Use **Neon**, **Railway**, **Supabase** (just the DB), or any PostgreSQL provider:

```bash
# Example: local PostgreSQL
createdb tradelogger
```

### 2. Configure the project
Copy `.env.example` to `.env` and fill in:

```bash
cp .env.example .env
```

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (e.g. `postgresql://user:pass@host:5432/tradelogger`) |
| `JWT_SECRET` | Random secret for signing tokens (`openssl rand -hex 32`) |
| `ALLOWED_ORIGINS` | Comma-separated dashboard origins (e.g. `https://yourapp.vercel.app`) |

### 3. Run the migration
```bash
npx prisma db push
# Or for production: npx prisma migrate dev --name init
```

### 4. Run locally
```bash
npm install
npm run dev        # Vite dev server on :5173 (proxies /api to local API)
```

> The Vite dev server proxies `/api` to `http://127.0.0.1:3000` by default.
> For a local API, run: `node server.js` (serves both API and static files on :3000).

### 5. Deploy to Vercel
1. Push to GitHub
2. In [Vercel](https://vercel.com), click **New Project** and import your repo
3. In **Settings → Environment Variables**, add: `DATABASE_URL`, `JWT_SECRET`,
   `ALLOWED_ORIGINS` (set to your Vercel app URL)
4. Vercel auto-detects the build from `vercel.json`. Deploy, then open
   `https://your-app.vercel.app/api/health`.

Or deploy from the CLI:
```bash
npx vercel --prod
```

---

## Connect MetaTrader 5

1. In MT5: **Tools → Options → Expert Advisors**.
2. Enable **Allow WebRequest for listed URL** and add your dashboard URL (e.g. `https://yourapp.vercel.app`).
3. In the web dashboard, go to **Connections** → **Create a new connection**.
4. Copy the **Connection ID** (`conn_...`) and the **API key** (`tlk_...`) — shown exactly once.
5. In the EA inputs (`TradeLogger/Inputs.mqh`), set:
   - `InpWebServerUrl` = your dashboard URL (no trailing slash)
   - `InpConnectionId` = `conn_...`
   - `InpApiKey` = `tlk_...`
   - `InpSyncHistoryOnStart` = `true`
   - `InpHeartbeatSeconds` = `30`
6. Compile `TradeLogger.mq5`, attach it to one open MT5 chart, and enable **Algo Trading**.

The first verified heartbeat binds your MT5 account to the connection and shows
**Verified account** in the dashboard.

---

## API Endpoints

### Public
- `GET /api/health` — server + DB health

### Auth (username + password)
- `POST /api/auth/signup` — create account, returns JWT
- `POST /api/auth/login` — sign in, returns JWT

### MT5 (connection-key auth — headers `X-Connection-Id`, `X-Api-Key`)
- `POST /api/deal` — insert a deal (idempotent per `(connection_id, ticket)`)
- `POST /api/heartbeat` — heartbeat + account verification/binding

### Dashboard (Bearer JWT)
- `GET /api/me` — user + profile + connections + unread count
- `GET|POST /api/connections` — list / create connection
- `POST /api/connections/:id/rotate` — rotate API key
- `PATCH /api/connections/:id` — rename / enable / disable / revoke
- `DELETE /api/connections/:id` — delete connection + its deals
- `GET /api/deals` — deals (filters: `from`, `to`, `symbol`, `magic`, `connectionId`)
- `GET /api/summary` — core metrics + equity curve + by-symbol
- `GET /api/advanced-stats` — drawdown, streaks, Sharpe, duration, etc.
- `GET /api/time-analysis` — daily/monthly/hourly/day-of-week P&L
- `GET /api/symbol-analysis` — per-symbol breakdown
- `GET /api/risk-metrics` — exposure, risk, VaR
- `GET /api/live-status` — per-connection heartbeat status
- `GET /api/account-info` — bound account + open positions
- `GET /api/export.csv` — CSV export
- `GET /api/notifications`, `POST /api/notifications/read` — notification history
- `GET|POST /api/settings` — per-user alert settings
- `PATCH /api/profile` — display name / timezone

---

## Project structure

```
api/index.js            # Node.js API handler (auth, routes, MT5 ingest)
prisma/schema.prisma    # Prisma schema (all tables, relations, indexes)
lib/                    # db, auth, keys, validate, rateLimit, stats, notifications
src/                    # React frontend (auth, dashboard, connections, analytics, alerts, settings)
server.js               # Express server for local dev / self-host (static dist + /api)
vercel.json             # Vercel config (full-stack: frontend build + API function)
TradeLogger/            # MT5 EA (Inputs, WebLogger, TradeCapture, TradeTypes, etc.)
tests/                  # vitest unit tests
```

---

## Tests

```bash
npm test
```
Covers the pure analytics layer (`buildTrades`, `buildSummary`, `buildAdvancedStats`,
`buildTimeAnalysis`, `buildSymbolAnalysis`, `buildRiskMetrics`), key generation/hashing,
and MT5 payload validation.

---

## Security notes

- Passwords are hashed with **bcrypt** (12 rounds)
- JWT tokens are signed with a server-side secret (`JWT_SECRET`)
- API keys are stored hashed (SHA-256). The raw key is returned exactly once on creation.
- Every API query is scoped by `user_id` in code.
- MT5 endpoints are rate-limited per IP and validate every payload field.
- Set `ALLOWED_ORIGINS` to your deployed domains to block cross-origin abuse.

---

## Roadmap

- [x] Multi-user auth (bcrypt + JWT)
- [x] Private user-scoped storage
- [x] Secure MT5 connection identity + key rotation/revocation
- [x] MT5 account verification & binding
- [x] Full dashboard metrics + analytics + risk
- [x] Authenticated notifications with preferences
- [x] Security hardening (rate limiting, validation, audit logs, hashed keys)
- [x] Deployable on Vercel / Neon
