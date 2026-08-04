//+------------------------------------------------------------------+
//| WebLogger.mqh — POST each deal to the dashboard server           |
//|                                                                    |
//| Requires: Tools -> Options -> Expert Advisors ->                 |
//|   "Allow WebRequest for listed URL" -> add InpWebServerUrl        |
//|   (e.g. https://your-project.vercel.app) exactly, or WebRequest  |
//|   returns 4014.                                                  |
//|                                                                    |
//| Auth: every request carries X-Connection-Id + X-Api-Key headers  |
//|   from the dashboard. The server verifies the key (SHA-256 hash) |
//|   and binds the first verified MT5 account to the connection.    |
//+------------------------------------------------------------------+
#ifndef TRADELOGGER_WEB_MQH
#define TRADELOGGER_WEB_MQH

#include "Inputs.mqh"
#include "TradeTypes.mqh"

string JsonEscape(const string s)
{
   string out = s;
   StringReplace(out, "\\", "\\\\");
   StringReplace(out, "\"", "\\\"");
   StringReplace(out, "\n", "\\n");
   StringReplace(out, "\r", "");
   return out;
}

// Build the common auth + content headers.
// The connection ID and API key are read from the EA inputs.
string WebHeaders()
{
   return "Content-Type: application/json\r\n"
          + "X-Connection-Id: " + InpConnectionId + "\r\n"
          + "X-Api-Key: " + InpApiKey + "\r\n";
}

string DealToJson(const DealRecord &d)
{
   return "{"
      + "\"time\":"       + IntegerToString((long)d.time)                       + ","
      + "\"ticket\":"     + IntegerToString((long)d.ticket)                     + ","
      + "\"order\":"      + IntegerToString((long)d.order)                      + ","
      + "\"position\":"   + IntegerToString((long)d.position)                   + ","
      + "\"symbol\":\""   + JsonEscape(d.symbol)                                + "\","
      + "\"magic\":"      + IntegerToString(d.magic)                            + ","
      + "\"type\":\""     + DealTypeToStr(d.type)                               + "\","
      + "\"entry\":\""    + DealEntryToStr(d.entry)                             + "\","
      + "\"volume\":"     + DoubleToString(d.volume, 2)                         + ","
      + "\"price\":"      + DoubleToString(d.price, 8)                          + ","
      + "\"sl\":"         + DoubleToString(d.sl, 8)                             + ","
      + "\"tp\":"         + DoubleToString(d.tp, 8)                             + ","
      + "\"profit\":"     + DoubleToString(d.profit, 2)                         + ","
      + "\"commission\":" + DoubleToString(d.commission, 2)                     + ","
      + "\"swap\":"       + DoubleToString(d.swap, 2)                           + ","
      + "\"fee\":"        + DoubleToString(d.fee, 2)                            + ","
      + "\"comment\":\""  + JsonEscape(d.comment)                               + "\","
      + "\"reason\":\""   + DealReasonToStr(d.reason)                           + "\""
      + "}";
}

// Fire-and-forget POST. Failures are logged, never block trading/journaling.
bool WebLogDeal(const DealRecord &d)
{
   if(!InpUseWebLogger)
      return false;
   if(InpConnectionId == "" || InpApiKey == "")
   {
      Print("TradeWithMe(web): InpConnectionId and InpApiKey must be set from the dashboard (Connections page).");
      return false;
   }

   string url = InpWebServerUrl + "/api/deal";
   string body = DealToJson(d);

   uchar reqBody[];
   int   bodyLen = StringToCharArray(body, reqBody, 0, StringLen(body), CP_UTF8);
   ArrayResize(reqBody, bodyLen); // drop the trailing null terminator

   uchar result[];
   string resultHeaders;
   string headers = WebHeaders();

   ResetLastError();
   int status = WebRequest("POST", url, headers, InpWebTimeoutMs, reqBody, result, resultHeaders);

   if(status == -1)
   {
      int err = GetLastError();
      if(err == 4014)
         Print("TradeWithMe(web): URL not whitelisted. Add ", InpWebServerUrl,
               " in Tools > Options > Expert Advisors > Allow WebRequest for listed URL.");
      else
         PrintFormat("TradeWithMe(web): WebRequest failed err=%d (is the dashboard reachable at %s ?)",
                     err, InpWebServerUrl);
      return false;
   }

   if(status < 200 || status >= 300)
   {
      PrintFormat("TradeWithMe(web): server returned HTTP %d for deal #%I64u", status, d.ticket);
      return false;
   }

   return true;
}

