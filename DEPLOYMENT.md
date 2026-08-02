# TradeLogger — Deployment Guide

The app deploys as a **full-stack service on Vercel** with **Neon PostgreSQL** as
the database. Vercel serves both the Vite-built React frontend (`dist/`) and the
Node.js API handler (`api/index.js`) from the same domain.

---

## 1. Create and prepare the Neon database

1. Create a [Neon](https://neon.tech) project and database.
2. Copy the **pooled** connection string from Neon (**Connect**). It must include
   `sslmode=require`.
3. From this project root, run the schema setup once with the Neon connection
   string in your local shell:

```bash
DATABASE_URL='your-neon-connection-string' npm run db:push
```

> Do not commit that value. The command creates or updates the tables defined in
> `prisma/schema.prisma`.

---

## 2. Local development

```bash
npm install
npm run dev        # Vite dev server on :5173 (proxies /api to local API)
```

The Vite dev server proxies `/api` to `http://127.0.0.1:3000`. For a local API
server, open a second terminal:

```bash
node server.js     # Express server: static dist + /api on port 3000
```

---

## 3. Deploy on Vercel (recommended)

Vercel serves the Vite site and the `/api/*` serverless function from the same
domain. `vercel.json` is already configured for this.

1. Import the Git repository in Vercel (or run `npx vercel --prod`).
2. In **Settings → Environment Variables**, add these for **Production** and
   **Preview** (scope: `Node.js`):

| Key | Value |
|---|---|
| `DATABASE_URL` | Neon pooled PostgreSQL connection string |
| `JWT_SECRET` | A unique value from `openssl rand -hex 32` |
| `ALLOWED_ORIGINS` | Your exact Vercel production URL, e.g. `https://your-app.vercel.app` |
| `AUTH_USERNAME_EMAIL_DOMAIN` | Optional; keep `users.tradelogger.local` |

3. Build command: `npx prisma generate && npm run build` (auto-detected).
   Output directory: `dist`.
4. Deploy, then open `https://your-app.vercel.app/api/health`.

---

## Optional: Split — Vercel frontend + separate API

Only needed if you deliberately want the frontend and API on different hosts.
Set `VITE_API_URL=https://your-api-host.com` in Vercel (baked into the frontend
during build), and set the API host's `ALLOWED_ORIGINS` to your exact Vercel
frontend URL. Redeploy both services after changing either value.

## Self-hosted (any Node.js host)

```bash
# 1. Build the frontend
npm run build

# 2. Set environment variables
export DATABASE_URL="postgresql://..."
export JWT_SECRET="$(openssl rand -hex 32)"
export ALLOWED_ORIGINS="https://yourdomain.com"

# 3. Push schema to database
npm run db:push

# 4. Start the server
node server.js
```

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string (Prisma format) |
| `JWT_SECRET` | Yes | Random secret for JWT signing (`openssl rand -hex 32`) |
| `ALLOWED_ORIGINS` | No | Comma-separated CORS origins (default: allow all) |
| `AUTH_USERNAME_EMAIL_DOMAIN` | No | Internal email domain (default: `users.tradelogger.local`) |
| `RATE_LIMIT_MAX` | No | Max requests per window (default: 120) |
| `RATE_LIMIT_WINDOW_MS` | No | Rate limit window in ms (default: 60000) |
| `PORT` | No | Server port (default: 3000) |
| `VITE_API_URL` | Split deployment only | External API URL for a Vercel-hosted frontend |

---

## Verify the deployment

```
https://yourapp.com/api/health
```

Expected:
```json
{ "ok": true, "db": true, "ts": 1700000000 }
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

## Troubleshooting

| Symptom | Fix |
|---|---|
| `/api/health` → `db: false` | Check `DATABASE_URL`; run `npx prisma db push` |
| Login/signup → `500 Could not sign you in` | `DATABASE_URL` and `JWT_SECRET` not set in Vercel env vars |
| `/api/health` → `500 Server is not configured` | `DATABASE_URL` not set as Vercel Environment Variable |
| Sign up fails | Check `JWT_SECRET` is set |
| MT5 → `err=4014` | URL not whitelisted in MT5 |
| MT5 → `HTTP 401` | Wrong Connection ID or API key |
| MT5 → `HTTP 409` | Connection key already bound to a different MT5 login |
| Dashboard shows no deals | Check EA is attached and Algo Trading is on |
| `403 Forbidden origin` | `ALLOWED_ORIGINS` doesn't include your browser origin |
| `prisma:warn` / `P1001` on warm starts | Increase `maxDuration` in `vercel.json` for the API function |
