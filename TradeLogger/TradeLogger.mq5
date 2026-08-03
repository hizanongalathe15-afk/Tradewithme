//+------------------------------------------------------------------+
//| TradeLogger.mq5                                                  |
//| Live deal journal -> multi-user web dashboard (+ CSV backup).    |
//|                                                                    |
//| Attach to any chart. Syncs history at startup, then logs live    |
//| BUY/SELL deals. View live at InpWebServerUrl.                    |
//|                                                                    |
//| Multi-user: set InpConnectionId and InpApiKey from the dashboard |
//|   Connections page. The server verifies these with every request |
//|   and binds the first verified MT5 account to the connection.    |
//|                                                                    |
//| Install: copy this folder into MQL5/Experts/TradeLogger/         |
//+------------------------------------------------------------------+
#property copyright "TradeLogger"
#property version   "2.10"
#property strict

#include "Inputs.mqh"
#include "TradeTypes.mqh"
#include "CsvLogger.mqh"
#include "TradeCapture.mqh"
#include "WebLogger.mqh"
#include "SummaryDisplay.mqh"

//+------------------------------------------------------------------+
int g_syncedDeals = 0;

//+------------------------------------------------------------------+
int OnInit()
{
   if(InpKeepCsvBackup && !CsvEnsureReady(InpLogFileName))
      Print("TradeLogger: CSV backup not ready — will retry on each deal.");

   if(InpUseWebLogger)
   {
      if(InpConnectionId == "" || InpApiKey == "")
      {
         Print("TradeLogger: InpConnectionId and InpApiKey are empty. Create a connection in the dashboard (Connections page) and paste the values here.");
      }
      else
      {
         g_syncedDeals = InpSyncHistoryOnStart ? SyncHistoryToWeb() : 0;
         bool hbOk = WebSendHeartbeat(g_syncedDeals);
         EventSetTimer(MathMax(10, InpHeartbeatSeconds));
         PrintFormat("TradeLogger: pushing deals to %s/api/deal — open %s in a browser to view. Heartbeat %s",
                     InpWebServerUrl, InpWebServerUrl, hbOk ? "sent" : "failed");
      }
   }

   if(InpShowSummary)
      SummaryRefresh();

   Print("TradeLogger started.");
   return INIT_SUCCEEDED;
}

//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   EventKillTimer();
   SummaryDeleteAll();
}

void OnTimer()
{
   if(InpConnectionId != "" && InpApiKey != "")
      WebSendHeartbeat(g_syncedDeals);
}

int SyncHistoryToWeb()
{
   if(InpConnectionId == "" || InpApiKey == "")
   {
      Print("TradeLogger: skipping history sync — InpConnectionId and InpApiKey are empty.");
      return 0;
   }
   if(!HistorySelect(0, TimeCurrent())) return 0;
   int sent = 0;
   int total = HistoryDealsTotal();
   for(int i = 0; i < total; i++)
   {
      ulong ticket = HistoryDealGetTicket(i);
      DealRecord d;
      if(ticket != 0 && CaptureDeal(ticket, d) && PassesLogFilters(d) && WebLogDeal(d)) sent++;
   }
   PrintFormat("TradeLogger: initial history sync completed (%d deals sent).", sent);
   return sent;
}

//+------------------------------------------------------------------+
void OnTick()
{
   // Logging is event-driven via OnTradeTransaction.
   // Legacy on-chart summary (if enabled) refreshes on demand (R key) or re-init.
}

//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result)
{
   if(trans.type != TRADE_TRANSACTION_DEAL_ADD)
      return;

   DealRecord d;
   if(!CaptureDeal(trans.deal, d))
      return;
   if(!PassesLogFilters(d))
      return;

   bool webOk = WebLogDeal(d);
   // Send the changed account snapshot right away. The regular heartbeat also
   // continues while the terminal is open, even when the website is closed.
   if(webOk)
      g_syncedDeals++;
   if(InpUseWebLogger)
      WebSendHeartbeat(g_syncedDeals);
   bool csvOk = InpKeepCsvBackup ? CsvAppendDeal(InpLogFileName, d) : false;

   PrintFormat("TradeLogger %s%s %s %s %s vol=%.2f @ %s  P/L=%.2f  [%s]",
               (webOk ? "+web " : "!web "),
               (InpKeepCsvBackup ? (csvOk ? "+csv" : "!csv") : "-csv"),
               d.symbol,
               DealTypeToStr(d.type),
               DealEntryToStr(d.entry),
               d.volume,
               DoubleToString(d.price, (int)SymbolInfoInteger(d.symbol, SYMBOL_DIGITS)),
               d.profit,
               DealReasonToStr(d.reason));

   // Legacy on-chart panel: keep the panel fresh when a trade closes.
   if(InpShowSummary &&
      (d.entry == DEAL_ENTRY_OUT || d.entry == DEAL_ENTRY_INOUT || d.entry == DEAL_ENTRY_OUT_BY))
      SummaryRefresh();
}

//+------------------------------------------------------------------+
void OnChartEvent(const int id, const long &lparam, const double &dparam, const string &sparam)
{
   if(id == CHARTEVENT_KEYDOWN && (int)lparam == TRADELOGGER_REFRESH_KEY && InpShowSummary)
   {
      SummaryRefresh();
      Comment("TradeLogger: summary refreshed");
   }
}
//+------------------------------------------------------------------+
