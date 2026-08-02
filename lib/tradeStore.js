const fs = require('fs');
const path = require('path');
const { Redis } = require('@upstash/redis');

const CLOSING_ENTRIES = new Set(['OUT', 'INOUT', 'OUT_BY']);
const OPENING_ENTRIES = new Set(['IN', 'INOUT']);

class TradeStore {
  constructor(options = {}) {
    this.deals = new Map();
    this.initialized = false;
    this.initializing = null;
    this.dataFilePath = options.dataFilePath || path.join(process.cwd(), 'data', 'tradelog.json');
    this.redis = options.redis || null;

    if (!this.redis && process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
      this.redis = new Redis({
        url: process.env.KV_REST_API_URL,
        token: process.env.KV_REST_API_TOKEN,
      });
    }
  }

  async init() {
    if (this.initialized) return;
    if (this.initializing) return this.initializing;

    this.initializing = (async () => {
      try {
        if (this.redis) {
          const raw = await this.redis.get('tradelogger:deals');
          if (raw) {
            const arr = Array.isArray(raw) ? raw : JSON.parse(raw);
            for (const d of arr) this.deals.set(d.ticket, d);
          }
        } else {
          this.loadFromDisk();
        }
      } catch (err) {
        console.warn('TradeStore init warning:', err.message);
      }
      this.initialized = true;
    })();

    return this.initializing;
  }

  loadFromDisk() {
    try {
      const raw = fs.readFileSync(this.dataFilePath, 'utf8');
      const arr = JSON.parse(raw);
      for (const d of arr) this.deals.set(d.ticket, d);
    } catch (err) {
      if (err.code !== 'ENOENT') console.warn('Could not read data file:', err.message);
    }
  }

  async persist() {
    const arr = Array.from(this.deals.values());

    if (this.redis) {
      try {
        await this.redis.set('tradelogger:deals', arr);
        return;
      } catch (err) {
        console.warn('Could not persist to Redis:', err.message);
      }
    }

    fs.mkdirSync(path.dirname(this.dataFilePath), { recursive: true });
    fs.writeFileSync(this.dataFilePath, JSON.stringify(arr, null, 2), 'utf8');
  }

  async insertDeal(d) {
    await this.init();
    const ticket = d.ticket;
    if (ticket === undefined || ticket === null) throw new Error('missing ticket');
    if (this.deals.has(ticket)) return false;

    this.deals.set(ticket, {
      ticket,
      time: d.time ?? null,
      order: d.order ?? null,
      position: d.position ?? null,
      symbol: d.symbol ?? null,
      magic: d.magic ?? null,
      type: d.type ?? null,
      entry: d.entry ?? null,
      volume: d.volume ?? null,
      price: d.price ?? null,
      sl: d.sl ?? null,
      tp: d.tp ?? null,
      profit: d.profit ?? null,
      commission: d.commission ?? null,
      swap: d.swap ?? null,
      fee: d.fee ?? null,
      comment: d.comment ?? null,
      reason: d.reason ?? null,
      received_at: Math.floor(Date.now() / 1000),
    });

    await this.persist();
    return true;
  }

  async recordHeartbeat(data = {}) {
    await this.init();
    const heartbeat = {
      time: Math.floor(Date.now() / 1000),
      terminal: String(data.terminal || 'MetaTrader 5'),
      syncedDeals: Number(data.syncedDeals || 0),
      account: {
        login: String(data.account?.login || ''),
        server: String(data.account?.server || ''),
        company: String(data.account?.company || ''),
        currency: String(data.account?.currency || 'USD'),
        balance: Number(data.account?.balance || 0),
        equity: Number(data.account?.equity || 0),
        marginFree: Number(data.account?.marginFree || 0),
      },
    };
    this.heartbeat = heartbeat;
    if (this.redis) await this.redis.set('tradelogger:heartbeat', heartbeat);
    return heartbeat;
  }

  async getHeartbeat() {
    await this.init();
    if (this.redis) {
      const stored = await this.redis.get('tradelogger:heartbeat');
      if (stored) return typeof stored === 'string' ? JSON.parse(stored) : stored;
    }
    return this.heartbeat || null;
  }

