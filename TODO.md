# Real-time dashboard sync (near-simultaneous with MT5)

## Goal
New trades and account updates should appear on the dashboard almost instantly
after MT5 pushes them, instead of the previous 10s/30s polling.

## Changes
- [x] 1. `src/pages/Dashboard.tsx` — reduced auto-refresh polling from 10s → 2s
- [x] 2. `src/pages/Dashboard.tsx` — updated "Recent MT5 activity" subtitle to "every 2 seconds"
- [x] 3. `TradeLogger/Inputs.mqh` — changed default `InpHeartbeatSeconds` from 30 → 5
- [x] 4. `src/pages/Dashboard.tsx` — updated heartbeat text to "every 5 seconds" (2 places)
- [x] 5. Verified build passes (`npm run build`) — TypeScript + Vite OK
