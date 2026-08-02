# TradeLogger — Backend Linking + Vercel Hosting TODO

## Phase A — Code & Config Prep
- [x] Read & understand all project files (api, lib, src, schema, EA)
- [x] Verify production build passes (`npm run build` → dist/)
- [x] Update `package.json` — add `engines.node`, vendor chunking
- [x] Create `.gitignore` (node_modules, dist, .env, .vercel)
- [x] Create `.env` with real Supabase keys
- [x] Harden `lib/keys.js` — safeEqual length mismatch returns false
- [x] Convert `postcss.config.js` → `postcss.config.cjs` (remove ESM warning)
- [x] Create `DEPLOYMENT.md` — full step-by-step hosting guide
- [x] Add Vite code-splitting (react/charts/supabase/icons chunks) — clean build
- [x] Run full test suite — 19/19 passing

## Phase B — User Steps (Supabase + Vercel accounts)
- [x] User confirms they have Supabase project (schema.sql applied)
- [x] Real keys configured: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
- [x] User confirms Vercel account is ready

## Phase C — Deploy
- [x] Install Vercel CLI (local devDependency, npx vercel)
- [x] Initialize git repo + initial commit
- [x] `vercel` — link project → deploy
- [x] Add env vars to Vercel Production (3 keys + ALLOWED_ORIGINS)
- [x] Set ALLOWED_ORIGINS to https://tradelogger-web.vercel.app
- [x] Test `/api/health` → `{"ok":true,"db":true}`
- [x] Test signup → user created + schema triggers auto-created profiles & settings rows
- [x] Test CORS preflight → 204 with correct allow-origin
- [x] Redeploy production → https://tradelogger-web.vercel.app

## Remaining (user action — connect MT5)
- [ ] MT5 EA config: Tools→Options→Expert Advisors→Allow WebRequest for https://tradelogger-web.vercel.app
- [ ] Dashboard → Connections → Create connection → copy conn_... + tlk_... key
- [ ] Set InpWebServerUrl / InpConnectionId / InpApiKey in TradeLogger EA
- [ ] Attach EA in MT5 with Algo Trading enabled → verify live sync

