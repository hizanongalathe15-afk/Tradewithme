//+------------------------------------------------------------------+
//| SummaryDisplay.mqh — on-chart period summary panel               |
//+------------------------------------------------------------------+
#ifndef TRADELOGGER_SUMMARY_MQH
#define TRADELOGGER_SUMMARY_MQH

#include "Inputs.mqh"
#include "TradeTypes.mqh"
#include "TradeCapture.mqh"

#define TL_PREFIX "TL_SUM_"

void SummaryDeleteAll()
{
   int total = ObjectsTotal(0, -1, -1);
   for(int i = total - 1; i >= 0; i--)
   {
      string name = ObjectName(0, i);
      if(StringFind(name, TL_PREFIX) == 0)
         ObjectDelete(0, name);
   }
}

bool SummaryCreateLabel(const string name, const int x, const int y,
                        const string text, const color clr, const bool bold = false)
{
   if(ObjectFind(0, name) < 0)
   {
      if(!ObjectCreate(0, name, OBJ_LABEL, 0, 0, 0))
         return false;
   }
   ObjectSetInteger(0, name, OBJPROP_CORNER, CORNER_LEFT_UPPER);
   ObjectSetInteger(0, name, OBJPROP_XDISTANCE, x);
   ObjectSetInteger(0, name, OBJPROP_YDISTANCE, y);
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
   ObjectSetInteger(0, name, OBJPROP_FONTSIZE, InpFontSize);
   ObjectSetString(0, name, OBJPROP_FONT, bold ? "Consolas Bold" : "Consolas");
   ObjectSetString(0, name, OBJPROP_TEXT, text);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
   ObjectSetInteger(0, name, OBJPROP_HIDDEN, true);
   return true;
}

bool SummaryCreateBg(const string name, const int x, const int y,
                     const int w, const int h)
{
   if(ObjectFind(0, name) < 0)
   {
      if(!ObjectCreate(0, name, OBJ_RECTANGLE_LABEL, 0, 0, 0))
         return false;
   }
   ObjectSetInteger(0, name, OBJPROP_CORNER, CORNER_LEFT_UPPER);
   ObjectSetInteger(0, name, OBJPROP_XDISTANCE, x);
   ObjectSetInteger(0, name, OBJPROP_YDISTANCE, y);
   ObjectSetInteger(0, name, OBJPROP_XSIZE, w);
   ObjectSetInteger(0, name, OBJPROP_YSIZE, h);
   ObjectSetInteger(0, name, OBJPROP_BGCOLOR, InpPanelBg);
   ObjectSetInteger(0, name, OBJPROP_COLOR, clrDimGray);
   ObjectSetInteger(0, name, OBJPROP_BORDER_TYPE, BORDER_FLAT);
   ObjectSetInteger(0, name, OBJPROP_BACK, false);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
   ObjectSetInteger(0, name, OBJPROP_HIDDEN, true);
   return true;
}

color MoneyColor(const double v)
{
   if(v > 0.0) return InpColorWin;
   if(v < 0.0) return InpColorLoss;
   return InpPanelText;
}

string MoneyStr(const double v)
{
   return DoubleToString(v, 2);
}

