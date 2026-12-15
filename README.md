# Aurix AI — Telegram Mini App

Files:
- `index.html` — the whole Mini App (one file). Images: `aurix.webp`, `aurix-540.webp` (hero), `og.png` (link preview, 1200×630). Opens as a normal website in a browser too.
- `bot.py` — small launcher bot: `/start` shows an "Open Aurix AI" button and sets the menu button.
- `requirements.txt`, `.env.example` — for the bot.

## 1. Fill in your settings
Open `index.html`, find `const CFG=` near the top of the script and set:
- `primaryBrokerUrl` / `backupBrokerUrl` — partner links; `useBackup:true` switches every button to the mirror
- `promoCode`, `bonusText`, `bonusTerms`, `offer` — check figures against the broker's current terms
- `telegram` — your channel; `miniapp` — the Mini App link from step 3 (used by "Share your score")
- `links`, `email`, `youtubeVideo`
- `signals` — real trades, then `sampleData:false`. Or drop a `calls.json` next to `index.html`:
  `{"signals":[{"time":1765630320,"pair":"EUR/USD OTC","dir":"call","exp":1,"status":"win"}]}` — it replaces the array and removes the "sample" tag automatically.

## 2. Host index.html on HTTPS (free options)
Telegram only opens Mini Apps from an `https://` address.

**GitHub Pages:** new public repo → upload `index.html` → Settings → Pages → Branch `main` / root → Save. URL looks like `https://<user>.github.io/<repo>/`.

**Cloudflare Pages:** dash.cloudflare.com → Workers & Pages → Create → Pages → Upload assets → drop the folder with `index.html`. URL looks like `https://noctua.pages.dev/`.

## 3. Register it in @BotFather
1. `/newbot` → name and username → copy the token.
2. `/newapp` → choose the bot → title, short description, a 640×360 image → paste your HTTPS URL → short name `app`. You get `https://t.me/<bot>/app`.
3. Optional: `/setmenubutton` → choose the bot → paste the URL → button text `Aurix AI`. (`bot.py` also does this automatically.)

## 4. Run the launcher bot (optional but recommended)
```
cp .env.example .env      # paste token, APP_URL, CHANNEL_URL
py -m pip install -r requirements.txt
py bot.py
```
For 24/7, run it on any small VPS or a free tier host.

## What changes inside Telegram
- Top site nav and sticky CTA are hidden; bottom tabs are always on.
- Telegram's **Main Button** shows "Start in one click" on Home, Signals and Bonus and opens the partner link.
- Telegram's **Back Button** returns to Home from any tab.
- Links open with Telegram's own link handler; the channel opens natively.
- Haptic feedback on tabs, flaps and game over.
- Aurix Run best score is saved in Telegram **CloudStorage**, so it follows the user across devices.
- "Share your score" opens Telegram's share sheet with a link to the Mini App.
- Vertical swipe-to-close is disabled so the game doesn't close the app.

## Before launch
- Replace sample data (signal log, emote progress) with real data or keep the "sample" labels.
- Keep the compact disclaimer in the footer and in the bot's `/start` text.
- Revoke any bot token that was ever sent in a chat or archive.

## Aurix VIP activation requests (Trader ID)
- The form on the site posts to `submit_claim.php` (in `public_html`).
- Requests are stored in `/home/<user>/vip_claims.json` — outside `public_html`, file mode 600. Rate limit: 3 requests per IP per 10 minutes.
- Server config: `/home/<user>/aurix_config.php` (outside `public_html`, from `aurix_config.example.php`) holds the IP salt and allowed hosts.
- Telegram notifications are off: the host's antivirus deleted the version of `submit_claim.php` that sent form data to a Telegram bot. Check new requests in `vip_claims.json` (cPanel → File Manager), or ask HostiQ support whether such a notifier can be allowed.
- The handler is written for PHP 7.0+ (the host runs an older PHP than 7.4).
- The promised activation time shown to users is `CFG.claim.eta` in `index.html`.
- Never commit `aurix_config.php`, `vip_claims.json` or `.aurix_ratelimit.json` (they are in `.gitignore`).

## Public signal log (`calls.json`)

The "Public track record" block reads `calls.json`. Append a signal **when it is published** (status `open`), then edit the same entry when it closes. Never delete entries: the GitHub commit history is the audit trail.

```json
{"signals":[
  {"id":"2027-01-05-EURUSD-1","pair":"EUR/USD","tf":"4h","dir":"long",
   "opened":"2027-01-05T08:00:00Z","entry":1.0841,"stop":1.0811,"target":1.0901,
   "status":"closed","closed":"2027-01-06T12:00:00Z","exit":1.0901,"r":2.0}
]}
```

`pair`: EUR/USD, GBP/USD or USD/JPY · `dir`: long/short · `r`: result in multiples of the planned risk (negative for losses).

## Pro plan / waitlist

* `CFG.pricing.pro.checkoutUrl` — paste a Stripe Payment Link there when Pro launches; until then the button opens the waitlist form.
* Waitlist sign-ups are POSTed with `kind:"waitlist"` to `submit_claim.php` (stored in `~/vip_claims.json`) and to the Worker (KV key `wait:<time>:<id>` + Telegram message).
* `CFG.company` (index.html) and `OP` (legal.html): fill in the operator's registered legal name, registration number, address and support e-mail.
