# TradeLogger — Full Production Go-Live Checklist

## Step 1 — Fix schema so deals really save
- [x] Fix `supabase/schema.sql` CHECK constraints (uppercase BUY/SELL, INOUT/OUT_BY, new_trade, connection_deleted, account_mismatch)
- [x] Single schema.sql only (no separate fixes.sql)

## Step 2 — Verify + commit
- [x] `npm run build` passes
- [x] `npm test` passes (21/21)
- [ ] Commit all changes to git


## Step 3 — Apply schema to Supabase
- [ ] Run `supabase/schema.sql` in Supabase SQL Editor (user action)

## Step 4 — Deploy to Vercel
- [ ] Install Vercel CLI (`npm i -g vercel`)
- [ ] `vercel login`
- [ ] `vercel --prod` (or GitHub import)
- [ ] Add 4 env vars in Vercel dashboard
- [ ] Update `ALLOWED_ORIGINS` to include `https://<app>.vercel.app`

## Step 5 — Verify live + MT5
- [ ] `/api/health` returns `db: true`
- [ ] Test signup + create connection
- [ ] Whitelist URL in MT5, set EA inputs, attach EA


