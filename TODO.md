# TradeLogger — Backend Linking + Vercel Hosting TODO

## Phase A — Code & Config Prep (I do now)
- [x] Read & understand all project files (api, lib, src, schema, EA)
- [x] Verify production build passes (`npm run build` → dist/)
- [x] Update `package.json` — add `engines.node`, vendor chunking
- [x] Create `.gitignore` (node_modules, dist, .env, .vercel)
- [x] Create `.env` from `.env.example` (user fills real Supabase keys)
- [x] Harden `lib/keys.js` — safeEqual length mismatch returns false
- [x] Convert `postcss.config.js` → `postcss.config.cjs` (remove ESM warning)
- [x] Create `DEPLOYMENT.md` — full step-by-step hosting guide
- [x] Add Vite code-splitting (react/charts/supabase/icons chunks) — clean build
- [x] Run full test suite — 19/19 passing

## Phase B — User Steps (Supabase + Vercel accounts)
- [x] User confirms they have Supabase project (schema.sql applied)
- [ ] User provides/fills 3 keys: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
- [x] User confirms Vercel account is ready

## Phase C — Deploy
- [ ] Install Vercel CLI (`npm i -g vercel`)
- [ ] Initialize git repo + initial commit
- [ ] `vercel` → link project → deploy
- [ ] Add env vars to Vercel Project → Settings → Environment Variables
- [ ] Set ALLOWED_ORIGINS to Vercel domain
- [ ] Test `/api/health`, signup, connection creation
- [ ] MT5 EA config: WebRequest whitelist, InpWebServerUrl, InpConnectionId, InpApiKey
- [ ] Attach EA in MT5 → verify live sync

