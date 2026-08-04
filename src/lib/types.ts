export interface User {
  id: string;
  email?: string;
  username?: string;
  display_name?: string;
  created_at?: string;
  avatar_url?: string | null;
}

export interface Profile {
  id: string;
  display_name: string;
  timezone: string;
  accent_color?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  trading_experience?: string | null;
  risk_tolerance?: string | null;
  display_currency?: string | null;
  updated_at?: string;
}

export interface Mt5Connection {
  id: string;
  connection_id: string;
  name: string;
  key_hint: string;
  status: 'active' | 'disabled' | 'expired' | 'revoked';
  verified: boolean;
  verified_at: string | null;
  account_login: number | null;
  account_server: string | null;
  account_company: string | null;
  account_currency: string | null;
  account_leverage: number | null;
  ea_version: string | null;
  terminal_version: string | null;
  last_heartbeat: string | null;
  synced_deals: number;
  expires_at: string | null;
  created_at: string;
}

export interface Deal {
  id?: number;
  ticket: number;
  time: number;
  order_id?: number | null;
  position_id?: number | null;
  symbol: string | null;
  magic?: number | null;
  type: string;
  entry?: string | null;
  volume?: number | null;
  price?: number | null;
  sl?: number | null;
  tp?: number | null;
  profit?: number | null;
  commission?: number | null;
  swap?: number | null;
  fee?: number | null;
  comment?: string | null;
  reason?: string | null;
  read?: boolean;
}

export interface Summary {
  deals: number;
  closedTrades: number;
  wins: number;
  losses: number;
  breakeven: number;
  netProfit: number;
  grossProfit: number;
  grossLoss: number;
  profitFactor: number;
  winRatePct: number;
  avgWin: number;
  avgLoss: number;
  largestWin: number;
  largestLoss: number;
  totalVolume: number;
  expectancy: number;
  bySymbol: { symbol: string; trades: number; net: number; wins: number }[];
  equityCurve: { time: number; equity: number }[];
}

export interface AdvancedStats {
  closedTrades: number;
  wins: number;
  losses: number;
  breakeven: number;
  winRatePct: number;
  avgWin: number;
  avgLoss: number;
  profitFactor: number;
  expectancy: number;
  largestWin: number;
  largestLoss: number;
  bestTrade: number;
  worstTrade: number;
  maxDrawdown: number;
  maxDrawdownEnd: number | null;
  recoveryFactor: number;
  maxConsecWins: number;
  maxConsecLosses: number;
  avgDurationMin: number;
  sharpeRatio: number;
  netProfit: number;
  bySymbol: { symbol: string; trades: number; net: number; wins: number; losses: number; totalVolume: number }[];
}

export interface TimeAnalysis {
  daily: { date: string; profit: number; win: boolean; loss: boolean }[];
  hourly: { hour: number; profit: number; winrate: number; trades: number }[];
  weekly: { week: string; profit: number }[];
  monthly: { month: string; profit: number }[];
  dayOfWeek: { day: string; profit: number; trades: number }[];
  bestDay: { day: string; profit: number } | null;
  worstDay: { day: string; profit: number } | null;
  bestMonth: { month: string; profit: number } | null;
  worstMonth: { month: string; profit: number } | null;
}

export interface SymbolAnalysis {
  symbols: { symbol: string; trades: number; net: number; wins: number; losses: number; totalVolume: number }[];
  bestSymbol: { symbol: string; net: number } | null;
  worstSymbol: { symbol: string; net: number } | null;
  totalVolume: number;
  sortedByVol: { symbol: string; totalVolume: number }[];
}

export interface RiskMetrics {
  totalExposure: number;
  totalRisk: number;
  maxTheoreticalLoss: number;
  riskPerTrade: number;
  avgTradeRisk: number;
  var95: number;
  var99: number;
  openPositions: number;
  correlatedPositions: number;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'critical';
  data: Record<string, unknown> | null;
  read: boolean;
  created_at: string;
}

export interface Settings {
  user_id: string;
  daily_loss_limit: number;
  daily_profit_alert: number;
  equity_drop_pct: number;
  big_trade_threshold: number;
  daily_loss_pct: number;
  margin_warning_pct: number;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
  notify_email: boolean;
  notify_telegram: boolean;
  notify_push: boolean;
  notify_new_trade: boolean;
  notify_closed_trade: boolean;
  notify_tp_sl: boolean;
  notify_large_loss: boolean;
  notify_daily_loss: boolean;
  notify_drawdown: boolean;
  notify_disconnect: boolean;
  notify_margin: boolean;
  email: string | null;
  telegram_chat_id: string | null;
  display_currency?: string;
  notify_vibration?: boolean;
  high_contrast?: boolean;
  reduce_motion?: boolean;
  trading_target?: string | null;
}

export interface LiveStatus {
  serverTime: number;
  connections: {
    connection_id: string;
    name: string;
    connected: boolean;
    lastHeartbeat: number | null;
    verified: boolean;
    account_login: number | null;
    account_server: string | null;
    account_currency: string | null;
    ea_version: string | null;
    terminal_version: string | null;
    synced_deals: number;
  }[];
  connected: boolean;
}

export interface AccountConnectionInfo {
  connection_id: string;
  name: string;
  verified: boolean;
  account_login: number | null;
  account_server: string | null;
  account_company: string | null;
  account_currency: string | null;
  account_leverage: number | null;
  balance: number | null;
  equity: number | null;
  margin: number | null;
  marginFree: number | null;
  marginLevel: number | null;
  floatingPl: number | null;
  initialBalance: number | null;
  initialBalanceAt: number | null;
  positions: LivePosition[];
  lastUpdate: number | null;
}

export interface LivePosition {
  ticket: number;
  position_id: number | null;
  symbol: string;
  type: 'BUY' | 'SELL';
  volume: number;
  price: number;
  profit: number;
  time: number | null;
}

export interface AccountInfo {
  connections: AccountConnectionInfo[];
  openPositions: number;
  pendingOrders: number;
  lastUpdate: number;
}
