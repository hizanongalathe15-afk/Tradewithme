/**
 * TradeLogger — Production Express Server for Render
 *
 * Serves the built React frontend (dist/) and the API on the same port.
 * Run: node server.js
 */

const express = require('express');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

// Ensure DATABASE_URL is set
if (!process.env.DATABASE_URL) {
  console.error('FATAL: DATABASE_URL environment variable is required.');
  process.exit(1);
}

// Ensure JWT_SECRET is set
if (!process.env.JWT_SECRET) {
  console.error('FATAL: JWT_SECRET environment variable is required.');
  process.exit(1);
}

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

// Prisma client for health check
let prisma;
try {
  prisma = new PrismaClient({ log: ['error'] });
} catch (err) {
  console.error('Failed to initialize Prisma:', err.message);
  process.exit(1);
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
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down...');
  await prisma.$disconnect();
  process.exit(0);
});
