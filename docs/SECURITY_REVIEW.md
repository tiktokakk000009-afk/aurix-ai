# Aurix — Security Review (Phase 0)

Scope: repository @ `aa17d3f`, live site https://bg1.site, HostiQ hosting, Cloudflare zone and Worker `aurix-claims`. Review date 2026-12-16. Severity: **High** = fix before any user accounts or payments; **Medium** = fix in hardening of the next phase; **Low** = hygiene.

## Summary

The current attack surface is small (static page + one form endpoint, no accounts, no database). Nothing critical is exposed: secrets are outside the webroot or in Cloudflare secrets, sensitive files return 403/404, git history contains no secrets. The main risks are around **secret hygiene, spam on the public form endpoints, missing browser security headers** and **privacy of hashed IPs**. These must be fixed before user accounts are introduced, because accounts multiply the impact of each one.

## Findings

| # | Severity | Finding | Evidence | Recommendation |
|---|---|---|---|---|
| S1 | **High** | Telegram bot token was pasted into a chat conversation | Token value shared in the 2026-12-13 ТЗ; also stored in local `Downloads\noctua\.env` (git-ignored) | Revoke with BotFather `/revoke`, set the new token as the Worker secret and in `.env`. Never paste secrets into chats/tickets. |
| S2 | **High** | Worker hashes IPs with a public, constant salt (`"aurix|" + ip`, SHA-256, 8 bytes) | `worker/aurix-claims.js` is in a public repo | IPv4 space is 2³² — hashes are reversible offline. Move the salt to a Worker secret (`IP_SALT`) and rotate; treat existing `ip_hash` values as personal data. |
| S3 | Medium | Public form endpoints accept non-browser clients | PHP allows an empty `Origin`; the Worker checks `Origin`, which any script can spoof | Add Cloudflare Turnstile to the form, verify the token server-side in both endpoints; keep rate limits. |
| S4 | Medium | KV-based rate limit is not atomic | KV is eventually consistent; parallel requests can pass the 3/10 min limit | Acceptable for a waitlist. For auth endpoints use Durable Objects or D1 with a unique constraint / Cloudflare Rate Limiting rules. |
| S5 | Medium | No browser security headers | Live responses have no `Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy`, `Permissions-Policy` | Add via Cloudflare Transform Rules or `.htaccess`. CSP must allow `telegram.org` (Mini App), `fonts.googleapis.com/gstatic.com`, Frankfurter, the Worker. Enable HSTS after confirming all subdomains serve HTTPS (mail/cpanel are DNS-only). |
| S6 | Low | Server banner leaks PHP version | `X-Powered-By: PHP/8.5.13` | `expose_php = Off` via MultiPHP INI Editor or `Header unset X-Powered-By`. |
| S7 | Low | Third-party scripts without integrity pinning | `telegram-web-app.js` and Google Fonts loaded on every visit | Load the Telegram SDK only inside Telegram; self-host fonts (also removes a GDPR data transfer to Google). |
| S8 | Low | Old backup with a former upload script | `/home/bgsite/bg1-old-crypto-20261213/calls_upload.php` (outside webroot) | Check it for credentials, rotate anything found, then delete the folder. |
| S9 | Low | Flat-file storage is rewritten in full on every submit | `vip_claims.json` read-modify-write under `flock` | Fine at current volume; replace with a database before accounts. |
| S10 | Low | Personal data retention not enforced | Waitlist/claims kept indefinitely; Privacy Policy promises "launch + 12 months" | Add a retention job when the database exists. |
| S11 | Info | Multiple control planes | Two HostiQ client accounts exist on the same browser; the assistant's Cloudflare connector targets another account | Document which account owns which asset; enable 2FA on HostiQ, Cloudflare, GitHub, Telegram. |

## Verified OK
- `aurix_config.php`, `vip_claims.json`, rate-limit file: outside `public_html`, mode 0600.
- `.env`, `.git/`, `.htaccess`, `.user.ini`, `php.ini` → 403; `error_log` absent.
- Output escaping: dynamic values in `index.html` go through `escH()` or numeric formatting; no `eval`, no user HTML rendered.
- Worker secrets: `TG_BOT_TOKEN` stored as a Cloudflare secret, never sent to the browser.
- CORS on the Worker restricted to `https://bg1.site` and `https://www.bg1.site`.
- Honeypot field and input validation on both endpoints (formats for Telegram username, e-mail, pairs).
- TLS: Cloudflare Full (strict) with a valid origin certificate.

## Requirements for the target platform (from ТЗ §14)

These are design inputs for Phase 6+ and are not implemented yet:

1. Passwords: Argon2id (or scrypt/PBKDF2-SHA256 with ≥600k iterations if Argon2 is unavailable in the runtime), per-user salt, pepper in a secret.
2. Sessions: opaque random IDs (≥128 bits) stored server-side, cookie `__Host-aurix_sid; Secure; HttpOnly; SameSite=Lax; Path=/`, rotation on login, idle + absolute expiry, server-side logout.
3. CSRF: SameSite cookies **plus** a per-session token on state-changing requests (double-submit or header-based); same-origin API under `bg1.site/api/*` to avoid third-party cookies.
4. E-mail verification and password reset: single-use, hashed, 30–60 min tokens; uniform responses to prevent account enumeration.
5. Authorization: every API handler checks the plan server-side from the database; the frontend never decides entitlements.
6. Rate limits: per IP and per account on login, registration, reset and AI endpoints (Cloudflare Rate Limiting rules + application counters).
7. SQL: parameterized queries only (D1 `prepare().bind()` / PDO prepared statements).
8. Audit log: append-only table for admin actions, plan changes, signal publication.
9. Secrets: Cloudflare Worker secrets / server environment only; never in the repo or the page. AI and data-provider keys are server-side only.
10. Backups: D1 Time Travel (7 days Free / 30 days Paid) **plus** a nightly export to R2 or the host; documented restore drill.
11. Monitoring: Workers Logs + error alerts to the admin Telegram chat.
