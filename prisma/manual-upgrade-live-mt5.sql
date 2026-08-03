-- Run this once against the production PostgreSQL database before or alongside
-- deploying the live-MT5 dashboard update. It is safe to re-run.

ALTER TABLE "mt5_connections"
  ADD COLUMN IF NOT EXISTS "initial_balance" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "initial_balance_at" TIMESTAMP(3);

ALTER TABLE "heartbeats"
  ADD COLUMN IF NOT EXISTS "positions" JSONB;
