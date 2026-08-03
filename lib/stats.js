/**
 * Pure analytics functions for the multi-user dashboard.
 * All functions operate on an array of deal rows already scoped to one user.
 */

const CLOSING_ENTRIES = new Set(['OUT', 'INOUT', 'OUT_BY']);
const OPENING_ENTRIES = new Set(['IN', 'INOUT']);

function isTrade(r) {
  return r && (r.type === 'BUY' || r.type === 'SELL');
}

function toNumber(v) {
  return typeof v === 'bigint' ? Number(v) : v;
}

function normalizeDeal(r) {
  if (!r || typeof r !== 'object') return r;
  const out = { ...r };
  for (const key of Object.keys(out)) {
    if (typeof out[key] === 'bigint') {
      out[key] = Number(out[key]);
    }
  }
  return out;
}

function netOf(r) {
  return (r.profit || 0) + (r.swap || 0) + (r.commission || 0) + (r.fee || 0);
}

/**
 * Group raw deals into closed round-trip trades (by position_id).
 * Returns an array of trade objects.
 */
function buildTrades(deals) {
  const dealsArr = Array.isArray(deals) ? deals.filter(isTrade).map(normalizeDeal) : [];

  // Collect unique closing positions in chronological order
  const seen = new Set();
  const closedPositions = [];
  const sorted = [...dealsArr].sort((a, b) => (a.time || 0) - (b.time || 0));
  for (const r of sorted) {
    if (CLOSING_ENTRIES.has(r.entry) && r.position_id && !seen.has(r.position_id)) {
      seen.add(r.position_id);
      closedPositions.push(r.position_id);
    }
  }

  const trades = [];
  for (const pos of closedPositions) {
    const posDeals = dealsArr.filter((r) => r.position_id === pos);
    const openDeal = posDeals.find((r) => OPENING_ENTRIES.has(r.entry));
    const closeDeal = posDeals.find((r) => CLOSING_ENTRIES.has(r.entry));
    const net = posDeals.reduce((sum, r) => sum + netOf(r), 0);
    const vol = posDeals
      .filter((r) => OPENING_ENTRIES.has(r.entry))
      .reduce((sum, r) => sum + (r.volume || 0), 0);
    const openTime = openDeal ? openDeal.time : null;
    const closeTime = closeDeal ? closeDeal.time : null;
    const durationMin = openTime && closeTime ? Math.max(0, (closeTime - openTime) / 60) : 0;
    const symbol = posDeals[0]?.symbol || 'UNKNOWN';
    const magic = posDeals[0]?.magic || 0;

    trades.push({
      id: pos,
      symbol,
      magic,
      net,
      vol,
      openTime,
      closeTime,
      durationMin,
      type: openDeal?.type || '',
      entry: openDeal?.entry || '',
      isWin: net > 0,
      isLoss: net < 0,
      isBreakeven: net === 0,
    });
  }

  trades.sort((a, b) => (a.closeTime || 0) - (b.closeTime || 0));
  return trades;
}

