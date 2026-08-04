/**
 * Prisma client singleton.
 * Replaces the old Supabase service client.
 *
 * Includes retry logic for transient connection failures that occur when
 * Neon serverless databases auto-pause between requests.
 */
const { PrismaClient } = require('@prisma/client');

let prisma = null;
let warmupPromise = null;

function isConnectionError(err) {
  if (!err) return false;
  const msg = (err.message || '').toLowerCase();
  const code = err.code;
  return (
    msg.includes("can't reach database server") ||
    msg.includes('connection refused') ||
    msg.includes('econnrefused') ||
    msg.includes('etimedout') ||
    msg.includes('timed out') ||
    code === 'P1001'
  );
}

async function withDbRetry(fn, retries = 3, baseDelayMs = 1000) {
  let lastErr;
  let delay = baseDelayMs;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < retries && isConnectionError(err)) {
        console.warn(`[db] Connection error (attempt ${attempt}/${retries}): retrying in ${delay}ms...`);
        await new Promise((r) => setTimeout(r, delay));
        delay *= 2;
      } else {
        throw err;
      }
    }
  }
  throw lastErr;
}

async function warmupDb() {
  if (!warmupPromise) {
    warmupPromise = withDbRetry(async () => {
      const p = getPrisma();
      await p.$queryRaw`SELECT 1`;
    }, 3, 1000);
  }
  return warmupPromise;
}

function getPrisma() {
  if (prisma) return prisma;
  if (!process.env.DATABASE_URL) {
    throw new Error(
      'Database is not configured. Set DATABASE_URL environment variable.'
    );
  }
  const client = new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'warn', 'error'] : ['error'],
  }).$extends({
    query: {
      $all: {
        $all: async (params, next) => {
          return withDbRetry(() => next(params), 2, 1000);
        },
      },
    },
  });

  prisma = client;
  return prisma;
}

function getPrismaOrNull() {
  try {
    return getPrisma();
  } catch {
    return null;
  }
}

function isDbConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

async function healthCheck() {
  try {
    const p = getPrisma();
    await withDbRetry(async () => p.$queryRaw`SELECT 1`, 2, 500);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  getPrisma,
  getPrismaOrNull,
  isDbConfigured,
  healthCheck,
  warmupDb,
  withDbRetry,
};