  async fetchDeals({ from, to, symbol, magic, limit = 500 } = {}) {
    await this.init();
    let rows = Array.from(this.deals.values()).filter((r) => r.type === 'BUY' || r.type === 'SELL');
    if (from != null) rows = rows.filter((r) => r.time >= from);
    if (to != null) rows = rows.filter((r) => r.time <= to);
    if (symbol) rows = rows.filter((r) => r.symbol === symbol);
    if (magic != null) rows = rows.filter((r) => r.magic === magic);
    rows.sort((a, b) => b.time - a.time);
    return rows.slice(0, limit);
  }

  async fetchAllDeals({ from, to, symbol, magic } = {}) {
    await this.init();
    let rows = Array.from(this.deals.values()).filter((r) => r.type === 'BUY' || r.type === 'SELL');
    if (from != null) rows = rows.filter((r) => r.time >= from);
    if (to != null) rows = rows.filter((r) => r.time <= to);
    if (symbol) rows = rows.filter((r) => r.symbol === symbol);
    if (magic != null) rows = rows.filter((r) => r.magic === magic);
    rows.sort((a, b) => b.time - a.time);
    return rows;
  }

  _closedPositions(deals) {
    const seen = new Set();
    const closedPositions = [];
    for (const r of deals) {
      if (CLOSING_ENTRIES.has(r.entry) && !seen.has(r.position)) {
        seen.add(r.position);
        closedPositions.push(r.position);
      }
    }
    return closedPositions;
  }

  _positionNet(deals, posId, symbolFilter, magicFilter) {
    let posDeals = deals.filter(
      (r) => r.position === posId && (r.type === 'BUY' || r.type === 'SELL')
    );
    if (symbolFilter) posDeals = posDeals.filter((r) => r.symbol === symbolFilter);
    if (magicFilter != null) posDeals = posDeals.filter((r) => r.magic === magicFilter);

    const net = posDeals.reduce(
      (sum, r) => sum + (r.profit || 0) + (r.swap || 0) + (r.commission || 0) + (r.fee || 0),
      0
    );
    const vol = posDeals
      .filter((r) => OPENING_ENTRIES.has(r.entry))
      .reduce((sum, r) => sum + (r.volume || 0), 0);
    const closeTime = Math.max(...posDeals.map((r) => r.time || 0));
    const posSymbol = posDeals[0]?.symbol || 'UNKNOWN';

    return { net, vol, closeTime, posSymbol, posDeals };
  }

  async buildSummary({ from, to, symbol, magic } = {}) {
    await this.init();
    let windowDeals = Array.from(this.deals.values()).filter(
      (r) => (r.type === 'BUY' || r.type === 'SELL') && r.time >= from && r.time <= to
    );
    if (symbol) windowDeals = windowDeals.filter((r) => r.symbol === symbol);
    if (magic != null) windowDeals = windowDeals.filter((r) => r.magic === magic);

    const dealsCount = windowDeals.length;
    const closedPositions = this._closedPositions(windowDeals);

    const s = {
      from,
      to,
      deals: dealsCount,
      closedTrades: 0,
      wins: 0,
      losses: 0,
      breakeven: 0,
      netProfit: 0,
      grossProfit: 0,
      grossLoss: 0,
      profitFactor: 0,
      winRatePct: 0,
      avgWin: 0,
      avgLoss: 0,
      largestWin: 0,
      largestLoss: 0,
      totalVolume: 0,
      expectancy: 0,
    };

    const bySymbol = new Map();
    const equityPoints = [];

    for (const pos of closedPositions) {
      const { net, vol, closeTime, posSymbol } = this._positionNet(windowDeals, pos, symbol, magic);

      s.closedTrades += 1;
      s.netProfit += net;
      s.totalVolume += vol;

      if (net > 0) {
        s.wins += 1;
        s.grossProfit += net;
        s.largestWin = Math.max(s.largestWin, net);
      } else if (net < 0) {
        s.losses += 1;
        s.grossLoss += -net;
        s.largestLoss = Math.min(s.largestLoss, net);
      } else {
        s.breakeven += 1;
      }

      if (!bySymbol.has(posSymbol)) {
        bySymbol.set(posSymbol, { symbol: posSymbol, trades: 0, net: 0, wins: 0 });
      }
      const bs = bySymbol.get(posSymbol);
      bs.trades += 1;
      bs.net += net;
      if (net > 0) bs.wins += 1;

      equityPoints.push({ time: closeTime, net });
    }

    equityPoints.sort((a, b) => a.time - b.time);
    let running = 0;
    const equityCurve = equityPoints.map((p) => {
      running += p.net;
      return { time: p.time, equity: running };
    });

    if (s.closedTrades > 0) {
      s.winRatePct = (100 * s.wins) / s.closedTrades;
      s.expectancy = s.netProfit / s.closedTrades;
    }
    if (s.wins > 0) s.avgWin = s.grossProfit / s.wins;
    if (s.losses > 0) s.avgLoss = s.grossLoss / s.losses;
    if (s.grossLoss > 0) s.profitFactor = s.grossProfit / s.grossLoss;
    else if (s.grossProfit > 0) s.profitFactor = 999.99;

    s.bySymbol = Array.from(bySymbol.values()).sort((a, b) => b.net - a.net);
    s.equityCurve = equityCurve;

    return s;
  }