function buildSummary(trades, floatingPl = 0) {
  const closed = trades;
  const wins = closed.filter((t) => t.isWin);
  const losses = closed.filter((t) => t.isLoss);
  const breakeven = closed.filter((t) => t.isBreakeven);

  const netProfit = closed.reduce((s, t) => s + t.net, 0);
  const grossProfit = wins.reduce((s, t) => s + t.net, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.net, 0));
  const totalVolume = closed.reduce((s, t) => s + t.vol, 0);

  const bySymbol = new Map();
  let running = 0;
  const equityCurve = [];

  for (const t of closed) {
    running += t.net;
    equityCurve.push({ time: t.closeTime, equity: Math.round(running * 100) / 100 });
    if (!bySymbol.has(t.symbol)) bySymbol.set(t.symbol, { symbol: t.symbol, trades: 0, net: 0, wins: 0 });
    const bs = bySymbol.get(t.symbol);
    bs.trades += 1;
    bs.net = Math.round((bs.net + t.net) * 100) / 100;
    if (t.isWin) bs.wins += 1;
  }

  if (floatingPl !== 0) {
    if (closed.length > 0) {
      const lastTime = closed[closed.length - 1].closeTime || Math.floor(Date.now() / 1000);
      equityCurve.push({ time: lastTime, equity: Math.round((running + floatingPl) * 100) / 100 });
    } else {
      equityCurve.push({ time: Math.floor(Date.now() / 1000), equity: Math.round(floatingPl * 100) / 100 });
    }
  }

  return {
    deals: closed.length,
    closedTrades: closed.length,
    wins: wins.length,
    losses: losses.length,
    breakeven: breakeven.length,
    netProfit: Math.round(netProfit * 100) / 100,
    grossProfit: Math.round(grossProfit * 100) / 100,
    grossLoss: Math.round(grossLoss * 100) / 100,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 999.99 : 0,
    winRatePct: closed.length ? (100 * wins.length) / closed.length : 0,
    avgWin: wins.length ? grossProfit / wins.length : 0,
    avgLoss: losses.length ? grossLoss / losses.length : 0,
    largestWin: wins.length ? Math.max(...wins.map((t) => t.net)) : 0,
    largestLoss: losses.length ? Math.min(...losses.map((t) => t.net)) : 0,
    totalVolume: Math.round(totalVolume * 100) / 100,
    expectancy: closed.length ? netProfit / closed.length : 0,
    bySymbol: Array.from(bySymbol.values()).sort((a, b) => b.net - a.net),
    equityCurve,
  };
}

function buildAdvancedStats(trades) {
  const closed = trades;
  const wins = closed.filter((t) => t.isWin);
  const losses = closed.filter((t) => t.isLoss);

  const netProfit = closed.reduce((s, t) => s + t.net, 0);
  const grossProfit = wins.reduce((s, t) => s + t.net, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.net, 0));

  // Drawdown
  let peak = 0;
  let maxDrawdown = 0;
  let maxDrawdownEnd = null;
  let running = 0;
  for (const t of closed) {
    running += t.net;
    peak = Math.max(peak, running);
    const dd = peak - running;
    if (dd > maxDrawdown) {
      maxDrawdown = dd;
      maxDrawdownEnd = t.closeTime;
    }
  }

  // Streaks
  let maxConsecWins = 0;
  let maxConsecLosses = 0;
  let cur = 0;
  for (const t of closed) {
    if (t.isWin) {
      cur = cur > 0 ? cur + 1 : 1;
      maxConsecWins = Math.max(maxConsecWins, cur);
    } else if (t.isLoss) {
      cur = cur < 0 ? cur - 1 : -1;
      maxConsecLosses = Math.max(maxConsecLosses, -cur);
    } else {
      cur = 0;
    }
  }

  // Duration
  const durations = closed.filter((t) => t.durationMin > 0).map((t) => t.durationMin);
  const avgDurationMin = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;

  // Sharpe (per-trade, annualized approximation)
  const returns = closed.map((t) => t.net);
  const mean = returns.length ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
  const variance = returns.length > 1
    ? returns.reduce((s, r) => s + (r - mean) ** 2, 0) / (returns.length - 1)
    : 0;
  const stdDev = Math.sqrt(variance);
  const sharpeRatio = stdDev > 0 ? (mean / stdDev) * Math.sqrt(closed.length) : 0;

  const bySymbol = new Map();
  for (const t of closed) {
    if (!bySymbol.has(t.symbol)) bySymbol.set(t.symbol, { symbol: t.symbol, trades: 0, net: 0, wins: 0, losses: 0, totalVolume: 0 });
    const bs = bySymbol.get(t.symbol);
    bs.trades += 1;
    bs.net += t.net;
    bs.totalVolume += t.vol;
    if (t.isWin) bs.wins += 1;
    else if (t.isLoss) bs.losses += 1;
  }

  return {
    closedTrades: closed.length,
    wins: wins.length,
    losses: losses.length,
    breakeven: closed.filter((t) => t.isBreakeven).length,
    winRatePct: closed.length ? (100 * wins.length) / closed.length : 0,
    avgWin: wins.length ? grossProfit / wins.length : 0,
    avgLoss: losses.length ? grossLoss / losses.length : 0,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 999.99 : 0,
    expectancy: closed.length ? netProfit / closed.length : 0,
    largestWin: wins.length ? Math.max(...wins.map((t) => t.net)) : 0,
    largestLoss: losses.length ? Math.min(...losses.map((t) => t.net)) : 0,
    bestTrade: closed.length ? Math.max(...closed.map((t) => t.net)) : 0,
    worstTrade: closed.length ? Math.min(...closed.map((t) => t.net)) : 0,
    maxDrawdown: Math.round(maxDrawdown * 100) / 100,
    maxDrawdownEnd,
    recoveryFactor: maxDrawdown > 0 && netProfit > 0 ? netProfit / maxDrawdown : 0,
    maxConsecWins,
    maxConsecLosses,
    avgDurationMin,
    sharpeRatio,
    netProfit: Math.round(netProfit * 100) / 100,
    bySymbol: Array.from(bySymbol.values()).sort((a, b) => b.net - a.net),
  };
}

