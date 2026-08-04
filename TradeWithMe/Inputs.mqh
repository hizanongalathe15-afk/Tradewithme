//+------------------------------------------------------------------+
//| Inputs.mqh — TradeWithMe user parameters                         |
//+------------------------------------------------------------------+
#ifndef TRADELOGGER_INPUTS_MQH
#define TRADELOGGER_INPUTS_MQH

//--- Logging
input group "=== Logging ==="
input string InpLogFileName     = "TradeLog.csv";   // CSV file name (MQL5/Files/) — used as local backup
input bool   InpLogAllSymbols   = true;             // Log all symbols (false = chart symbol only)
input long   InpMagicFilter     = 0;                // Magic filter (0 = all)
input bool   InpKeepCsvBackup   = true;             // Also write CSV locally (belt & braces)

//--- Web dashboard (multi-user)
input group "=== Web Dashboard (Multi-User) ==="
input bool   InpUseWebLogger    = true;             // Push each deal to the web dashboard
input string InpWebServerUrl    = "https://your-project.vercel.app"; // Dashboard server base URL (no trailing slash)
input string InpConnectionId    = "";               // Connection ID from the dashboard (e.g. conn_...)
input string InpApiKey          = "";               // API key from the dashboard (e.g. tlk_...)
input int    InpWebTimeoutMs    = 3000;             // WebRequest timeout (ms)
input bool   InpSyncHistoryOnStart = true;          // Send account history when MT5/EA starts
input int    InpHeartbeatSeconds = 5;               // Dashboard connection heartbeat (seconds)

//--- On-chart summary (legacy — off by default now that the dashboard exists)
input group "=== Summary Display (legacy, on-chart) ==="
input bool     InpShowSummary   = false;            // Show summary panel on chart
input datetime InpSummaryFrom   = 0;                // From (0 = start of today)
input datetime InpSummaryTo     = 0;                // To   (0 = now)
input bool     InpSummaryAllSym = true;             // Summary: all symbols
input string   InpSummarySymbol = "";               // If not all: symbol filter (blank = chart)
input int      InpPanelX        = 10;               // Panel X (pixels from left)
input int      InpPanelY        = 30;               // Panel Y (pixels from top)
input color    InpPanelBg       = clrBlack;         // Panel background
input color    InpPanelText     = clrWhite;         // Panel text
input color    InpColorWin      = clrLime;          // Win / positive color
input color    InpColorLoss     = clrTomato;        // Loss / negative color
input int      InpFontSize      = 10;               // Font size

// Hotkey: press 'R' on chart to rebuild summary for current Inputs dates
#define TRADELOGGER_REFRESH_KEY  'R'

#endif
//+------------------------------------------------------------------+