  async buildAdvancedStats({ from, to, symbol, magic } = {}) {
    await this.init();
    let windowDeals = Array.from(this.deals.values()).filter(
      (r) => (r.type === 'BUY' || r.type === 'SELL') && r.time >= from && r.time <= to
    );
    if (symbol) windowDeals = windowDeals.filter((r) => r.symbol === symbol);
    if (magic != null) windowDeals = windowDeals.filter((r) => r.magic === magic);

    const closedPositions = this._closedPositions(windowDeals);

    const trades = [];
    const bySymbol = new Map();

    for (const pos of closedPositions) {
      const { net, vol, closeTime, posSymbol, posDeals } = this._positionNet(windowDeals, pos, symbol, magic);

      const openDeal = posDeals.find((r) => OPENING_ENTRIES.has(r.entry));
      const closeDeal = posDeals.find((r) => CLOSING_ENTRIES.has(r.entry));
      const openTime = openDeal ? openDeal.time : closeTime;
      const durationMin = openTime ? Math.max(0, (closeTime - openTime) / 60) : 0;

      const trade = {
        id: pos,
        symbol: posSymbol,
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
      };
      trades.push(trade);

      if (!bySymbol.has(posSymbol)) {
        bySymbol.set(posSymbol, { symbol: posSymbol, trades: 0, net: 0, wins: 0, totalVolume: 0 });
      }
      const bs = bySymbol.get(posSymbol);
      bs.trades += 1;
      bs.net += net;
      bs.totalVolume += vol;
      if (net > 0) bs.wins += 1;
    }

    trades.sort((a, b) => a.closeTime - b.closeTime);

    let wins = 0, losses = 0, breakeven = 0;
    let grossProfit = 0, grossLoss = 0;
    let largestWin = 0, largestLoss = 0;
    let totalNet = 0;

    for (const t of trades) {
      totalNet += t.net;
      if (t.isWin) { wins++; grossProfit += t.net; largestWin = Math.max(largestWin, t.net); }
      else if (t.isLoss) { losses++; grossLoss += -t.net; largestLoss = Math.min(largestLoss, t.net); }
      else breakeven++;
    }

    const closedTrades = trades.length;
    const winRatePct = closedTrades > 0 ? (100 * wins) / closedTrades : 0;
    const avgWin = wins > 0 ? grossProfit / wins : 0;
    const avgLoss = losses > 0 ? grossLoss / losses : 0;
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 999.99 : 0;
    const expectancy = closedTrades > 0 ? totalNet / closedTrades : 0;

    let maxDrawdown = 0;
    let peak = 0;
    let maxDrawdownStart = 0;
    let maxDrawdownEnd = 0;
    let recoveryFactor = 0;

    for (const t of trades) {
      peak = Math.max(peak, totalNet);
      const dd = peak - totalNet;
      if (dd > maxDrawdown) {
        maxDrawdown = dd;
        maxDrawdownEnd = t.closeTime;
      }
    }
    if (maxDrawdown > 0 && totalNet > 0) {
      recoveryFactor = totalNet / maxDrawdown;
    }

    let maxConsecWins = 0, maxConsecLosses = 0;
    let currentStreak = 0;
    for (const t of trades) {
      if (t.isWin) { currentStreak++; maxConsecWins = Math.max(maxConsecWins, currentStreak); }
      else if (t.isLoss) { currentStreak = 0; maxConsecLosses = Math.max(maxConsecLosses, currentStreak); }
      else currentStreak = 0;
    }

    currentStreak = 0;
    let maxConsecLossStreak = 0;
    for (const t of trades) {
      if (t.isLoss) { currentStreak++; maxConsecLossStreak = Math.max(maxConsecLossStreak, currentStreak); }
      else currentStreak = 0;
    }

    const durations = trades.filter((t) => t.durationMin > 0).map((t) => t.durationMin);
    const avgDurationMin = durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;

    const returns = trades.map((t) => t.net);
    const meanReturn = returns.length > 0 ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
    const stdDev = returns.length > 1
      ? Math.sqrt(returns.reduce((sum, r) => sum + (r - meanReturn) ** 2, 0) / (returns.length - 1))
      : 0;
    const sharpeRatio = stdDev > 0 ? (meanReturn / stdDev) * Math.sqrt(closedTrades) : 0;

    const totalPips = trades.reduce((sum, t) => sum + (t.net / (t.vol || 1)), 0);

    const bestTrade = trades.length > 0 ? Math.max(...trades.map((t) => t.net)) : 0;
    const worstTrade = trades.length > 0 ? Math.min(...trades.map((t) => t.net)) : 0;

    return {
      closedTrades,
      wins,
      losses,
      breakeven,
      winRatePct,
      avgWin,
      avgLoss,
      profitFactor,
      expectancy,
      largestWin,
      largestLoss,
      bestTrade,
      worstTrade,
      maxDrawdown,
      recoveryFactor,
      maxConsecWins,
      maxConsecLosses: maxConsecLossStreak,
      avgDurationMin,
      sharpeRatio,
      totalPips,
      bySymbol: Array.from(bySymbol.values()).sort((a, b) => b.net - a.net),
      trades,
    };
  }

