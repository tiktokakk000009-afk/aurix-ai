# Aurix — Project Audit (Phase 0)

Audit date: 2026-12-16 · Repository: `tiktokakk000009-afk/aurix-ai` @ `aa17d3f` (branch `main`, 21 commits) · Live site: https://bg1.site

Method: read every tracked file, the git history, the live hosting (cPanel UAPI, read-only), the Cloudflare zone/Worker/KV, and probed the live site from a browser. No production code or configuration was changed during the audit.

---

## 1. What exists today

### 1.1 Repository

| Path | Size | Role | Status |
|---|---|---|---|
| `index.html` | 51 KB | Whole product UI: CSS + markup + ~400 lines of vanilla JS, no build step | Live |
| `legal.html` | 8 KB | Terms, Privacy, Risk Disclosure, Affiliate Disclosure | Live |
| `submit_claim.php` | 6 KB | Form endpoint: Pro waitlist (`kind=waitlist`) + legacy Trader ID requests | Live |
| `worker/aurix-claims.js` | 6 KB | Cloudflare Worker: same validation, KV backup, Telegram notification | Live (pasted into dashboard manually) |
| `calls.json` | 15 B | Public signal log, `{"signals":[]}` | Live, empty |
| `bot.py` | 3 KB | aiogram launcher bot (`/start`, menu button) | **Not running anywhere** |
| `og.png`, `aurix.webp`, `aurix-540.webp` | 200 KB | Social image; two hero images | webp files are no longer used by the page |
| `aurix_config.example.php` | 1 KB | Template for server config (IP salt, allowed hosts) | OK |
| `README.md` | 5 KB | Docs | **Outdated** (describes the old Mini App, game, PHP < 7.4) |
| `.env.example`, `requirements.txt`, `.gitignore` | — | Bot config; ignores `.env`, `aurix_config.php`, `vip_claims.json`, rate-limit file | OK |

No package manager, no build, no tests, no CI. Git history scan found **no committed secrets** (searched for Telegram token, API key and password patterns across all commits).

### 1.2 Hosting (HostiQ shared, cPanel, CloudLinux)

| Item | Finding |
|---|---|
| PHP | **8.5.13** (from `X-Powered-By`), not "< 7.4" as README says. Handler still avoids PHP 7.4+ syntax — harmless. |
| Databases | MariaDB 10.11 available (0 of 50 DBs used); PostgreSQL feature enabled |
| Runtimes | CloudLinux **Python Selector** and **Node.js Selector** enabled (Passenger apps), SSH, cron, API tokens |
| Cron | No cron jobs configured |
| Disk | 3 MB of 25 GB used, 394 of 200,000 inodes |
| `public_html` | `.htaccess` (HTTPS + www→apex redirect, cache headers), `.user.ini` (errors → `~/logs/php.error.log`, file absent = no errors), `index.html`, `legal.html`, `calls.json`, `submit_claim.php`, images, `og.png` |
| Outside webroot | `aurix_config.php` (0600), `vip_claims.json` (0600), `.aurix_ratelimit.json` (0600), `bg1-old-crypto-20261213/` (old site backup incl. `calls_upload.php`) |
| Sensitive paths from the web | `.htaccess`, `.env`, `.git/config`, `.user.ini`, `php.ini` → 403; `aurix_config.php`, `vip_claims.json`, `error_log`, `bot.py`, `README.md` → 404 ✔ |
| Antivirus constraint | Host antivirus previously deleted a PHP file that forwarded form data to `api.telegram.org`. Outbound notification therefore lives in the Worker. |

### 1.3 Cloudflare (Free plan, account `85aa47ce…`)

- Zone `bg1.site` proxied, SSL **Full (strict)**, Always Use HTTPS on. Mail records DNS-only (MX, SPF, DKIM, DMARC kept).
- Worker `aurix-claims` on `aurix-claims.tiktokakk000009.workers.dev` (not on a zone route), bindings: KV `CLAIMS`, var `TG_ADMIN_CHAT_ID`, secret `TG_BOT_TOKEN`.
- KV `CLAIMS`: `claim:*` backup copies of the legacy requests (incl. duplicates), no test data left.
- **No HSTS**, no security headers added at the edge, no WAF custom rules, no Turnstile.
- Note: the "Cloudflare Developer Platform" connector available to the assistant points to a *different* Cloudflare account; the dashboard is the only management path today.

### 1.4 Live verification (2026-12-16)

| Feature | Result |
|---|---|
| Page loads, ECB rate strip, replay chart on real data | ✔ (ECB rates 2026-12-15) |
| Track record block | ✔ renders, empty state (no signals) |
| Position-size calculator | ✔ |
| Pro waitlist form → PHP + Worker → Telegram | ✔ end-to-end tested, test record removed |
| Legacy Trader ID form | Removed from UI; endpoints still accept it (backward compatibility) |
| Affiliate link passthrough (`sub_id→sub_id1`, `click_id`, `utm_source→site_id`, `utm_campaign→sub_id3`, `utm_content→sub_id4`, `v→sub_id2`, `cid=996116`) | ✔ all six verified on the live link |
| Legal pages | ✔ `legal.html` with 4 anchors, linked from footer |
| Telegram bot @AItrade_aurix_bot | Menu button opens site ✔; **`/start` gets no reply** (bot.py not hosted) |
| "Free plan: daily market brief in Telegram" | **Not implemented** |

