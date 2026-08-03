//+------------------------------------------------------------------+
//| CsvLogger.mqh — append-only CSV journal in MQL5/Files/           |
//+------------------------------------------------------------------+
#ifndef TRADELOGGER_CSV_MQH
#define TRADELOGGER_CSV_MQH

#include "TradeTypes.mqh"

string CsvHeader()
{
   return "time,ticket,order,position,symbol,magic,type,entry,volume,price,sl,tp,"
          "profit,commission,swap,fee,comment,reason";
}

string EscapeCsv(const string s)
{
   string out = s;
   StringReplace(out, "\"", "\"\"");
   if(StringFind(out, ",") >= 0 || StringFind(out, "\"") >= 0 || StringFind(out, "\n") >= 0)
      return "\"" + out + "\"";
   return out;
}

string DealToCsvRow(const DealRecord &d)
{
   return TimeToString(d.time, TIME_DATE|TIME_SECONDS) + ","
        + IntegerToString((long)d.ticket) + ","
        + IntegerToString((long)d.order) + ","
        + IntegerToString((long)d.position) + ","
        + EscapeCsv(d.symbol) + ","
        + IntegerToString(d.magic) + ","
        + DealTypeToStr(d.type) + ","
        + DealEntryToStr(d.entry) + ","
        + DoubleToString(d.volume, 2) + ","
        + DoubleToString(d.price, _Digits) + ","
        + DoubleToString(d.sl, _Digits) + ","
        + DoubleToString(d.tp, _Digits) + ","
        + DoubleToString(d.profit, 2) + ","
        + DoubleToString(d.commission, 2) + ","
        + DoubleToString(d.swap, 2) + ","
        + DoubleToString(d.fee, 2) + ","
        + EscapeCsv(d.comment) + ","
        + DealReasonToStr(d.reason);
}

// Ensure file exists with header. Returns true if ready to append.
bool CsvEnsureReady(const string fileName)
{
   if(FileIsExist(fileName))
      return true;

   int h = FileOpen(fileName, FILE_WRITE|FILE_TXT|FILE_ANSI|FILE_SHARE_READ);
   if(h == INVALID_HANDLE)
   {
      Print("TradeLogger: cannot create CSV ", fileName, " err=", GetLastError());
      return false;
   }
   FileWriteString(h, CsvHeader() + "\r\n");
   FileClose(h);
   return true;
}

bool CsvAppendDeal(const string fileName, const DealRecord &d)
{
   if(!CsvEnsureReady(fileName))
      return false;

   int h = FileOpen(fileName, FILE_READ|FILE_WRITE|FILE_TXT|FILE_ANSI|FILE_SHARE_READ);
   if(h == INVALID_HANDLE)
   {
      Print("TradeLogger: cannot open CSV ", fileName, " err=", GetLastError());
      return false;
   }
   FileSeek(h, 0, SEEK_END);
   FileWriteString(h, DealToCsvRow(d) + "\r\n");
   FileClose(h);
   return true;
}

#endif
//+------------------------------------------------------------------+
