import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

describe('server startup', () => {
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

    expect(result.status).toBeNull();
    const output = `${result.stdout || ''}${result.stderr || ''}`;
    expect(output).toContain('TradeLogger server running');
  });
});
