# TradeLogger — Deployment Guide

This app can be deployed as one full-stack service on **Vercel** or **Render**,
with **Neon PostgreSQL** as the shared database. Deploy one of those full-stack
options; do not point Vercel at a separate Render API unless you intentionally
configure the optional split deployment described below.

---

## 1. Create and prepare the Neon database

1. Create a Neon project and database.
2. Copy the pooled connection string from Neon (**Connect**). It must include
   `sslmode=require`.
3. From this project root, run the schema setup once, using the Neon connection
   string only in your local shell:

```bash
DATABASE_URL='your-neon-connection-string' npm run db:push
```

Do not commit that value. The command creates or updates the tables defined in
`prisma/schema.prisma`.

## 2. Deploy on Vercel (full stack)

Vercel serves the Vite site and the `/api/*` serverless function from the same
domain. `vercel.json` is already configured for this.

1. Import the Git repository in Vercel (or run `npx vercel --prod`).
2. In **Settings → Environment Variables**, add these for Production (and
   Preview if you use preview deployments):

| Key | Value |
|---|---|
| `DATABASE_URL` | Neon pooled PostgreSQL connection string |
| `JWT_SECRET` | A unique value from `openssl rand -hex 32` |
| `ALLOWED_ORIGINS` | Your exact Vercel production URL, e.g. `https://your-app.vercel.app` |
| `AUTH_USERNAME_EMAIL_DOMAIN` | Optional; keep `users.tradelogger.local` unless you need another internal domain |

3. Build command: `npm run build`; output directory: `dist`.
4. Deploy, then open `https://your-app.vercel.app/api/health`.

## 3. Deploy on Render (full stack)

### Prerequisites
- A GitHub account with your fork of this repo
- A [Render account](https://dashboard.render.com)

### One-click Blueprint deploy
1. Push this repo to GitHub
2. In Render Dashboard, click **New → Blueprint**
3. Connect your GitHub repo
4. Render auto-detects `render.yaml` and creates the Web Service.
5. Before the first deploy, add `DATABASE_URL` with the Neon pooled connection
   string and set `ALLOWED_ORIGINS` to the exact public Render URL.
6. The `JWT_SECRET` is auto-generated. Click **Apply** to deploy.

### Manual deploy
1. **Web Service**:
   - Build command: `npm install && npx prisma generate && npm run build`
   - Start command: `node server.js`
   - Set environment variables:
     - `DATABASE_URL` — Neon pooled connection string
     - `JWT_SECRET` — `openssl rand -hex 32`
     - `ALLOWED_ORIGINS` — your Render URL (e.g. `https://yourapp.onrender.com`)

### After deploy
1. Run `DATABASE_URL='your-neon-connection-string' npm run db:push` once to create tables
2. Open `https://yourapp.onrender.com/api/health` — should return `{"ok":true,"db":true}`
3. Sign up at `https://yourapp.onrender.com/signup`

---

## Optional: Vercel frontend + Render API

This is only needed if you deliberately want the frontend and API on different
hosts. Set `VITE_API_URL=https://your-api.onrender.com` in Vercel (it is baked
into the frontend during build), and set Render's `ALLOWED_ORIGINS` to your
exact Vercel frontend URL. Redeploy both services after changing either value.

## Self-hosted (any Node.js host)

```bash
# 1. Build the frontend
npm run build

# 2. Set environment variables
export DATABASE_URL="postgresql://..."
export JWT_SECRET="your-secret"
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
| `DATABASE_URL` | ✅ | PostgreSQL connection string (Prisma format) |
| `JWT_SECRET` | ✅ | Random secret for JWT signing (`openssl rand -hex 32`) |
| `ALLOWED_ORIGINS` | ❌ | Comma-separated CORS origins (default: allow all) |
| `AUTH_USERNAME_EMAIL_DOMAIN` | ❌ | Internal email domain (default: `users.tradelogger.local`) |
| `RATE_LIMIT_MAX` | ❌ | Max requests per window (default: 120) |
| `RATE_LIMIT_WINDOW_MS` | ❌ | Rate limit window in ms (default: 60000) |
| `PORT` | ❌ | Server port (default: 3000, Render sets this automatically) |
| `VITE_API_URL` | Split deployment only | Render API URL for a Vercel-hosted frontend |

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

1. In MT5: **Tools → Options → Expert Advisors**
2. Enable **Allow WebRequest for listed URL** → add your dashboard URL
3. In the dashboard: **Connections → Create a new connection**
4. Copy the Connection ID and API key into the EA inputs
5. Attach `TradeLogger.mq5` to a chart with Algo Trading enabled

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| `/api/health` → `db: false` | Check `DATABASE_URL`; run `npx prisma db push` |
| Sign up fails | Check `JWT_SECRET` is set |
| MT5 → `err=4014` | URL not whitelisted in MT5 |
| MT5 → `HTTP 401` | Wrong Connection ID or API key |
| MT5 → `HTTP 409` | Connection key already bound to a different MT5 login |
| Dashboard shows no deals | Check EA is attached and Algo Trading is on |
| `403 Forbidden origin` | `ALLOWED_ORIGINS` doesn't include your browser origin |
