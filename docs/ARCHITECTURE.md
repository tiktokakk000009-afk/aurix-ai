# Aurix — Architecture (current and recommended target)

Status: **proposal for approval** (Phase 0). Nothing below is implemented unless marked "current".

## 1. Current architecture

```
Browser (bg1.site, or Telegram Mini App)
  │  index.html  (UI + replay + calculator + log viewer, vanilla JS)
  ├─► api.frankfurter.dev  (ECB daily rates, called from the browser)
  ├─► /calls.json          (static public signal log, empty)
  ├─► /submit_claim.php ──► ~/vip_claims.json           (HostiQ, PHP 8.5)
  └─► aurix-claims.workers.dev ──► KV CLAIMS + Telegram Bot API (admin chat)
Cloudflare zone bg1.site (proxy, TLS Full strict) ─► HostiQ shared hosting (origin)
```

Properties: no server-side state except two JSON/KV stores; all analytics run in the browser; deployment is manual.

## 2. Options for the target platform

| | **A. Cloudflare-native (recommended)** | B. HostiQ shared: Python (Passenger) + MySQL + cron | C. VPS: Python FastAPI + PostgreSQL + Redis |
|---|---|---|---|
| Runtime | Workers (TypeScript), Cron Triggers, D1 (SQLite), KV, R2 | Python via CloudLinux selector, MariaDB, cPanel cron | Full Linux, systemd, Nginx |
| Already in use | Yes (zone, Worker, KV, secrets) | Yes (hosting) | No |
| Background jobs | Cron Triggers (up to 15 min CPU per run on Paid) | cron only; Passenger apps sleep when idle | Any |
| Secrets | Worker secrets | files outside webroot | env / vault |
| Ops burden | Lowest (no servers) | Medium (shared limits, antivirus surprises) | Highest (patching, backups, monitoring) |
| Cost | Workers Paid $5/mo minimum (incl. KV, D1 quotas) | included in current hosting | VPS fee + admin time |
| Python ecosystem (pandas/TA-Lib) | No (TS; indicators written in-house, ~200 lines) | Yes | Yes |
| Risks | Vendor lock-in; D1 10 GB per DB; CPU limits per request | Shared-host limits, no WebSockets, antivirus removed outbound code before | Single point of failure unless managed |

**Recommendation: A**, keeping the HostiQ origin for static files during migration.
Why: it reuses what already works (zone, Worker, secrets), gives server-side scheduling and a relational DB without running servers, keeps secrets off the shared host, and costs $5/month. The strategy and indicator logic is small and deterministic, so the Python ecosystem is not needed in v1; offline research/backtests can still be done in Python and must reproduce the same numbers (golden tests).

Reconsider C only if: tick-level/WebSocket streaming to many users is required, or ML models need Python at inference time.

## 3. Target architecture (option A)

```
Browser (desktop/mobile/Telegram)
  │  static app (HTML/CSS/TS modules, Lightweight Charts)  ← served from HostiQ origin, later Workers Static Assets
  └─► https://bg1.site/api/*   (Workers Route on the zone → same origin, first-party cookies, no CORS)
        Worker "aurix-api"
          ├─ auth/        sessions, register, verify, reset (D1 + e-mail provider)
          ├─ market/      Market Data Adapter → provider(s) → D1 market_candles (+ KV hot cache)
          ├─ ta/          Technical Analysis Engine (EMA, RSI, ATR, structure) — pure functions
          ├─ strategy/    Strategy Engine (versioned rule sets, v0.1 = current replay rule)
          ├─ risk/        Risk Engine (instrument specs, sizing, R:R)
          ├─ signals/     lifecycle + append-only events + public journal export
          ├─ ai/          AI Interpretation Layer (LLM gets only structured context)
          ├─ admin/       role-checked, audit-logged
          └─ analytics/   first-party events (UTM, session, funnel)
        Cron Triggers: candle ingestion, signal evaluation, journal publication, retention, backups
        D1 (system of record) · KV (cache, rate limits) · R2 (nightly backups, journal snapshots)
        Secrets: DATA_API_KEY, AI_API_KEY, TG_BOT_TOKEN, IP_SALT, SESSION_PEPPER, EMAIL_API_KEY
```

