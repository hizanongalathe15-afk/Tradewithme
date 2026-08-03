/**
 * TradeLogger — Production Express Server (for local / self-hosted dev).
 *
 * Serves the built React frontend (dist/) and the API on the same port.
 * On Vercel the API runs as serverless functions directly — this server is
 * only needed for local development or self-hosting.
 *
 * Run: node server.js
 */

const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');
const helmet = require('helmet');

function loadEnvFile() {
  const envFilePath = path.join(__dirname, '.env');
  if (!fs.existsSync(envFilePath)) return;

  const lines = fs.readFileSync(envFilePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex === -1) continue;

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();
    if (!process.env[key]) {
      process.env[key] = value.replace(/^['"]|['"]$/g, '');
    }
  }
}

loadEnvFile();

if (!process.env.DATABASE_URL) {
  console.warn('WARN: DATABASE_URL is not set. Database-backed API routes will be unavailable until it is configured.');
}

if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  console.warn('WARN: JWT_SECRET is not set. A temporary secret was generated for this process.');
}

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

// Security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:", "http:"],
      connectSrc: ["'self'", "https:", "http:"],
      fontSrc: ["'self'", "data:"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Prisma client for health check
let prisma = null;
try {
  prisma = process.env.DATABASE_URL ? new PrismaClient({ log: ['error'] }) : null;
} catch (err) {
  console.warn('Prisma client initialization failed:', err.message);
}

// API routes — delegate to the Vercel-compatible handler
const apiHandler = require('./api/index');

app.all('/api/*', (req, res) => {
  // The handler expects a Node http.IncomingMessage/ServerResponse,
  // which Express request/response objects are compatible with.
  apiHandler(req, res);
});

// Serve static files from the React build
const distPath = path.join(__dirname, 'dist');
app.use(express.static(distPath));

// All other routes → React SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`TradeLogger server running on port ${PORT}`);
  console.log(`   API: http://0.0.0.0:${PORT}/api/health`);
  console.log(`   UI:  http://0.0.0.0:${PORT}/`);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down...');
  if (prisma) await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down...');
  if (prisma) await prisma.$disconnect();
  process.exit(0);
});
