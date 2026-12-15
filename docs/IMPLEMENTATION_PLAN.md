# Aurix — Implementation & Migration Plan

Status: **awaiting approval**. Order follows ТЗ §15. Each phase ends with tests, docs, a tagged git commit and acceptance criteria. Complexity: S ≈ 1–2 days, M ≈ 3–5 days, L ≈ 1–2 weeks of focused work (estimates for one developer with assistant support; calendar time depends on approvals and third-party sign-ups).

## 0. Decisions needed from the owner before Phase 1

| # | Decision | Recommendation | Why it blocks |
|---|---|---|---|
| D1 | Platform | Option A: Cloudflare Workers + D1 (Workers Paid, $5/mo) | Determines language, DB and deploy tooling |
| D2 | Market data | Start with ECB daily (free); budget ≈ $149+/mo for a commercial intraday licence when ready | 1m–4h charts cannot be shown legally without it |
| D3 | AI provider and monthly cap | An LLM API with server-side key; set a hard monthly budget | Needed for Phase 5; owner must create the account and add the key as a secret |
| D4 | E-mail sending | Transactional provider (e.g. Cloudflare Email Sending, Resend, Postmark) or HostiQ SMTP on `mail.bg1.site` | Needed for verification/reset in Phase 9 |
| D5 | Legal entity & payment provider | Company details + lawyer review of Terms/Privacy/financial-promotion rules per target country | Payments stay off until done (ТЗ §12) |
| D6 | Legacy VIP requests (14 people) | Reply that VIP is discontinued and offer the free platform + waitlist | They were promised access; migration keeps their data |
| D7 | Pocket Option | Keep only as an optional, disclosed partner link (or remove) | ТЗ requires broker independence |

## 1. Immediate hardening (can run now, low risk) — **S**

| Change | Why | Affects | Risk | Test | Rollback |
|---|---|---|---|---|---|
| Rotate Telegram bot token; add `IP_SALT` Worker secret | S1, S2 | Worker notifications | Notifications pause if secret mistyped | Send a waitlist test, confirm message | Re-enter previous secret |
| Security headers via Cloudflare Transform Rule (CSP report-only first, then enforce; Referrer-Policy; X-Frame-Options; Permissions-Policy); hide `X-Powered-By` | S5, S6 | All pages | Over-strict CSP breaks Telegram SDK/fonts | Run CSP in report-only for a week; check console on desktop/mobile/Telegram | Disable the rule |
| Turnstile on the waitlist form | S3 | Form UX, both endpoints | Bots blocked ≠ users blocked if misconfigured | Submit from browser, curl without token → 403 | Feature flag in CFG + endpoints accept missing token |
| Remove unimplemented promises from the page (methodology claims, daily brief, Pro feature list wording) | ТЗ §2 rule "no placeholders as production" | Copy only | None | Visual check | Revert commit |
| Update README; delete unused webp from host; inspect and remove old backup folder | Hygiene, S8 | None | None | Site loads | Restore from git / backup |
| Reply to legacy requesters | D6 | Trust | — | — | — |

## 2. Phase plan

### P1 — Architecture approval & repo restructure — **S**
- Scope: create `/web`, `/api` (Worker TS + Wrangler), `/migrations`, `/tests`; CI (lint, unit tests, deploy to preview); keep current `index.html` served unchanged.
- Affects: build/deploy process only. Risk: deploy pipeline misconfig → mitigated by preview env.
- Tests: CI green; preview URL serves current page byte-identical.
- Rollback: CI is additive; production still deployable manually.
- Acceptance: one-command deploy to preview and prod, documented.

### P2 — UI prototype (terminal layout) — **M**
- Scope: static clickable prototype of desktop (top nav, instruments sidebar, chart workspace, AI panel, bottom signals panel) and mobile (chart full-width, AI as separate panel); reuse current palette and assets. Served at `/terminal` (preview), landing stays.
- Tests: responsive checks 360/390/768/1280/1440; Lighthouse a11y ≥ 90.
- Rollback: separate route, no effect on `/`.
- Acceptance: owner approves layout before data wiring.

### P3 — Trading terminal + Market Data integration — **L**
- Scope: Market Data Adapter with ECB provider (v2 endpoint, ECB explicitly), candle ingestion cron, `market_candles` in D1, `/api/candles` with source/freshness; Lightweight Charts (candles/line for 1d), EMA/RSI overlays computed server-side; instrument + timeframe switch (intraday disabled with an honest "requires data licence" state until D2).
- Affects: replaces in-browser fetch of Frankfurter in the terminal; landing replay keeps working until ported.
- Risks: provider outage → cache + stale badge; timezone/market-hours bugs → unit tests with fixed fixtures.
- Tests: adapter contract tests (fixtures), gap detection, indicator golden tests (values identical to current `index.html` functions on the same series), e2e chart render.
- Rollback: terminal route flag off; ingestion cron can be disabled.
- Acceptance: MVP criteria 1–4 for 1d data; source + last update visible.

