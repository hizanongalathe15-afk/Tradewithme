# TradeLogger — Multi-User MT5 Trade Journal

A private, multi-user MetaTrader 5 trade journal with live sync, advanced analytics,
notifications, and row-level security. Built on **Vercel (serverless) + Supabase (Postgres + Auth)**.

![stack](https://img.shields.io/badge/stack-Vercel%20%2B%20Supabase%20%2B%20React%20%2B%20MQL5-blue)

---

## Features

### 🔐 Multi-user & security
- Sign up / sign in / sign out / password reset (Supabase Auth)
- Every user gets a permanent `userId`; dashboard requires login
- **Row-Level Security** on all tables — a user can only read/edit their own records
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
Vercel Serverless API (api/index.js)
   │  authenticateConnection() -> SHA-256 hash compare
   │  every query scoped by user_id
   ▼
Supabase Postgres (RLS enabled)
   ├── profiles, mt5_connections, deals, heartbeats
   ├── notifications, settings, audit_logs
   └── auth.users (Supabase Auth)

Browser (React + Vite)
   │  Supabase Auth (login/signup) + Bearer JWT
   ▼
/api/me, /api/summary, /api/deals, /api/connections, ...
```

---

## Setup

### 1. Create a Supabase project
1. Go to [supabase.com](https://supabase.com) → **New project**.
2. In **SQL Editor**, run the schema in [`supabase/schema.sql`](supabase/schema.sql).
   - This creates all tables, triggers, and Row-Level Security policies.
   - The `handle_new_user()` trigger auto-creates `profiles` + `settings` on signup.
3. In **Project Settings → API**, copy:
   - Project URL → `VITE_SUPABASE_URL`
   - `anon` public key → `VITE_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (server-only, never exposed to the browser)

### 2. Configure the project
Copy `.env.example` to `.env` (local) and fill in the values:

```bash
cp .env.example .env
```

| Variable | Where |
|---|---|
| `VITE_SUPABASE_URL` | Supabase Project Settings → API |
| `VITE_SUPABASE_ANON_KEY` | Supabase Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Project Settings → API (server-only) |
| `ALLOWED_ORIGINS` | Comma-separated dashboard origins (e.g. `https://yourapp.vercel.app`) |

### 3. Run locally
```bash
npm install
npm run dev        # Vite dev server on :5199 (proxies /api)
```

> The Vite dev server proxies `/api` to `http://127.0.0.1:8787` by default.
> For a local API endpoint, either run the legacy single-user dashboard server or
> set up a local Supabase + a custom API server. For production, deploy to Vercel.

### 4. Deploy to Vercel
```bash
npm install -g vercel
vercel
```
Add the environment variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGINS`) in
**Vercel → Project → Settings → Environment Variables**, then redeploy.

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
api/index.js            # Vercel serverless API (auth, routes, MT5 ingest)
supabase/schema.sql     # Postgres schema + RLS + triggers
lib/                    # db, auth, keys, validate, rateLimit, stats, notifications
src/                    # React frontend (auth, dashboard, connections, analytics, alerts, settings)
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

- Never expose `SUPABASE_SERVICE_ROLE_KEY` to the browser — it is only used server-side.
- API keys are stored hashed (SHA-256). The raw key is returned exactly once on creation.
- RLS is enabled on every table; the server additionally scopes every query by `user_id`.
- MT5 endpoints are rate-limited per IP and validate every payload field.
- Set `ALLOWED_ORIGINS` to your deployed domains to block cross-origin abuse.

---

## Roadmap

- [x] Multi-user auth (Supabase Auth)
- [x] Private user-scoped storage with RLS
- [x] Secure MT5 connection identity + key rotation/revocation
- [x] MT5 account verification & binding
- [x] Real private dashboard metrics + analytics + risk
- [x] Authenticated notifications with preferences
- [x] Security hardening (rate limiting, validation, audit logs, hashed keys)
- [x] Vercel + Supabase production setup

