# Aurix terminal — visual MVP (demo)

Demo trading terminal with **Find Best Entry**, potential profit/risk calculator, a virtual **demo account** and a **presentation mode** for streams. Everything runs in the browser; no server, no accounts, no payments.

> All prices, signals and results here are **simulated demo data**. The analyzer and the assistant are rule-based; no AI model is connected yet.

## Run locally

Option 1 — double-click `start.bat` (Windows). It starts a small local server with Python and opens http://localhost:8080/.
Option 2 — open `index.html` directly in Chrome/Edge (the chart library and fonts load from the internet).
Option 3 — any static server from this folder, e.g. `py -m http.server 8080` or `npx serve`.

Keyboard: **E** find entry · **P** presentation mode · **A** assistant column · **B** positions panel · **F** fullscreen.

## Structure

| File | Responsibility |
|---|---|
| `index.html` | Markup only |
| `css/app.css` | Design system, layouts (≥1280 three columns, 900–1279 two columns with the assistant in the bottom dock, <900 mobile), presentation mode |
| `js/feed.js` | **Demo market feed**: one spot price per pair drives all timeframes; speed 1×/10×/60× |
| `js/engine.js` | **Calculation**: indicators, strategy v0.1, `findBestEntry()` checks, instrument-aware position sizing |
| `js/account.js` | **Demo account**: virtual $10,000, open/close trades, auto SL/TP, history, reset — saved in `localStorage` (`aurixDemo.v1`) |
| `js/explain.js` | **Explanation text** (templates) + adapter for a real AI API (`Aurix.CFG.ai.endpoint`) |
| `js/app.js` | **UI**: chart, analysis animation, result card, calculator, tables, views, presentation mode |

The analysis result is computed first (`engine`), the animation only reveals what was checked (`app.animateScan`), and the text comes from `explain` — so each part can be replaced separately.

## Find Best Entry — rules

Scans EUR/USD, GBP/USD, USD/JPY on 15m, 1h and 4h (9 charts). A chart qualifies only if all four required checks pass:

1. **Trend aligned** — EMA 10 vs EMA 30 agrees with the EMA 30 slope and the gap is > 0.15 × ATR.
2. **Momentum confirmed** — RSI 14 in 50–70 for BUY, 30–50 for SELL (same band as strategy v0.1).
3. **Not chasing** — price within 0.8 × ATR of EMA 10.
4. **Room to target** — stop = 1.5 × average close-to-close move (strategy v0.1); target = 2R, moved in front of a strong level (2+ touches) if one is in the way; R:R must stay ≥ 1.5.

Optional checks shown for context: volatility within 0.6–1.8× its usual level; a recent active strategy v0.1 signal in the same direction. The best chart by checks passed + R:R wins. If none qualifies the UI shows **NO VALID SETUP FOUND** with the most common reasons. On the demo feed a setup is found in roughly 40% of scans.

## Money maths

- Risk $ = balance × risk %. Units = risk $ / ((stop distance + spread) × quote→USD).
- Potential loss = units × (stop distance + spread) × quote→USD; potential profit = units × (target distance − spread) × quote→USD.
- quote→USD is 1 for EUR/USD and GBP/USD and 1 / price for USD/JPY; position value uses base→USD (price for EUR, GBP; 1 for USD).
- Demo spreads: EUR/USD 0.8, GBP/USD 1.2, USD/JPY 1.0 pips. Margin shown at 1:30.

## To production

1. Replace `js/feed.js` with a licensed market-data adapter (same `get / spot / tick` interface).
2. Point `Aurix.CFG.ai.endpoint` to a server route that calls an LLM with `explain.context()` data; keep the key on the server.
3. Move the demo account to server-side accounts when sign-in exists.
4. Publish under `/terminal/` on bg1.site only after approval.