### P4 — Strategy Engine (v0.1 = existing rule) + Risk Engine — **M**
- Scope: port `runRule` exactly (see PROJECT_AUDIT §2) as `strategy_versions` v0.1 with rules JSON and hash; Risk Engine with `instruments` specs (pip size, contract size, quote currency conversion), R:R and sizing API.
- Tests: golden test — server results for a fixed ECB series must equal the current browser replay trade list; property tests for sizing (JPY vs USD-quoted pairs).
- Rollback: engine is read-only until P6 publishes signals.
- Acceptance: replay on the landing and terminal produce identical trades; risk calculator values match current calculator.

### P5 — AI Assistant — **M/L**
- Scope: `/api/ai/ask` with structured context (instrument, tf, candles summary, indicators, strategy status, active signal, stats with sample size, timestamp, source); system prompt enforcing observations / scenario / invalidation / risk / timestamp format; numeric post-check; guest demo quota by session; conversation storage for registered users later.
- Risks: hallucinated numbers (post-check), cost (per-plan quotas, global monthly cap), prompt injection via user text (context is data-only, no tools that change state).
- Tests: scripted Q&A suite incl. "no valid setup" cases; assert every number in answers exists in context; load test of quota limits.
- Rollback: feature flag hides the panel.
- Acceptance: MVP criteria 5–6.

### P6 — Signal Journal (lifecycle, immutability, public verification) — **M**
- Scope: lifecycle Candidate→Validated→Published→Active→Completed/Invalidated/Expired; append-only `signal_events` with hash chain; outcome evaluation cron with documented spread assumption; public `/api/journal` + daily snapshot committed to GitHub; landing "Track record" reads the new journal. `calls.json` retired (kept as redirect/compat file).
- Risks: publishing wrong signals is irreversible by design → publish only from P3 data that passed freshness checks; start with 1d timeframe.
- Tests: tamper test (modify a row → chain verification fails), replay of lifecycle from fixtures, outcome rules incl. gaps/missing data.
- Rollback: stop the publish cron; already published events stay (by design).
- Acceptance: MVP criteria 7–9.

### P7 — Authentication — **M**
- Scope: register/login/logout, e-mail verification, password reset, sessions (see SECURITY_REVIEW requirements), CSRF, rate limits, guest sessions.
- Tests: security test list (enumeration, brute force, CSRF, session fixation, token reuse), e2e flows.
- Rollback: feature flag; no user data on the landing depends on it.
- Acceptance: MVP criterion 10, 13.

### P8 — Free / Pro entitlements — **S/M**
- Scope: `plans.limits_json` configurable; server-side checks in every gated handler; waitlist leads → invite flow. Payments **off** until D5.
- Tests: matrix tests guest/free/pro × each endpoint; tampering with client state has no effect.
- Acceptance: MVP criterion 11.

### P9 — Admin panel — **M**
- Scope: separate `/admin` (role `admin`, optional Cloudflare Access in front), users, limits, AI usage, instruments, strategy versions, signals/outcomes, market data health, errors, audit log.
- Tests: non-admin gets 403 on every admin route; every admin action creates an audit row.

### P10 — Analytics & acquisition — **S/M**
- Scope: first-party events (visit, guest session, registration, first chart interaction, AI use, signal view, upgrade), UTM/TikTok attribution stored on the anonymous session and carried to the user on signup; consent/disclosure in Privacy Policy; simple funnel view in admin.
- Tests: event schema validation; attribution survives signup.

### P11 — Production hardening — **M**
- Scope: backups to R2 + restore drill, alerting, load test for TikTok spikes, CSP enforce, dependency pinning, runbooks (deploy, rollback, incident).

## 3. Data migration plan

1. Freeze: export `~/vip_claims.json` and KV `claim:*`/`wait:*` to a dated archive (owner-only storage).
2. Verify: JSON validity, de-duplicate by `(trader_id, telegram)` keeping the earliest, compare counts host vs KV, list discrepancies.
3. Load into D1 `leads` (`kind='legacy_claim'` / `'waitlist'`) preserving `created`, `source`, original IDs; re-hash IPs with the new secret salt or drop them.
4. Keep the old endpoints writing in parallel for one release; then switch the form to `/api/leads` and leave `submit_claim.php` returning 410 after a grace period.
5. `calls.json` has no data — nothing to migrate; publish the new journal location.
Rollback at any step: the original files stay untouched until the owner approves deletion.

## 4. Current manual deploy procedure (until CI)

1. Commit to `main` (GitHub web upload or local git). Note the commit hash.
2. cPanel → upload files fetched from `raw.githubusercontent.com/<repo>/<hash>/…` into `public_html` (overwrite).
3. Worker: Dashboard → `aurix-claims` → Edit code → paste `worker/aurix-claims.js` from the same commit → Deploy.
4. Local copy: `git pull --ff-only` in `Downloads\noctua`.
5. Verify live (page loads, form test, Telegram message), remove test data.
Rollback: repeat step 2/3 with the previous commit hash; Worker can also roll back in Dashboard → Deployments.

## 5. MVP scope summary

P1 → P8 plus P11 basics deliver ТЗ §16 criteria 1–15 for **1d data**; intraday timeframes follow as soon as D2 is approved and licensed (adapter change only). P9–P10 can run in parallel after P7.