void SummaryDraw(const PeriodSummary &s)
{
   SummaryDeleteAll();
   if(!InpShowSummary)
      return;

   const int lineH = InpFontSize + 6;
   const int pad   = 10;
   const int rows  = 16;
   const int w     = 320;
   const int h     = pad * 2 + rows * lineH;

   int x = InpPanelX;
   int y = InpPanelY;

   SummaryCreateBg(TL_PREFIX + "BG", x, y, w, h);

   string symLabel = SummarySymbolFilter();
   if(symLabel == "")
      symLabel = "ALL";

   string title = "TRADE SUMMARY  [" + symLabel + "]";
   string range = TimeToString(s.from, TIME_DATE|TIME_MINUTES) + "  →  "
                + TimeToString(s.to, TIME_DATE|TIME_MINUTES);
   string hint  = "Press R to refresh · set From/To in Inputs";

   int lx = x + pad;
   int ly = y + pad;

   SummaryCreateLabel(TL_PREFIX + "T",  lx, ly, title, InpPanelText, true); ly += lineH;
   SummaryCreateLabel(TL_PREFIX + "R",  lx, ly, range, clrSilver);          ly += lineH;
   SummaryCreateLabel(TL_PREFIX + "H",  lx, ly, hint,  clrDimGray);         ly += lineH + 4;

   SummaryCreateLabel(TL_PREFIX + "L0", lx, ly,
      StringFormat("Closed trades : %d   (deals: %d)", s.closedTrades, s.deals),
      InpPanelText); ly += lineH;

   SummaryCreateLabel(TL_PREFIX + "L1", lx, ly,
      StringFormat("Wins / Losses / BE : %d / %d / %d", s.wins, s.losses, s.breakeven),
      InpPanelText); ly += lineH;

   SummaryCreateLabel(TL_PREFIX + "L2", lx, ly,
      StringFormat("Win rate       : %.1f%%", s.winRatePct),
      (s.winRatePct >= 50.0 ? InpColorWin : InpColorLoss)); ly += lineH;

   SummaryCreateLabel(TL_PREFIX + "L3", lx, ly,
      "Net profit     : " + MoneyStr(s.netProfit),
      MoneyColor(s.netProfit)); ly += lineH;

   SummaryCreateLabel(TL_PREFIX + "L4", lx, ly,
      "Gross profit   : " + MoneyStr(s.grossProfit),
      InpColorWin); ly += lineH;

   SummaryCreateLabel(TL_PREFIX + "L5", lx, ly,
      "Gross loss     : " + MoneyStr(s.grossLoss),
      InpColorLoss); ly += lineH;

   SummaryCreateLabel(TL_PREFIX + "L6", lx, ly,
      StringFormat("Profit factor  : %.2f", s.profitFactor),
      (s.profitFactor >= 1.0 ? InpColorWin : InpColorLoss)); ly += lineH;

   SummaryCreateLabel(TL_PREFIX + "L7", lx, ly,
      "Avg win        : " + MoneyStr(s.avgWin),
      InpColorWin); ly += lineH;

   SummaryCreateLabel(TL_PREFIX + "L8", lx, ly,
      "Avg loss       : " + MoneyStr(s.avgLoss),
      InpColorLoss); ly += lineH;

   SummaryCreateLabel(TL_PREFIX + "L9", lx, ly,
      "Largest win    : " + MoneyStr(s.largestWin),
      InpColorWin); ly += lineH;

   SummaryCreateLabel(TL_PREFIX + "L10", lx, ly,
      "Largest loss   : " + MoneyStr(s.largestLoss),
      InpColorLoss); ly += lineH;

   SummaryCreateLabel(TL_PREFIX + "L11", lx, ly,
      "Expectancy     : " + MoneyStr(s.expectancy),
      MoneyColor(s.expectancy)); ly += lineH;

   SummaryCreateLabel(TL_PREFIX + "L12", lx, ly,
      StringFormat("Total volume   : %.2f lots", s.totalVolume),
      InpPanelText);

   ChartRedraw(0);
}

void SummaryRefresh()
{
   PeriodSummary s;
   BuildPeriodSummary(SummaryFromResolved(), SummaryToResolved(),
                      SummarySymbolFilter(), InpMagicFilter, s);
   SummaryDraw(s);

   PrintFormat("TradeWithMe summary %s → %s | closed=%d winRate=%.1f%% net=%.2f PF=%.2f",
               TimeToString(s.from, TIME_DATE|TIME_MINUTES),
               TimeToString(s.to, TIME_DATE|TIME_MINUTES),
               s.closedTrades, s.winRatePct, s.netProfit, s.profitFactor);
}

#endif
//+------------------------------------------------------------------+
