import { describe, it, expect } from 'vitest';
import {
  buildTrades,
  buildSummary,
  buildAdvancedStats,
  buildTimeAnalysis,
  buildSymbolAnalysis,
  buildRiskMetrics,
  applyDealFilters,
} from '../lib/stats.js';

// Sample deal rows (the shape returned by the API after serializeDeal)
const sampleDeals = [
  { connectionId: 'conn_a', ticket: 1, time: 1000, position_id: 100, symbol: 'EURUSD', type: 'BUY', entry: 'IN', volume: 0.1, price: 1.1, profit: 0, commission: -1, swap: 0 },
  { connectionId: 'conn_a', ticket: 2, time: 2000, position_id: 100, symbol: 'EURUSD', type: 'SELL', entry: 'OUT', volume: 0.1, price: 1.12, profit: 20, commission: -1, swap: 0 },
  { connectionId: 'conn_a', ticket: 3, time: 3000, position_id: 101, symbol: 'GOLD', type: 'BUY', entry: 'IN', volume: 0.05, price: 1800, profit: 0, commission: -0.5, swap: 0 },
  { connectionId: 'conn_a', ticket: 4, time: 4000, position_id: 101, symbol: 'GOLD', type: 'SELL', entry: 'OUT', volume: 0.05, price: 1780, profit: -10, commission: -0.5, swap: 0 },
  { connectionId: 'conn_b', ticket: 5, time: 5000, position_id: 102, symbol: 'BTCUSD', type: 'BUY', entry: 'IN', volume: 0.01, price: 40000, profit: 0, commission: -2, swap: 0 },
  { connectionId: 'conn_b', ticket: 6, time: 6000, position_id: 102, symbol: 'BTCUSD', type: 'SELL', entry: 'OUT', volume: 0.01, price: 41000, profit: 10, commission: -2, swap: 0 },
];

describe('stats.buildTrades', () => {
  it('groups deals into closed round-trip trades by position_id', () => {
    const trades = buildTrades(sampleDeals);
    expect(trades).toHaveLength(3);
    expect(trades[0].symbol).toBe('EURUSD');
    expect(trades[0].net).toBe(18); // 20 - 1 - 1
    expect(trades[1].net).toBe(-11); // -10 - 0.5 - 0.5
    expect(trades[2].net).toBe(6); // 10 - 2 - 2
  });
});

describe('stats.buildSummary', () => {
  it('computes core summary metrics', () => {
    const trades = buildTrades(sampleDeals);
    const s = buildSummary(trades);
    expect(s.closedTrades).toBe(3);
    expect(s.wins).toBe(2);
    expect(s.losses).toBe(1);
    expect(s.netProfit).toBe(13); // 18 - 11 + 6
    expect(s.bySymbol).toHaveLength(3);
    expect(s.equityCurve).toHaveLength(3);
  });
});

describe('stats.buildAdvancedStats', () => {
  it('computes drawdown and streaks', () => {
    const trades = buildTrades(sampleDeals);
    const a = buildAdvancedStats(trades);
    expect(a.closedTrades).toBe(3);
    expect(a.maxConsecWins).toBe(1);
    expect(a.maxConsecLosses).toBe(1);
    expect(a.bestTrade).toBe(18);
    expect(a.worstTrade).toBe(-11);
    expect(typeof a.sharpeRatio).toBe('number');
  });
});

describe('stats.buildTimeAnalysis', () => {
  it('produces daily/monthly buckets', () => {
    const trades = buildTrades(sampleDeals);
    const t = buildTimeAnalysis(trades);
    expect(t.daily.length).toBeGreaterThan(0);
    expect(t.monthly.length).toBeGreaterThan(0);
    expect(t.dayOfWeek.length).toBeGreaterThan(0);
    expect(t.bestDay).toBeTruthy();
  });
});

describe('stats.buildSymbolAnalysis', () => {
  it('ranks symbols by net profit', () => {
    const trades = buildTrades(sampleDeals);
    const s = buildSymbolAnalysis(trades);
    expect(s.symbols).toHaveLength(3);
    expect(s.bestSymbol.symbol).toBe('EURUSD');
    expect(s.worstSymbol.symbol).toBe('GOLD');
  });
});

describe('stats.buildRiskMetrics', () => {
  it('computes VaR and exposure', () => {
    const trades = buildTrades(sampleDeals);
    const r = buildRiskMetrics(trades);
    expect(r.totalExposure).toBeCloseTo(0.16, 2); // 0.1 + 0.05 + 0.01
    expect(r.var95).toBeGreaterThan(0);
  });
});

describe('stats.applyDealFilters', () => {
  it('filters by symbol and magic', () => {
    const filtered = applyDealFilters(sampleDeals, { symbol: 'EURUSD' });
    expect(filtered).toHaveLength(2);
    expect(filtered.every((d) => d.symbol === 'EURUSD')).toBe(true);
  });
});

