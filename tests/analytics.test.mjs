import { describe, it, expect } from 'vitest';
import { computeTradeStats } from '../lib/analytics.js';

describe('analytics', () => {
  it('computes win rate, expectancy, and profit factor from mixed trades', () => {
    const trades = [
      { net: 120, symbol: 'EURUSD', durationMin: 35 },
      { net: -80, symbol: 'EURUSD', durationMin: 50 },
      { net: 45, symbol: 'GOLD', durationMin: 20 },
    ];

    const stats = computeTradeStats(trades);

    expect(stats.closedTrades).toBe(3);
    expect(stats.winRatePct).toBe(66.66666666666666);
    expect(stats.expectancy).toBe(28.333333333333332);
    expect(stats.profitFactor).toBe(2.0625);
  });
});