  async buildTimeAnalysis({ from, to, symbol, magic } = {}) {
    await this.init();
    let windowDeals = Array.from(this.deals.values()).filter(
      (r) => (r.type === 'BUY' || r.type === 'SELL') && r.time >= from && r.time <= to
    );
    if (symbol) windowDeals = windowDeals.filter((r) => r.symbol === symbol);
    if (magic != null) windowDeals = windowDeals.filter((r) => r.magic === magic);

    const closedPositions = this._closedPositions(windowDeals);
    const dailyPnl = new Map();
    const hourlyPnl = new Map();
    const weeklyPnl = new Map();
    const monthlyPnl = new Map();
    const hourlyWin = new Map();
    const hourlyTotal = new Map();
    const dayOfWeekPnl = new Map();
    const dayOfWeekTotal = new Map();

    for (const pos of closedPositions) {
      const { net, closeTime, posSymbol } = this._positionNet(windowDeals, pos, symbol, magic);

      const d = new Date(closeTime * 1000);
      const dayKey = d.toISOString().split('T')[0];
      const hourKey = d.getUTCHours();
      const weekKey = `${d.getUTCFullYear()}-W${Math.ceil(d.getUTCDate() / 7)}`;
      const monthKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      const dowKey = d.getUTCDay();

      dailyPnl.set(dayKey, (dailyPnl.get(dayKey) || 0) + net);
      hourlyPnl.set(hourKey, (hourlyPnl.get(hourKey) || 0) + net);
      weeklyPnl.set(weekKey, (weeklyPnl.get(weekKey) || 0) + net);
      monthlyPnl.set(monthKey, (monthlyPnl.get(monthKey) || 0) + net);
      dayOfWeekPnl.set(dowKey, (dayOfWeekPnl.get(dowKey) || 0) + net);
      dayOfWeekTotal.set(dowKey, (dayOfWeekTotal.get(dowKey) || 0) + 1);

      const hKey = hourKey;
      hourlyTotal.set(hKey, (hourlyTotal.get(hKey) || 0) + 1);
      if (net > 0) hourlyWin.set(hKey, (hourlyWin.get(hKey) || 0) + 1);
    }

    const bestHours = Array.from(hourlyPnl.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([h, pnl]) => ({ hour: h, profit: pnl, winrate: hourlyTotal.get(h) ? hourlyWin.get(h) / hourlyTotal.get(h) : 0, volume: hourlyTotal.get(h) || 0 }));

    const dailyBars = Array.from(dailyPnl.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, pnl]) => ({ date, profit: pnl, win: pnl > 0, loss: pnl < 0 }));

    const monthlyBars = Array.from(monthlyPnl.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, pnl]) => ({ month, profit: pnl }));

    const dowNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dayOfWeek = Array.from(dayOfWeekPnl.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([dow, pnl]) => ({ day: dowNames[dow], profit: pnl, trades: dayOfWeekTotal.get(dow) || 0 }));

    const bestDay = dayOfWeek.length > 0 ? dayOfWeek.reduce((a, b) => a.profit > b.profit ? a : b) : null;
    const worstDay = dayOfWeek.length > 0 ? dayOfWeek.reduce((a, b) => a.profit < b.profit ? a : b) : null;

    return {
      daily: dailyBars,
      hourly: bestHours,
      weekly: Array.from(weeklyPnl.entries()).sort((a, b) => a[0].localeCompare(b[0])),
      monthly: monthlyBars,
      dayOfWeek,
      bestDay,
      worstDay,
      bestMonth: monthlyBars.length > 0 ? monthlyBars.reduce((a, b) => a.profit > b.profit ? a : b) : null,
      worstMonth: monthlyBars.length > 0 ? monthlyBars.reduce((a, b) => a.profit < b.profit ? a : b) : null,
    };
  }

  async buildSymbolAnalysis({ from, to, symbol, magic } = {}) {
    await this.init();
    let windowDeals = Array.from(this.deals.values()).filter(
      (r) => (r.type === 'BUY' || r.type === 'SELL') && r.time >= from && r.time <= to
    );
    if (symbol) windowDeals = windowDeals.filter((r) => r.symbol === symbol);
    if (magic != null) windowDeals = windowDeals.filter((r) => r.magic === magic);

    const closedPositions = this._closedPositions(windowDeals);
    const bySymbol = new Map();
    const symbolVolumes = new Map();

    for (const pos of closedPositions) {
      const { net, vol, posSymbol } = this._positionNet(windowDeals, pos, symbol, magic);

      if (!bySymbol.has(posSymbol)) {
        bySymbol.set(posSymbol, { symbol: posSymbol, trades: 0, net: 0, wins: 0, losses: 0, totalVolume: 0 });
      }
      const bs = bySymbol.get(posSymbol);
      bs.trades += 1;
      bs.net += net;
      bs.totalVolume += vol;
      if (net > 0) bs.wins += 1;
      else if (net < 0) bs.losses += 1;
    }

    const symbols = Array.from(bySymbol.values()).sort((a, b) => b.net - a.net);
    const bestSymbol = symbols.length > 0 ? symbols[0] : null;
    const worstSymbol = symbols.length > 0 ? symbols[symbols.length - 1] : null;

    const totalVolume = symbols.reduce((sum, s) => sum + s.totalVolume, 0);
    const sortedByVol = [...symbols].sort((a, b) => b.totalVolume - a.totalVolume);

    const correlationData = this._computeCorrelation(windowDeals, symbol);

    return {
      symbols,
      bestSymbol,
      worstSymbol,
      totalVolume,
      sortedByVol,
      correlationMatrix: correlationData,
    };
  }

  _computeCorrelation(deals, symbolFilter) {
    const symbols = [...new Set(deals.filter((r) => r.symbol && (!symbolFilter || r.symbol === symbolFilter)).map((r) => r.symbol))];
    if (symbols.length < 2) return [];

    const posMap = new Map();
    for (const sym of symbols) {
      posMap.set(sym, []);
    }

    const closedPositions = this._closedPositions(deals);
    for (const pos of closedPositions) {
      const posDeals = deals.filter((r) => r.position === pos);
      if (posDeals.length === 0) continue;
      const sym = posDeals[0].symbol;
      if (!posMap.has(sym)) continue;
      const net = posDeals.reduce((sum, r) => sum + (r.profit || 0) + (r.swap || 0) + (r.commission || 0) + (r.fee || 0), 0);
      posMap.get(sym).push(net);
    }

    const matrix = [];
    for (const symA of symbols) {
      for (const symB of symbols) {
        if (symA >= symB) continue;
        const a = posMap.get(symA) || [];
        const b = posMap.get(symB) || [];
        const minLen = Math.min(a.length, b.length);
        if (minLen < 2) continue;

        const aSlice = a.slice(0, minLen);
        const bSlice = b.slice(0, minLen);
        const meanA = aSlice.reduce((s, v) => s + v, 0) / minLen;
        const meanB = bSlice.reduce((s, v) => s + v, 0) / minLen;
        let num = 0, denA = 0, denB = 0;
        for (let i = 0; i < minLen; i++) {
          const da = aSlice[i] - meanA;
          const db = bSlice[i] - meanB;
          num += da * db;
          denA += da * da;
          denB += db * db;
        }
        const denom = Math.sqrt(denA * denB);
        const corr = denom > 0 ? num / denom : 0;
        matrix.push({ symbolA: symA, symbolB: symB, correlation: corr });
      }
    }

    return matrix;
  }

  async buildRiskMetrics({ from, to, symbol, magic } = {}) {
    await this.init();
    let windowDeals = Array.from(this.deals.values()).filter(
      (r) => (r.type === 'BUY' || r.type === 'SELL') && r.time >= from && r.time <= to
    );
    if (symbol) windowDeals = windowDeals.filter((r) => r.symbol === symbol);
    if (magic != null) windowDeals = windowDeals.filter((r) => r.magic === magic);

    const closedPositions = this._closedPositions(windowDeals);
    let totalRisk = 0;
    let maxTheoreticalLoss = 0;
    let totalExposure = 0;

    for (const pos of closedPositions) {
      const posDeals = windowDeals.filter((r) => r.position === pos);
      const net = posDeals.reduce(
        (sum, r) => sum + (r.profit || 0) + (r.swap || 0) + (r.commission || 0) + (r.fee || 0),
        0
      );
      const vol = posDeals
        .filter((r) => OPENING_ENTRIES.has(r.entry))
        .reduce((sum, r) => sum + (r.volume || 0), 0);

      totalExposure += vol;
      if (net < 0) totalRisk += -net;
      maxTheoreticalLoss += vol > 0 ? Math.abs(net) : 0;
    }

    const trades = Array.from(closedPositions).map((pos) => {
      const posDeals = windowDeals.filter((r) => r.position === pos);
      const net = posDeals.reduce(
        (sum, r) => sum + (r.profit || 0) + (r.swap || 0) + (r.commission || 0) + (r.fee || 0),
        0
      );
      const vol = posDeals
        .filter((r) => OPENING_ENTRIES.has(r.entry))
        .reduce((sum, r) => sum + (r.volume || 0), 0);
      return { net, vol, symbol: posDeals[0]?.symbol || 'UNKNOWN' };
    });

    const var95 = this._computeVaR(trades.map((t) => t.net), 0.95);
    const var99 = this._computeVaR(trades.map((t) => t.net), 0.99);

    const avgTradeRisk = trades.length > 0 ? totalRisk / trades.length : 0;
    const riskPerTrade = totalExposure > 0 ? (totalRisk / totalExposure) * 100 : 0;

    return {
      totalExposure,
      totalRisk,
      maxTheoreticalLoss,
      riskPerTrade,
      avgTradeRisk,
      var95,
      var99,
      openPositions: 0,
      correlatedPositions: 0,
    };
  }

  _computeVaR(trades, confidence) {
    if (trades.length < 2) return 0;
    const sorted = [...trades].sort((a, b) => a - b);
    const index = Math.ceil((1 - confidence) * sorted.length) - 1;
    return Math.abs(sorted[Math.max(0, index)]);
  }

  async buildAccountInfo() {
    await this.init();
    const deals = Array.from(this.deals.values());
    const tradeDeals = deals.filter((r) => r.type === 'BUY' || r.type === 'SELL');

    const totalDeposits = tradeDeals
      .filter((r) => r.profit !== undefined)
      .reduce((sum, r) => sum + (r.profit || 0), 0);

    const openPositions = tradeDeals.filter((r) => r.entry === 'IN' || r.entry === 'INOUT');
    const pendingOrders = deals.filter((r) => r.type === 'PENDING');

    return {
      totalTrades: tradeDeals.length,
      totalDeposits,
      openPositions: openPositions.length,
      pendingOrders: pendingOrders.length,
      lastUpdate: Math.floor(Date.now() / 1000),
    };
  }

  async exportCsv({ from, to, symbol, magic, limit = 1000000 } = {}) {
    const rows = await this.fetchDeals({ from, to, symbol, magic, limit });
    const cols = ['ticket', 'time', 'symbol', 'type', 'entry', 'volume', 'price', 'profit', 'swap', 'commission', 'reason', 'comment'];
    const lines = [cols.join(',')];
    for (const r of rows) {
      lines.push(
        cols
          .map((c) => {
            let v = r[c];
            if (v === null || v === undefined) v = '';
            v = String(v).replace(/"/g, '""');
            return /[,"\n]/.test(v) ? `"${v}"` : v;
          })
          .join(',')
      );
    }
    return lines.join('\n');
  }
}

const STORE_KEY = '__tradeloggerStore';
function getTradeStore() {
  if (!globalThis[STORE_KEY]) {
    globalThis[STORE_KEY] = new TradeStore();
  }
  return globalThis[STORE_KEY];
}

module.exports = { TradeStore, getTradeStore };
