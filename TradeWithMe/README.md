# TradeWithMe (MT5) — now with a web dashboard

Live trade journal that pushes every deal to a local web server, so you can
watch trades and period stats from a browser instead of a chart panel.

## 1. Run the dashboard server

Requires Python 3.7+ (stdlib only — nothing to `pip install`). Works the
same on Windows and Linux; only the launch command differs.

**Linux / macOS:**
```
cd dashboard
python3 server.py
```
or just run `./run.sh`.

**Windows:**
```
cd dashboard
python server.py
```
(Windows' launcher is usually `python`, not `python3` — use whichever
`python --version` / `python3 --version` confirms is Python 3.) Or just
double-click `run.bat`.

Either way it prints the URL, e.g.:

```
TradeWithMe dashboard running at http://0.0.0.0:8787
```

Open `http://127.0.0.1:8787` in a browser. `--host 0.0.0.0` (the default)
also makes it reachable from your phone over LAN at
`http://<this-machine's-LAN-IP>:8787`:
- Linux: find it with `ip addr` (or `hostname -I`)
- Windows: find it with `ipconfig` (look for "IPv4 Address")
- On Windows you'll also get a firewall prompt the first time — allow
  access on **Private networks** so your phone can reach it; deny Public.

Data lives in `dashboard/tradelog.db` (SQLite) — safe to leave running,
restart, back up, whatever.

## 2. Install the EA in MT5

Same steps whether MT5 is native on Windows or running under Wine/CrossOver
on Linux — MetaTrader's `WebRequest()` and the Options dialog behave
identically either way.

1. Copy the `TradeWithMe` folder into your terminal's data folder:
   `MQL5/Experts/TradeWithMe/`
   (File → Open Data Folder in MT5 if you're not sure where that is)
2. Open MetaEditor → compile `TradeWithMe.mq5`
3. In MT5: **Tools → Options → Expert Advisors** → check "Allow WebRequest
   for listed URL" → add `http://127.0.0.1:8787` (exact string, no trailing
   slash — must match `InpWebServerUrl`). Use `127.0.0.1` whenever the
   dashboard server runs on the same machine as MT5, regardless of OS. If
   the server runs on a *different* machine on your LAN, whitelist that
   machine's LAN IP instead and set `InpWebServerUrl` to match.
4. Attach **TradeWithMe** to any chart (one instance is enough for the
   account)

## What it does

### Logging (from now)
Every BUY/SELL deal after attach is POSTed as JSON to the dashboard server
(`InpWebServerUrl/api/deal`) and, if `InpKeepCsvBackup = true`, also
appended to `MQL5/Files/TradeLog.csv` as a local fallback.

No history backfill — only deals that happen while the EA is running (same
as before).

### Dashboard (in your browser)
- Same stats as the old on-chart panel: closed trades, wins/losses/BE,
  win rate %, net profit, gross profit/loss, profit factor, avg win/loss,
  largest win/loss, expectancy, total volume
- Plus a live, sortable-by-time table of every raw deal
- From/To date pickers, symbol filter, magic filter, "Today" / "All time"
  shortcuts, auto-refresh every 5s

### On-chart panel (legacy)
Still present in the code (`SummaryDisplay.mqh`) but **off by default**
(`InpShowSummary = false`). Set it back to `true` in Inputs if you ever
want it back — press **R** on the chart to refresh it.

## Inputs (quick)

| Input | Meaning |
|--------|---------|
| Log file name | CSV under `MQL5/Files/` (backup only) |
| Log all symbols | `true` = whole account |
| Magic filter | `0` = all magics |
| Keep CSV backup | also write the CSV alongside the web push |
| Use web logger | push deals to the dashboard server |
| Web server URL | dashboard base URL, must match the WebRequest whitelist |
| Web timeout (ms) | WebRequest timeout |
| Show summary panel | legacy on-chart panel (off by default) |

## Troubleshooting

- **Nothing shows up on the dashboard**: check the MT5 Experts log for
  `TradeWithMe(web): ...` lines. Error `4014` means the URL isn't
  whitelisted (step 3 above). "WebRequest failed" with another code
  usually means `server.py` isn't running or the port doesn't match.
- **Dashboard unreachable from phone**: make sure `server.py` is running
  with `--host 0.0.0.0` (default) and use the PC's LAN IP, not `127.0.0.1`.
  On Windows, also confirm you allowed the firewall prompt for **Private**
  networks (not blocked it, and not only allowed Public).
- **"python3 not found" on Windows**: use `python server.py` instead, or
  `py -3 server.py` if you have the Python launcher installed.
- **Port already in use**: run with a different port on either OS, e.g.
  `python server.py --port 9000` (Windows) / `python3 server.py --port 9000`
  (Linux) — and update `InpWebServerUrl` + the WebRequest whitelist to match.
- CSV backup keeps working exactly as before if you'd rather not run the
  server at all — just set `InpUseWebLogger = false`.