### 3.1 Module boundaries (ТЗ §6 separation)

| Module | Input | Output | Must not |
|---|---|---|---|
| Market Data Engine | provider responses | validated candles `{instrument, tf, ts, o,h,l,c, source, received_at}` + freshness status | label delayed data as real-time |
| Technical Analysis Engine | candles | indicator series, levels, structure flags | call providers or the LLM |
| Strategy Engine | TA output + strategy version | candidate signals with reasons and invalidation rules | change rules without a new version |
| Risk Engine | signal + instrument spec + user settings | stop/target, R:R, size, exposure | assume one pip value for all instruments |
| Signal service | candidates | lifecycle events (append-only), outcomes | edit or delete published events |
| AI Interpretation Layer | JSON snapshot from the modules above + user question | text answer quoting only snapshot values + timestamp + source | invent prices, indicators, outcomes or signal status |

### 3.2 Market Data Adapter

Interface (per provider): `getCandles(instrument, tf, from, to)`, `getLatest(instrument)`, `meta()` → `{source, licence, delay, supportedTf}`. Every stored candle keeps `source` and `received_at`. Freshness monitor compares the newest candle time with the expected bar close (market hours aware: FX closes Fri 22:00 UTC → Sun 22:00 UTC); missing bars are recorded, not interpolated. UI always shows "Source · last update · delayed/EOD" badges.

### 3.3 AI layer

- The Worker builds a context object (instrument, timeframe, last N candles summary, indicator values, active/recent signals, strategy stats with sample size, data timestamp and source) and sends it with a fixed system prompt to the LLM API. The browser never sees the API key.
- Answers must cite the snapshot timestamp; "No valid trading setup at the moment" is a first-class answer when the Strategy Engine returns none.
- Post-check: numbers in the answer are compared to the snapshot; mismatches are rejected or flagged.
- Quotas per plan from the `plans` table; conversation storage per user (guests: session only).
- Provider: any LLM API with server-side keys (e.g. Anthropic Claude). Cost is per token; limits per plan cap the spend.

### 3.4 Signal journal verifiability

- `signal_events` is append-only (no UPDATE/DELETE grants in code; DB trigger rejects changes).
- Each event stores `prev_hash` and `hash = SHA-256(prev_hash ‖ canonical_json(event))` → tamper-evident chain.
- On publication the event is exported to the public journal (`/api/journal` + daily JSON snapshot) and committed to the public GitHub repo by a bot token with `contents:write` on that repo only. GitHub's commit timestamps give third-party time evidence; the hash chain lets anyone verify that nothing was rewritten.
- Outcomes are computed by the same versioned rules from stored candles, including a fixed spread assumption per instrument (documented), and recorded as new events.

## 4. Market data provider comparison (for approval)

Requirement: OHLC for EUR/USD, GBP/USD, USD/JPY at 1m–1d, shown publicly on bg1.site (= **external display / commercial use**).

| Provider | Free tier | Public (external) display on a commercial site | Notes |
|---|---|---|---|
| Frankfurter / ECB (current) | Free, no key | Allowed; provider terms apply | **Daily reference rates only** — no intraday, not market quotes |
| Twelve Data | Basic: 800 req/day, **internal non-display use only** | Business "Venture" plan from **$149/mo** lists external display data | 1,300+ FX pairs, long history; verify FX licence terms in writing before purchase |
| Massive (ex-Polygon.io) | Individual plans | Individual plans are individual use; **Currencies Business $999/mo** | Real-time, 10+ years history |
| Alpha Vantage | 25 req/day | Free/premium plans are personal use; commercial = contact sales | FX intraday is a premium endpoint |
| Finnhub | — | Forex plans from $49.99/mo marked "Personal Use" | Commercial terms by request |

