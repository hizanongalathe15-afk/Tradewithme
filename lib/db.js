/**
 * Prisma client singleton.
 * Replaces the old Supabase service client.
 */
const { PrismaClient } = require('@prisma/client');

let prisma = null;

function getPrisma() {
  if (prisma) return prisma;
  if (!process.env.DATABASE_URL) {
    throw new Error(
      'Database is not configured. Set DATABASE_URL environment variable.'
    );
  }
  prisma = new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'warn', 'error'] : ['error'],
  });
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
    await p.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

module.exports = { getPrisma, getPrismaOrNull, isDbConfigured, healthCheck };
