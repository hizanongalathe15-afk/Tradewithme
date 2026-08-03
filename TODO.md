# Fix: MT5 trades not being stored/displayed on Vercel

## Root cause
In `api/index.js` `handleMt5Deal`, the validated deal payload is spread directly
into `prisma.deal.create()`. The validator returns snake_case keys `order_id` and
`position_id`, but the Prisma `Deal` model uses camelCase `orderId` and `positionId`.
Prisma rejects these unknown fields, so every `/api/deal` POST returns 500 and no
trade is ever saved.

## Steps
- [x] 1. Analyze the MT5 → API → Prisma → dashboard pipeline
- [x] 2. Map snake_case validated fields to Prisma camelCase fields in `handleMt5Deal`
- [x] 3. Add a regression test verifying deal payload keys match the Prisma model
- [x] 4. Run tests (`npm test`) to confirm — 23/23 passing
- [x] 5. Build to confirm TypeScript still passes (`npm run build`) — passes
