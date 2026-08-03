//+------------------------------------------------------------------+
//| TradeTypes.mqh — deal record + period summary structs            |
//+------------------------------------------------------------------+
#ifndef TRADELOGGER_TYPES_MQH
#define TRADELOGGER_TYPES_MQH

// One row written to CSV (and used when capturing a live deal).
struct DealRecord
{
   datetime time;
   ulong    ticket;       // deal ticket
   ulong    order;
   ulong    position;
   string   symbol;
   long     magic;
   ENUM_DEAL_TYPE type;
   ENUM_DEAL_ENTRY entry;
   double   volume;
   double   price;
   double   sl;
   double   tp;
   double   profit;
   double   commission;
   double   swap;
   double   fee;
   string   comment;
   ENUM_DEAL_REASON reason;
};

// Aggregated stats for a chosen From→To window (closed round-trips).
struct PeriodSummary
{
   datetime from;
   datetime to;
   int      deals;          // DEAL_ENTRY_IN + OUT (+INOUT) count in window
   int      closedTrades;   // round-trips (matched by position id)
   int      wins;
   int      losses;
   int      breakeven;
   double   netProfit;      // profit + swap + commission + fee
   double   grossProfit;
   double   grossLoss;      // absolute value of losing side
   double   profitFactor;   // grossProfit / grossLoss (0 if no losses)
   double   winRatePct;     // wins / closedTrades * 100
   double   avgWin;
   double   avgLoss;        // absolute average loss
   double   largestWin;
   double   largestLoss;    // most negative (signed)
   double   totalVolume;
   double   expectancy;     // net / closedTrades
};

string DealTypeToStr(ENUM_DEAL_TYPE t)
{
   switch(t)
   {
      case DEAL_TYPE_BUY:                     return "BUY";
      case DEAL_TYPE_SELL:                    return "SELL";
      case DEAL_TYPE_BUY_LIMIT:               return "BUY_LIMIT";
      case DEAL_TYPE_SELL_LIMIT:              return "SELL_LIMIT";
      case DEAL_TYPE_BUY_STOP:                return "BUY_STOP";
      case DEAL_TYPE_SELL_STOP:               return "SELL_STOP";
      case DEAL_TYPE_BUY_STOP_LIMIT:          return "BUY_STOP_LIMIT";
      case DEAL_TYPE_SELL_STOP_LIMIT:         return "SELL_STOP_LIMIT";
      case DEAL_TYPE_BALANCE:                 return "BALANCE";
      case DEAL_TYPE_CREDIT:                  return "CREDIT";
      case DEAL_TYPE_CHARGE:                  return "CHARGE";
      case DEAL_TYPE_CORRECTION:              return "CORRECTION";
      case DEAL_TYPE_BONUS:                   return "BONUS";
      case DEAL_TYPE_COMMISSION:              return "COMMISSION";
      case DEAL_TYPE_COMMISSION_DAILY:        return "COMMISSION_DAILY";
      case DEAL_TYPE_COMMISSION_MONTHLY:      return "COMMISSION_MONTHLY";
      case DEAL_TYPE_COMMISSION_AGENT_DAILY:  return "COMMISSION_AGENT_DAILY";
      case DEAL_TYPE_COMMISSION_AGENT_MONTHLY:return "COMMISSION_AGENT_MONTHLY";
      case DEAL_TYPE_INTEREST:                return "INTEREST";
      case DEAL_TYPE_BUY_CANCELED:            return "BUY_CANCELED";
      case DEAL_TYPE_SELL_CANCELED:           return "SELL_CANCELED";
      case DEAL_DIVIDEND:                     return "DIVIDEND";
      case DEAL_DIVIDEND_FRANKED:             return "DIVIDEND_FRANKED";
      case DEAL_TAX:                          return "TAX";
      default:                                return IntegerToString((int)t);
   }
}

string DealEntryToStr(ENUM_DEAL_ENTRY e)
{
   switch(e)
   {
      case DEAL_ENTRY_IN:    return "IN";
      case DEAL_ENTRY_OUT:   return "OUT";
      case DEAL_ENTRY_INOUT: return "INOUT";
      case DEAL_ENTRY_OUT_BY:return "OUT_BY";
      default:               return IntegerToString((int)e);
   }
}

string DealReasonToStr(ENUM_DEAL_REASON r)
{
   switch(r)
   {
      case DEAL_REASON_CLIENT:   return "CLIENT";
      case DEAL_REASON_MOBILE:   return "MOBILE";
      case DEAL_REASON_WEB:      return "WEB";
      case DEAL_REASON_EXPERT:   return "EXPERT";
      case DEAL_REASON_SL:       return "SL";
      case DEAL_REASON_TP:       return "TP";
      case DEAL_REASON_SO:       return "SO";
      case DEAL_REASON_ROLLOVER: return "ROLLOVER";
      case DEAL_REASON_VMARGIN:  return "VMARGIN";
      case DEAL_REASON_SPLIT:    return "SPLIT";
      default:                   return IntegerToString((int)r);
   }
}

#endif
//+------------------------------------------------------------------+
