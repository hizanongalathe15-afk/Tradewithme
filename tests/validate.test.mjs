import { describe, it, expect } from 'vitest';
import { validateDealPayload, validateHeartbeatPayload } from '../lib/validate.js';

describe('validate.validateDealPayload', () => {
  it('accepts a valid BUY deal', () => {
    const result = validateDealPayload({
      ticket: 42,
      time: 1700000000,
      order: 1,
      position: 99,
      symbol: 'eurusd',
      magic: 123,
      type: 'buy',
      entry: 'in',
      volume: 0.1,
      price: 1.2345,
      profit: 12.5,
      commission: -1,
      swap: 0,
      reason: 'client',
    });
    expect(result.ok).toBe(true);
    expect(result.deal.symbol).toBe('EURUSD');
    expect(result.deal.type).toBe('BUY');
    expect(result.deal.entry).toBe('IN');
  });

  it('rejects a payload without a ticket', () => {
    const result = validateDealPayload({ type: 'BUY' });
    expect(result.ok).toBe(false);
  });

  it('rejects non-trade deal types', () => {
    const result = validateDealPayload({ ticket: 1, type: 'BALANCE' });
    expect(result.ok).toBe(false);
  });

  it('rejects invalid entry types', () => {
    const result = validateDealPayload({ ticket: 1, type: 'BUY', entry: 'WEIRD' });
    expect(result.ok).toBe(false);
  });

  it('returns keys that can be mapped to the Prisma Deal model', () => {
    const result = validateDealPayload({
      ticket: 42,
      time: 1700000000,
      order: 1,
      position: 99,
      symbol: 'eurusd',
      magic: 123,
      type: 'buy',
      entry: 'in',
      volume: 0.1,
      price: 1.2345,
      profit: 12.5,
      commission: -1,
      swap: 0,
      reason: 'client',
    });
    expect(result.ok).toBe(true);

    // The Prisma Deal model uses camelCase. The validator returns snake_case
    // for these two, which handleMt5Deal renames to orderId/positionId and
    // deletes the snake_case keys.
    const deal = {
      ...result.deal,
      orderId: result.deal.order_id,
      positionId: result.deal.position_id,
    };
    delete deal.order_id;
    delete deal.position_id;
    expect(deal.orderId).toBe(1);
    expect(deal.positionId).toBe(99);

    // Every other key must be a valid Prisma Deal field (no snake_case leftovers).
    const prismaDealFields = new Set([
      'ticket', 'time', 'orderId', 'positionId', 'symbol', 'magic', 'type',
      'entry', 'volume', 'price', 'sl', 'tp', 'profit', 'commission', 'swap',
      'fee', 'comment', 'reason',
    ]);
    for (const key of Object.keys(deal)) {
      expect(prismaDealFields.has(key)).toBe(true);
    }
  });
});

describe('validate.validateHeartbeatPayload', () => {
  it('accepts a valid heartbeat with account info', () => {
    const result = validateHeartbeatPayload({
      terminal: 'MetaTrader 5',
      ea_version: '2.1.0',
      terminal_version: '4100',
      syncedDeals: 25,
      initialDeposit: 10000,
      positions: [{
        ticket: 987,
        position_id: 654,
        symbol: 'eurusd',
        type: 'buy',
        volume: 0.1,
        price: 1.08,
        profit: 12.34,
        time: 1700000000,
      }],
      account: {
        login: 12345,
        server: 'ICMarkets-MT5',
        company: 'IC Markets',
        currency: 'USD',
        balance: 10000,
        equity: 10100,
        margin: 500,
        marginFree: 9600,
        marginLevel: 2020,
        leverage: 500,
      },
    });
    expect(result.ok).toBe(true);
    expect(result.heartbeat.account.login).toBe(12345);
    expect(result.heartbeat.account.marginLevel).toBe(2020);
    expect(result.heartbeat.initial_deposit).toBe(10000);
    expect(result.heartbeat.positions).toEqual([expect.objectContaining({ symbol: 'EURUSD', profit: 12.34 })]);
  });

  it('tolerates missing optional fields', () => {
    const result = validateHeartbeatPayload({ account: {} });
    expect(result.ok).toBe(true);
    expect(result.heartbeat.terminal).toBe('MetaTrader 5');
  });
});
