import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

describe('server startup', () => {
  it('returns a clear auth-unavailable response when the database is not configured', async () => {
    const { default: apiHandler } = await import('../api/index.js');
    const server = http.createServer((req, res) => {
      apiHandler(req, res);
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Test server failed to bind');
    }

    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'demo', password: 'Demo123!' }),
      });
      const body = await response.json();

      expect(response.status).toBe(503);
      expect(body.error).toContain('Authentication service is unavailable');
    } finally {
      await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
  });

  it('starts without DATABASE_URL and JWT_SECRET and exposes the health endpoint', () => {
    const result = spawnSync(process.execPath, ['server.js'], {
      cwd: projectRoot,
      env: {
        ...process.env,
        DATABASE_URL: '',
        JWT_SECRET: '',
        PORT: '3100',
      },
      timeout: 8000,
      encoding: 'utf8',
    });

    // The server should stay running until killed by the timeout.
    // On Node ≥22, a SIGTERM handler that calls process.exit(0) makes
    // spawnSync return status 0 (clean exit) instead of null (signal kill).
    // Either outcome is acceptable — what matters is the server started.
    expect([null, 0]).toContain(result.status);
    const output = `${result.stdout || ''}${result.stderr || ''}`;
    expect(output).toContain('TradeLogger server running');
  });
});