// Build one snapshot per open position. This lets the dashboard display each
// position's own floating P&L instead of repeating the account-wide value.
string OpenPositionsToJson()
{
   string json = "[";
   int total = PositionsTotal();
   for(int i = 0; i < total; i++)
   {
      ulong ticket = PositionGetTicket(i); // selects position for PositionGet* calls
      if(ticket == 0) continue;
      if(StringLen(json) > 1) json += ",";
      ENUM_POSITION_TYPE side = (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE);
      json += "{"
           + "\"ticket\":" + IntegerToString((long)ticket) + ","
           + "\"position_id\":" + IntegerToString(PositionGetInteger(POSITION_IDENTIFIER)) + ","
           + "\"symbol\":\"" + JsonEscape(PositionGetString(POSITION_SYMBOL)) + "\","
           + "\"type\":\"" + (side == POSITION_TYPE_BUY ? "BUY" : "SELL") + "\","
           + "\"volume\":" + DoubleToString(PositionGetDouble(POSITION_VOLUME), 2) + ","
           + "\"price\":" + DoubleToString(PositionGetDouble(POSITION_PRICE_OPEN), 8) + ","
           + "\"profit\":" + DoubleToString(PositionGetDouble(POSITION_PROFIT), 2) + ","
           + "\"time\":" + IntegerToString((long)PositionGetInteger(POSITION_TIME))
           + "}";
   }
   return json + "]";
}

// MT5 records deposits as balance/credit history deals. Use the first positive
// one as the genuine starting deposit; a newly created account may have no
// such record yet, so fall back to its first reported balance.
double InitialDeposit()
{
   if(HistorySelect(0, TimeCurrent()))
   {
      int total = HistoryDealsTotal();
      for(int i = 0; i < total; i++)
      {
         ulong ticket = HistoryDealGetTicket(i);
         if(ticket == 0) continue;
         ENUM_DEAL_TYPE type = (ENUM_DEAL_TYPE)HistoryDealGetInteger(ticket, DEAL_TYPE);
         double amount = HistoryDealGetDouble(ticket, DEAL_PROFIT);
         if((type == DEAL_TYPE_BALANCE || type == DEAL_TYPE_CREDIT) && amount > 0)
            return amount;
      }
   }
   return AccountInfoDouble(ACCOUNT_BALANCE);
}

bool WebSendHeartbeat(const int syncedDeals)
{
   if(!InpUseWebLogger) return false;
   if(InpConnectionId == "" || InpApiKey == "")
   {
      Print("TradeWithMe(web): InpConnectionId and InpApiKey must be set from the dashboard (Connections page).");
      return false;
   }

   string url = InpWebServerUrl + "/api/heartbeat";

   // EA version is derived from the attached chart symbol + terminal build so
   // the dashboard can display sync status without hardcoding a version here.
   string eaVersion = "2.1.0";
   string terminalVersion = IntegerToString(TerminalInfoInteger(TERMINAL_BUILD));

    string body = "{"
       + "\"terminal\":\"MetaTrader 5\","
       + "\"ea_version\":\"" + JsonEscape(eaVersion) + "\","
       + "\"terminal_version\":\"" + JsonEscape(terminalVersion) + "\","
       + "\"syncedDeals\":" + IntegerToString(syncedDeals) + ","
       // PositionsTotal() is the MT5 API's live count of open positions.
       // AccountInfoInteger does not provide a reliable open-position count,
       // which caused heartbeats to report zero while positions were open.
       + "\"openPositions\":" + IntegerToString((long)PositionsTotal()) + ","
       + "\"floatingPl\":" + DoubleToString(AccountInfoDouble(ACCOUNT_PROFIT), 2) + ","
       + "\"initialDeposit\":" + DoubleToString(InitialDeposit(), 2) + ","
       + "\"positions\":" + OpenPositionsToJson() + ","
       + "\"account\":{"
       + "\"login\":\"" + IntegerToString((long)AccountInfoInteger(ACCOUNT_LOGIN)) + "\","
       + "\"server\":\"" + JsonEscape(AccountInfoString(ACCOUNT_SERVER)) + "\","
       + "\"company\":\"" + JsonEscape(AccountInfoString(ACCOUNT_COMPANY)) + "\","
       + "\"currency\":\"" + JsonEscape(AccountInfoString(ACCOUNT_CURRENCY)) + "\","
       + "\"balance\":" + DoubleToString(AccountInfoDouble(ACCOUNT_BALANCE), 2) + ","
       + "\"equity\":" + DoubleToString(AccountInfoDouble(ACCOUNT_EQUITY), 2) + ","
       + "\"margin\":" + DoubleToString(AccountInfoDouble(ACCOUNT_MARGIN), 2) + ","
       + "\"marginFree\":" + DoubleToString(AccountInfoDouble(ACCOUNT_MARGIN_FREE), 2) + ","
       + "\"marginLevel\":" + DoubleToString(AccountInfoDouble(ACCOUNT_MARGIN_LEVEL), 2) + ","
       + "\"leverage\":" + IntegerToString((long)AccountInfoInteger(ACCOUNT_LEVERAGE))
       + "}}";

   uchar reqBody[];
   int bodyLen = StringToCharArray(body, reqBody, 0, StringLen(body), CP_UTF8);
   ArrayResize(reqBody, bodyLen);
   uchar result[];
   string resultHeaders;
   string headers = WebHeaders();
   int status = WebRequest("POST", url, headers, InpWebTimeoutMs, reqBody, result, resultHeaders);
   return status >= 200 && status < 300;
}

#endif
//+------------------------------------------------------------------+