Conclusion: a legally displayable intraday feed costs roughly **$149/mo or more**. Options:
1. **MVP-lite:** daily (1d) charts on ECB data only, intraday timeframes hidden until a licence is bought. Cheapest, honest, limits the product.
2. **MVP-full:** buy a commercial display plan (Twelve Data Venture is the lowest verified option), use ECB as a fallback/cross-check.
3. Broker data feeds (e.g. a regulated FX broker's API) require a written redistribution agreement — possible later with a partnership.

No provider key will be used until the owner signs up and accepts the licence; the adapter ships with ECB first.

## 5. Charting

TradingView **Lightweight Charts** (Apache-2.0). Licence requires naming TradingView as the creator: keep the built-in attribution logo (`layout.attributionLogo`) or add the NOTICE text with a link to tradingview.com on a page users can see. Supports candlesticks, panes (RSI), markers (entries/exits), price lines (SL/TP), crosshair, zoom/scroll. Load from a pinned version (self-hosted file) to avoid CDN drift.

## 6. Data model (D1 / SQLite, normalized)

Core tables (all have `id`, `created_at`, `updated_at` where mutable):

- `users(email UNIQUE, email_verified_at, password_hash, role, status)` · `user_sessions(id_hash UNIQUE, user_id FK, expires_at, ip_hash, ua)` · `email_tokens(user_id, purpose, token_hash UNIQUE, expires_at, used_at)`
- `plans(code UNIQUE, price_cents, limits_json)` · `subscriptions(user_id FK, plan_id FK, status, provider, provider_ref, period_end)`
- `instruments(symbol UNIQUE, base, quote, pip_size, contract_size, quote_ccy, active)`
- `market_data_sources(code UNIQUE, licence, delay_s)` · `market_candles(instrument_id, tf, ts, o,h,l,c, source_id, received_at, UNIQUE(instrument_id, tf, ts, source_id))`
- `strategies(code UNIQUE)` · `strategy_versions(strategy_id, version, rules_json, hash, published_at, UNIQUE(strategy_id, version))`
- `signals(public_id UNIQUE, instrument_id, tf, strategy_version_id, direction, entry, stop, target, created_at, source_id, explanation, invalidation_json)` — immutable after publish
- `signal_events(signal_id, seq, type, payload_json, prev_hash, hash UNIQUE, created_at, UNIQUE(signal_id, seq))` — append-only
- `signal_results(signal_id UNIQUE, outcome, exit_price, r_multiple, rules_version, computed_at)`
- `ai_conversations(user_id NULL, session_id)` · `ai_messages(conversation_id, role, content, context_hash, tokens_in, tokens_out)`
- `user_watchlists(user_id, instrument_id, UNIQUE)` · `user_preferences(user_id UNIQUE, json)`
- `analytics_events(session_id, user_id NULL, name, props_json, utm_*, created_at)` · `audit_logs(actor_id, action, target, payload_json, created_at)`
- Migration targets: `leads(kind, telegram, email, pairs_json, source_json, created_at)` for waitlist + legacy claims.

Indexes: `(instrument_id, tf, ts)`, `(signal_id, seq)`, `(user_id, created_at)`, `analytics_events(created_at, name)`.

Volume check: 3 pairs × 1m candles ≈ 1.1 M rows/year/pair-set — within D1's 10 GB per database on Workers Paid.

## 7. Deployment and rollback (target)

- Repo layout: `/web` (static app), `/api` (Worker, TypeScript), `/docs`, `/migrations` (numbered SQL), `/tests`.
- Wrangler-based deploys from CI (GitHub Actions) with a Cloudflare API token stored as a GitHub secret; preview environment on `*.workers.dev` with a separate D1 database.
- Rollback: Worker versions → `wrangler rollback` / dashboard "Deployments"; static files → redeploy previous git tag; DB → forward-only migrations + D1 Time Travel restore for emergencies.
- Until CI exists: the current manual path (GitHub → cPanel upload from a pinned commit; Worker paste) is documented in `IMPLEMENTATION_PLAN.md`, and every deploy references a commit hash.

## 8. Key risks

| Risk | Mitigation |
|---|---|
| Data licence cost or terms block intraday | Ship 1d first; adapter allows swapping providers |
| LLM states wrong numbers | Structured context only, numeric post-check, "no setup" path, disclaimer |
| Regulatory: signals + paid plan can be "investment advice"/financial promotion in some jurisdictions (UK FCA, EU MiFID, etc.) | Legal review per target market before Pro payments; geo-restrict if needed; keep educational framing |
| TikTok traffic spikes | Static assets cached at the edge; API rate limits; candles served from cache |
| Vendor lock-in (Cloudflare) | Plain SQL schema, adapters, exportable backups |
