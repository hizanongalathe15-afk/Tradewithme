//+------------------------------------------------------------------+
//| TradeCapture.mqh — read deals + build period summaries           |
//+------------------------------------------------------------------+
#ifndef TRADELOGGER_CAPTURE_MQH
#define TRADELOGGER_CAPTURE_MQH

#include "Inputs.mqh"
#include "TradeTypes.mqh"

bool CaptureDeal(const ulong dealTicket, DealRecord &out)
{
   if(dealTicket == 0)
      return false;
   if(!HistoryDealSelect(dealTicket))
      return false;

   out.time       = (datetime)HistoryDealGetInteger(dealTicket, DEAL_TIME);
   out.ticket     = dealTicket;
   out.order      = (ulong)HistoryDealGetInteger(dealTicket, DEAL_ORDER);
   out.position   = (ulong)HistoryDealGetInteger(dealTicket, DEAL_POSITION_ID);
   out.symbol     = HistoryDealGetString(dealTicket, DEAL_SYMBOL);
   out.magic      = HistoryDealGetInteger(dealTicket, DEAL_MAGIC);
   out.type       = (ENUM_DEAL_TYPE)HistoryDealGetInteger(dealTicket, DEAL_TYPE);
   out.entry      = (ENUM_DEAL_ENTRY)HistoryDealGetInteger(dealTicket, DEAL_ENTRY);
   out.volume     = HistoryDealGetDouble(dealTicket, DEAL_VOLUME);
   out.price      = HistoryDealGetDouble(dealTicket, DEAL_PRICE);
   out.sl         = HistoryDealGetDouble(dealTicket, DEAL_SL);
   out.tp         = HistoryDealGetDouble(dealTicket, DEAL_TP);
   out.profit     = HistoryDealGetDouble(dealTicket, DEAL_PROFIT);
   out.commission = HistoryDealGetDouble(dealTicket, DEAL_COMMISSION);
   out.swap       = HistoryDealGetDouble(dealTicket, DEAL_SWAP);
   out.fee        = HistoryDealGetDouble(dealTicket, DEAL_FEE);
   out.comment    = HistoryDealGetString(dealTicket, DEAL_COMMENT);
   out.reason     = (ENUM_DEAL_REASON)HistoryDealGetInteger(dealTicket, DEAL_REASON);
   return true;
}

bool PassesLogFilters(const DealRecord &d)
{
   // Only real trade deals and pending orders — skip balance/credit noise in the journal.
   if(d.type != DEAL_TYPE_BUY && d.type != DEAL_TYPE_SELL
      && d.type != DEAL_TYPE_BUY_LIMIT && d.type != DEAL_TYPE_SELL_LIMIT
      && d.type != DEAL_TYPE_BUY_STOP && d.type != DEAL_TYPE_SELL_STOP
      && d.type != DEAL_TYPE_BUY_STOP_LIMIT && d.type != DEAL_TYPE_SELL_STOP_LIMIT)
      return false;

   if(InpMagicFilter != 0 && d.magic != InpMagicFilter)
      return false;

   if(!InpLogAllSymbols && d.symbol != _Symbol)
      return false;

   return true;
}

datetime SummaryFromResolved()
{
   if(InpSummaryFrom > 0)
      return InpSummaryFrom;
   // Start of today (server time).
   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt);
   dt.hour = 0; dt.min = 0; dt.sec = 0;
   return StructToTime(dt);
}

datetime SummaryToResolved()
{
   if(InpSummaryTo > 0)
      return InpSummaryTo;
   return TimeCurrent();
}

string SummarySymbolFilter()
{
   if(InpSummaryAllSym)
      return "";
   if(InpSummarySymbol != "")
      return InpSummarySymbol;
   return _Symbol;
}

bool IsTradeDealType(ENUM_DEAL_TYPE t)
{
   return (t == DEAL_TYPE_BUY || t == DEAL_TYPE_SELL
           || t == DEAL_TYPE_BUY_LIMIT || t == DEAL_TYPE_SELL_LIMIT
           || t == DEAL_TYPE_BUY_STOP || t == DEAL_TYPE_SELL_STOP
           || t == DEAL_TYPE_BUY_STOP_LIMIT || t == DEAL_TYPE_SELL_STOP_LIMIT);
}

void ResetSummary(PeriodSummary &s)
{
   ZeroMemory(s);
}

