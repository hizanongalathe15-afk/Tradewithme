# TradeLogger — Full Production Deployment Guide

This guide walks you through connecting **Supabase** (database + auth) and deploying to
**Vercel** (frontend + serverless API), then wiring up MetaTrader 5.

---

## Part 1 — Supabase (Database + Auth)

### 1. Create a Supabase project
1. Go to [supabase.com](https://supabase.com) and sign in (free tier is fine).
2. Click **New project**.
   - Pick a name (e.g. `tradelogger`).
   - Set a strong database password and **save it**.
   - Choose a region close to you (e.g. `EU West`, `US East`, etc.).
   - Wait ~2 minutes for provisioning.

### 2. Run the schema
1. In the Supabase dashboard, open **SQL Editor** (left sidebar).
2. Click **New query**, then paste the entire contents of [`supabase/schema.sql`](supabase/schema.sql).
3. Click **Run**.
4. You should see multiple `Success. No rows returned` messages.
5. In **SQL Editor**, verify the tables exist: `profiles`, `mt5_connections`, `deals`,
   `heartbeats`, `notifications`, `settings`, `audit_logs`.

> This schema creates:
> - All tables
> - The `handle_new_user()` trigger that auto-creates a `profile` + `settings` row on signup
> - Row-Level Security (RLS) policies so users can only see/edit their own data

### 3. Copy your API keys
1. In Supabase dashboard, go to **Project Settings → API**.
2. Copy these three values:

| Variable | Where to find it |
|---|---|
| `VITE_SUPABASE_URL` | **Project URL** (e.g. `https://abcdefgh.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | **anon / public** key |
| `SUPABASE_SERVICE_ROLE_KEY` | **service_role** key (⚠️ secret — server only) |

> ⚠️ **Never** put the `service_role` key in browser code. It bypasses Row-Level Security.
> It is only used by the serverless API on Vercel.

### 4. Put keys into the project
Edit the **`.env`** file in the project root and paste your real values:

```env
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR-ANON-KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR-SERVICE-ROLE-KEY
ALLOWED_ORIGINS=http://127.0.0.1:8787,http://localhost:5199
```

You will add the **same** values to Vercel in Part 2 (step 3).

---

## Part 2 — Deploy to Vercel

### Option A — Vercel CLI (recommended)
```bash
# 1. Install the Vercel CLI globally
npm install -g vercel

# 2. Log in (opens browser)
vercel login

# 3. Deploy from the project root (first time links the project)
vercel --prod
```

Follow the prompts:
- **Set up and deploy?** → `Y`
- **Which scope?** → your account
- **Link to existing project?** → `N` (create new)
- **Project name?** → `tradelogger-web`
- **Directory?** → `.` (current dir)
- **Auto-detect framework?** → **Vite** (it detects `vite.config.ts`)

After the first deploy, set env vars (step 3) and redeploy.

### Option B — Git + GitHub import
1. Push this repo to GitHub.
2. In [vercel.com](https://vercel.com), click **Add New → Project**.
3. Import the GitHub repo.
4. Vercel auto-detects **Vite**. Set:
   - **Build command**: `npm run build`
   - **Output directory**: `dist`
5. Add environment variables (step 3), then **Deploy**.

### 3. Environment variables on Vercel
1. In Vercel dashboard → your project → **Settings → Environment Variables**.
2. Add these (same values as `.env`):

| Key | Value |
|---|---|
| `VITE_SUPABASE_URL` | `https://YOUR-PROJECT.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | your anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | your service_role key |
| `ALLOWED_ORIGINS` | `https://your-app.vercel.app` (your deployed domain) |

> `VITE_`-prefixed vars are baked into the frontend at build time, so you must
> **redeploy** after changing them.

3. Click **Redeploy** (Deployments → ⋯ → Redeploy).

### 4. Verify the deployment
Open your Vercel URL:
```
https://your-app.vercel.app/api/health
```
Expected response:
```json
{ "ok": true, "db": true, "ts": 1700000000 }
```

- `db: true` means the serverless API can reach Supabase.
- Sign up at `https://your-app.vercel.app/signup` and confirm the email.
- Create a connection at `/connections` — this tests the service-role key + RLS.

---

## Part 3 — Connect MetaTrader 5

### 1. Allow WebRequest
1. In MT5: **Tools → Options → Expert Advisors**.
2. Tick **Allow WebRequest for listed URL**.
3. Click **Add** and paste your exact Vercel URL (no trailing slash):
   ```
   https://your-app.vercel.app
   ```
4. Click **OK**.

### 2. Create a connection in the dashboard
1. Open `https://your-app.vercel.app/connections`.
2. Click **Generate key**, give it a name.
3. Copy the **Connection ID** (`conn_...`) and **API key** (`tlk_...`).
   > The key is shown **once**. If you lose it, use **Rotate key**.

### 3. Configure the EA inputs
Open `TradeLogger/Inputs.mqh` and set:

```mql
InpUseWebLogger    = true
InpWebServerUrl    = "https://your-app.vercel.app"
InpConnectionId    = "conn_xxxxxxxxxxxxxxxxxxxxxxxx"
InpApiKey          = "tlk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
InpSyncHistoryOnStart = true
InpHeartbeatSeconds   = 30
```

### 4. Attach the EA
1. In MT5, drag `TradeLogger.mq5` onto a chart.
2. Confirm inputs, tick **Algo Trading** on (the button in the toolbar).
3. Within ~30s the dashboard shows:
   - Connection status → **online**
   - Account → **verified** (first heartbeat binds the MT5 account)
   - Historical deals start syncing

---

## Part 4 — Custom domain (optional)
1. In Vercel → project → **Settings → Domains**.
2. Add your domain and follow the DNS instructions.
3. Update `ALLOWED_ORIGINS` to include the custom domain.
4. Update `InpWebServerUrl` in the EA to the new domain and re-whitelist it in MT5.

---

## Part 5 — Ongoing operations

### Backups
- Supabase has automatic daily backups on paid plans.
- On the free tier, use **Database → Backups** or periodically export via
  `supabase db dump`.

### Uptime / error monitoring
- Vercel provides deployment logs: **Project → Deployments → ⋯ → View Logs**.
- Add [Better Stack](https://betterstack.com) or [UptimeRobot](https://uptimerobot.com)
  to ping `/api/health` every minute.

### Updating
```bash
npm run build          # local sanity check
vercel --prod          # redeploy
```

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| `/api/health` → `db: false` | Check `SUPABASE_SERVICE_ROLE_KEY` + `VITE_SUPABASE_URL` on Vercel; run `supabase/schema.sql` |
| `Sign up` → "Supabase is not configured" | `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` missing or wrong; redeploy after adding |
| MT5 → `err=4014` | URL not whitelisted in MT5 → Tools → Options → Expert Advisors → Allow WebRequest |
| MT5 → `HTTP 401` | Wrong `InpConnectionId` / `InpApiKey`, or connection disabled/revoked |
| MT5 → `HTTP 409 Account mismatch` | Connection key already bound to a different MT5 login; rotate the key |
| Dashboard shows no deals | Check the EA is attached, Algo Trading is on, and the connection is verified |
| `403 Forbidden origin` | `ALLOWED_ORIGINS` on Vercel doesn't include your current browser origin |

---

## Security checklist
- [ ] `service_role` key is **only** in Vercel env vars, never in browser code
- [ ] `ALLOWED_ORIGINS` set to your deployed domains
- [ ] MT5 API keys are hashed in the DB (SHA-256) — verified in `lib/keys.js`
- [ ] HTTPS everywhere (Vercel provides it automatically)
- [ ] Database password is strong and stored in a password manager