function buildTimeAnalysis(trades) {
  const dailyPnl = new Map();
  const hourlyPnl = new Map();
  const weeklyPnl = new Map();
  const monthlyPnl = new Map();
  const hourlyWin = new Map();
  const hourlyTotal = new Map();
  const dayOfWeekPnl = new Map();
  const dayOfWeekTotal = new Map();

  for (const t of trades) {
    const closeTime = t.closeTime;
    if (!closeTime) continue;
    const d = new Date(closeTime * 1000);
    const dayKey = d.toISOString().split('T')[0];
    const hourKey = d.getUTCHours();
    const weekKey = isoWeekKey(d);
    const monthKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const dowKey = d.getUTCDay();

    dailyPnl.set(dayKey, (dailyPnl.get(dayKey) || 0) + t.net);
    hourlyPnl.set(hourKey, (hourlyPnl.get(hourKey) || 0) + t.net);
    weeklyPnl.set(weekKey, (weeklyPnl.get(weekKey) || 0) + t.net);
    monthlyPnl.set(monthKey, (monthlyPnl.get(monthKey) || 0) + t.net);
    dayOfWeekPnl.set(dowKey, (dayOfWeekPnl.get(dowKey) || 0) + t.net);
    dayOfWeekTotal.set(dowKey, (dayOfWeekTotal.get(dowKey) || 0) + 1);

    hourlyTotal.set(hourKey, (hourlyTotal.get(hourKey) || 0) + 1);
    if (t.isWin) hourlyWin.set(hourKey, (hourlyWin.get(hourKey) || 0) + 1);
  }

  const bestHours = Array.from(hourlyPnl.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([hour, profit]) => ({
      hour,
      profit: Math.round(profit * 100) / 100,
      winrate: hourlyTotal.get(hour) ? Math.round((hourlyWin.get(hour) / hourlyTotal.get(hour)) * 1000) / 10 : 0,
      trades: hourlyTotal.get(hour) || 0,
    }));

  const dailyBars = Array.from(dailyPnl.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, profit]) => ({ date, profit: Math.round(profit * 100) / 100, win: profit > 0, loss: profit < 0 }));

  const monthlyBars = Array.from(monthlyPnl.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, profit]) => ({ month, profit: Math.round(profit * 100) / 100 }));

  const dowNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayOfWeek = Array.from(dayOfWeekPnl.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([dow, profit]) => ({ day: dowNames[dow], profit: Math.round(profit * 100) / 100, trades: dayOfWeekTotal.get(dow) || 0 }));

  return {
    daily: dailyBars,
    hourly: bestHours,
    weekly: Array.from(weeklyPnl.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([week, profit]) => ({ week, profit: Math.round(profit * 100) / 100 })),
    monthly: monthlyBars,
    dayOfWeek,
    bestDay: dayOfWeek.length ? dayOfWeek.reduce((a, b) => (a.profit > b.profit ? a : b)) : null,
    worstDay: dayOfWeek.length ? dayOfWeek.reduce((a, b) => (a.profit < b.profit ? a : b)) : null,
    bestMonth: monthlyBars.length ? monthlyBars.reduce((a, b) => (a.profit > b.profit ? a : b)) : null,
    worstMonth: monthlyBars.length ? monthlyBars.reduce((a, b) => (a.profit < b.profit ? a : b)) : null,
  };
}

