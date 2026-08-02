function computeTradeStats(trades = []) {
  const closedTrades = trades.filter((trade) => typeof trade.net === 'number');
  const winningTrades = closedTrades.filter((trade) => trade.net > 0);
  const losingTrades = closedTrades.filter((trade) => trade.net < 0);

  const grossProfit = winningTrades.reduce((sum, trade) => sum + trade.net, 0);
  const grossLoss = Math.abs(losingTrades.reduce((sum, trade) => sum + trade.net, 0));
  const netPnl = closedTrades.reduce((sum, trade) => sum + trade.net, 0);
  const winRatePct = closedTrades.length ? (winningTrades.length / closedTrades.length) * 100 : 0;
  const expectancy = closedTrades.length ? netPnl / closedTrades.length : 0;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;

  return {
    closedTrades: closedTrades.length,
    winRatePct,
    expectancy,
    profitFactor,
    grossProfit,
    grossLoss,
    netPnl,
  };
}

module.exports = {
  computeTradeStats,
};