// Build summary from account history for [from, to].
// Closed trades = positions whose closing deal (OUT / INOUT / OUT_BY) lands in range.
void BuildPeriodSummary(datetime from, datetime to, const string symbolFilter,
                        const long magicFilter, PeriodSummary &s)
{
   ResetSummary(s);
   s.from = from;
   s.to   = to;

   if(from > to)
      return;

   if(!HistorySelect(from, to))
   {
      Print("TradeLogger: HistorySelect failed err=", GetLastError());
      return;
   }

   // Collect unique position IDs that closed in this window.
   ulong closedPos[];
   ArrayResize(closedPos, 0);

   int n = HistoryDealsTotal();
   for(int i = 0; i < n; i++)
   {
      ulong ticket = HistoryDealGetTicket(i);
      if(ticket == 0) continue;

      ENUM_DEAL_TYPE dtype = (ENUM_DEAL_TYPE)HistoryDealGetInteger(ticket, DEAL_TYPE);
      if(!IsTradeDealType(dtype))
         continue;

      string sym = HistoryDealGetString(ticket, DEAL_SYMBOL);
      if(symbolFilter != "" && sym != symbolFilter)
         continue;

      long magic = HistoryDealGetInteger(ticket, DEAL_MAGIC);
      if(magicFilter != 0 && magic != magicFilter)
         continue;

      s.deals++;

      ENUM_DEAL_ENTRY entry = (ENUM_DEAL_ENTRY)HistoryDealGetInteger(ticket, DEAL_ENTRY);
      if(entry != DEAL_ENTRY_OUT && entry != DEAL_ENTRY_INOUT && entry != DEAL_ENTRY_OUT_BY)
         continue;

      ulong posId = (ulong)HistoryDealGetInteger(ticket, DEAL_POSITION_ID);
      if(posId == 0) continue;

      bool seen = false;
      for(int k = 0; k < ArraySize(closedPos); k++)
      {
         if(closedPos[k] == posId) { seen = true; break; }
      }
      if(seen) continue;
      int sz = ArraySize(closedPos);
      ArrayResize(closedPos, sz + 1);
      closedPos[sz] = posId;
   }

   for(int i = 0; i < ArraySize(closedPos); i++)
   {
      double vol = 0.0;
      int dealCnt = 0;
      // Re-select full position history so entry deals outside the window
      // still contribute commission/swap/profit to the round-trip.
      double net = 0.0;
      vol = 0.0;

      if(!HistorySelectByPosition(closedPos[i]))
         continue;

      int total = HistoryDealsTotal();
      for(int j = 0; j < total; j++)
      {
         ulong ticket = HistoryDealGetTicket(j);
         if(ticket == 0) continue;
         ENUM_DEAL_TYPE dtype = (ENUM_DEAL_TYPE)HistoryDealGetInteger(ticket, DEAL_TYPE);
         if(!IsTradeDealType(dtype))
            continue;

         string sym = HistoryDealGetString(ticket, DEAL_SYMBOL);
         if(symbolFilter != "" && sym != symbolFilter)
            continue;
         long magic = HistoryDealGetInteger(ticket, DEAL_MAGIC);
         if(magicFilter != 0 && magic != magicFilter)
            continue;

         net += HistoryDealGetDouble(ticket, DEAL_PROFIT)
              + HistoryDealGetDouble(ticket, DEAL_SWAP)
              + HistoryDealGetDouble(ticket, DEAL_COMMISSION)
              + HistoryDealGetDouble(ticket, DEAL_FEE);

         ENUM_DEAL_ENTRY entry = (ENUM_DEAL_ENTRY)HistoryDealGetInteger(ticket, DEAL_ENTRY);
         if(entry == DEAL_ENTRY_IN || entry == DEAL_ENTRY_INOUT)
            vol += HistoryDealGetDouble(ticket, DEAL_VOLUME);
      }

      s.closedTrades++;
      s.netProfit   += net;
      s.totalVolume += vol;

      if(net > 0.0)
      {
         s.wins++;
         s.grossProfit += net;
         if(net > s.largestWin) s.largestWin = net;
      }
      else if(net < 0.0)
      {
         s.losses++;
         s.grossLoss += -net;
         if(net < s.largestLoss) s.largestLoss = net;
      }
      else
         s.breakeven++;
   }

   if(s.closedTrades > 0)
   {
      s.winRatePct  = 100.0 * (double)s.wins / (double)s.closedTrades;
      s.expectancy  = s.netProfit / (double)s.closedTrades;
   }
   if(s.wins > 0)
      s.avgWin = s.grossProfit / (double)s.wins;
   if(s.losses > 0)
      s.avgLoss = s.grossLoss / (double)s.losses;
   if(s.grossLoss > 0.0)
      s.profitFactor = s.grossProfit / s.grossLoss;
   else if(s.grossProfit > 0.0)
      s.profitFactor = 999.99; // no losses
}

#endif
//+------------------------------------------------------------------+