function isoWeekKey(d) {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function buildSymbolAnalysis(trades) {
  const bySymbol = new Map();
  for (const t of trades) {
    if (!bySymbol.has(t.symbol)) bySymbol.set(t.symbol, { symbol: t.symbol, trades: 0, net: 0, wins: 0, losses: 0, totalVolume: 0 });
    const bs = bySymbol.get(t.symbol);
    bs.trades += 1;
    bs.net = Math.round((bs.net + t.net) * 100) / 100;
    bs.totalVolume += t.vol;
    if (t.isWin) bs.wins += 1;
    else if (t.isLoss) bs.losses += 1;
  }

  const symbols = Array.from(bySymbol.values()).sort((a, b) => b.net - a.net);
  return {
    symbols,
    bestSymbol: symbols.length ? symbols[0] : null,
    worstSymbol: symbols.length ? symbols[symbols.length - 1] : null,
    totalVolume: symbols.reduce((s, x) => s + x.totalVolume, 0),
    sortedByVol: [...symbols].sort((a, b) => b.totalVolume - a.totalVolume),
  };
}

function buildRiskMetrics(trades, openPositions = 0) {
  let totalRisk = 0;
  let totalExposure = 0;
  let maxTheoreticalLoss = 0;

  for (const t of trades) {
    totalExposure += t.vol;
    if (t.net < 0) totalRisk += -t.net;
    maxTheoreticalLoss += Math.abs(t.net);
  }

  const nets = trades.map((t) => t.net);
  const var95 = computeVaR(nets, 0.95);
  const var99 = computeVaR(nets, 0.99);

  const avgTradeRisk = trades.length ? totalRisk / trades.length : 0;
  const riskPerTrade = totalExposure > 0 ? (totalRisk / totalExposure) * 100 : 0;

  return {
    totalExposure: Math.round(totalExposure * 100) / 100,
    totalRisk: Math.round(totalRisk * 100) / 100,
    maxTheoreticalLoss: Math.round(maxTheoreticalLoss * 100) / 100,
    riskPerTrade: Math.round(riskPerTrade * 100) / 100,
    avgTradeRisk: Math.round(avgTradeRisk * 100) / 100,
    var95: Math.round(var95 * 100) / 100,
    var99: Math.round(var99 * 100) / 100,
    openPositions,
    correlatedPositions: 0,
  };
}

function computeVaR(trades, confidence) {
  if (trades.length < 2) return 0;
  const sorted = [...trades].sort((a, b) => a - b);
  const index = Math.ceil((1 - confidence) * sorted.length) - 1;
  return Math.abs(sorted[Math.max(0, index)]);
}

/**
 * Apply filters to raw deal rows.
 */
function applyDealFilters(deals, { from, to, symbol, magic, connectionId } = {}) {
  let rows = deals.filter(isTrade);
  if (from != null) rows = rows.filter((r) => r.time >= from);
  if (to != null) rows = rows.filter((r) => r.time <= to);
  if (symbol) rows = rows.filter((r) => (r.symbol || '').toUpperCase() === symbol.toUpperCase());
  if (magic != null) rows = rows.filter((r) => r.magic != null && magic != null && Number(r.magic) === Number(magic));
  if (connectionId) rows = rows.filter((r) => r.connectionId === connectionId);
  return rows;
}

module.exports = {
  buildTrades,
  buildSummary,
  buildAdvancedStats,
  buildTimeAnalysis,
  buildSymbolAnalysis,
  buildRiskMetrics,
  applyDealFilters,
  computeVaR,
  CLOSING_ENTRIES,
  OPENING_ENTRIES,
  netOf,
};