### 1.5 Data inventory

| Store | Content | Integrity |
|---|---|---|
| `~/vip_claims.json` | 15 legacy Trader ID requests (2026-12-13 → 12-15): 10 unique Trader IDs, 5 duplicates, tiers Starter 10 / Elite 5, **0 with campaign attribution** | Valid JSON array, no `kind` field on old rows (treat missing as `claim`) |
| KV `CLAIMS` | Backup copies of the same requests (`claim:<iso>:<id>`) | Superset/duplicates of the JSON file; no `wait:*` keys |
| `calls.json` | Empty | — |
| Telegram admin chat | Notification history (not a system of record) | — |

---

## 2. Current replay strategy — exact rules (as implemented in `index.html → runRule`)

This is the only strategy in the codebase. It must be preserved as **strategy v0.1** and not changed silently.

- **Data:** daily ECB reference closes (one fixing per working day ~16:00 CET) via Frankfurter **v1** API. GBP/USD = USD/GBP cross, USD/JPY = JPY/USD cross. Closes only (no OHLC).
- **Indicators:** EMA(10) and EMA(30) seeded with the first close; RSI(14) with Wilder smoothing; "volatility" = mean absolute close-to-close change over 14 bars (a proxy, **not ATR**).
- **Entry condition at bar i** (i ≥ 31):
  - Long: EMA10 crosses above EMA30 (`e10[i-1] ≤ e30[i-1]` and `e10[i] > e30[i]`) **and** 50 < RSI < 70.
  - Short: EMA10 crosses below EMA30 **and** 30 < RSI < 50.
  - Otherwise the crossover is logged as "filtered" with the reason. Only one open trade at a time.
- **Levels:** entry = close[i]; stop distance `sd = 1.5 × vol[i]`; stop = entry ∓ sd; target = entry ± 2·sd (2R).
- **Exit:** first later close at/through the stop → stop; at/through the target → target; neither within 20 bars → time exit at close[i+20]; data ends first → open.
- **Result:** `R = dir × (exit − entry) / sd` (a stop can be worse than −1R because fills are on closes).
- **Stats:** win = R > 0; profit factor = Σwins / |Σlosses|; max drawdown on cumulative R. No spread, commission or slippage.

---

## 3. Classification

### 3.1 Working
- Static page delivery through Cloudflare, HTTPS, redirects.
- Replay on real ECB data, rule stats, small-sample warning.
- Position-size calculator (USD-quoted pairs $10/pip/lot; USD/JPY via latest rate).
- Waitlist capture with dual storage (host JSON + KV) and Telegram notification.
- Affiliate tracking passthrough.
- Legal pages and disclosures.

### 3.2 Broken or not delivered
1. **Bot `/start` silent** — `bot.py` is not deployed; Free plan button "Open in Telegram" leads to a bot that does not answer.
2. **Promised but not implemented content** (conflicts with ТЗ rule "no placeholder functionality as production"):
   - Methodology claims a trained scoring model, ATR(14), economic-calendar filter, 1h/4h signals, "published at the same moment" — none exist yet.
   - Free plan promises a daily Telegram market brief.
   - Pro plan lists features (1h/4h signals, alerts, journal, CSV) that do not exist (it is labelled "Waitlist", which mitigates but does not remove the issue).
3. **README** describes a product that no longer exists.
4. **Frankfurter v1** is deprecated in favour of v2 (still available "indefinitely" per provider); v2 default blends providers, so ECB must be requested explicitly.

### 3.3 Deprecated (keep for compatibility, remove later)
- Legacy Trader ID / VIP flow in `submit_claim.php` and Worker (tiers Starter/Pro/Elite, deposit amounts).
- `aurix.webp`, `aurix-540.webp`, `TIERS` constant, `/home/bgsite/bg1-old-crypto-20261213/`.
- Telegram WebApp SDK loaded on every visit (only needed inside Telegram).

### 3.4 Business/data issues
- 14 real users submitted Trader IDs expecting "VIP" access that no longer exists → need an answer before any migration.
- No attribution on any stored request → current TikTok/UTM tracking produces no usable funnel data.
- Pocket Option (fixed-time contracts) is still the only partner; the new ТЗ requires broker independence.

---

## 4. Technical limitations that shape the architecture

| Constraint | Impact |
|---|---|
| Shared hosting: no long-running processes, no WebSockets, Passenger apps restart on idle | Signal engine and market-data polling need cron or an external scheduler |
| Host antivirus removed PHP code calling Telegram | Outbound integrations safer outside the shared host |
| Free FX data is daily-only or licensed for personal/internal use | 1m–4h candles on a public site require a paid licence with **external display** rights (see ARCHITECTURE §4) |
| Single-file frontend, no build | Fine for a landing page; a terminal with charts, auth and state needs modules |
| No test suite, manual deploy (GitHub web upload → cPanel API → dashboard paste) | High regression and drift risk; rollback is manual |
| Cloudflare Free plan | Workers Free limits (daily KV writes 1,000, D1 limits enforced since 2026-09-01) |

Full security findings: `SECURITY_REVIEW.md`. Target architecture: `ARCHITECTURE.md`. Plan: `IMPLEMENTATION_PLAN.md`.
