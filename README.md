# Noctua — Telegram Mini App

Files:
- `index.html` — the whole Mini App (one file). Opens as a normal website in a browser too.
- `bot.py` — small launcher bot: `/start` shows an "Open Noctua" button and sets the menu button.
- `requirements.txt`, `.env.example` — for the bot.

## 1. Fill in your links
Open `index.html`, find `const CFG=` near the top of the script and set:
- `telegram` — your channel, e.g. `https://t.me/noctua_channel`
- `miniapp` — the Mini App link from step 3, e.g. `https://t.me/noctua_bot/app` (used by "Share your score")
- `links` — Twitch, YouTube, TikTok, Kick, X, Pro page, disclaimer, privacy
- `email`

## 2. Host index.html on HTTPS (free options)
Telegram only opens Mini Apps from an `https://` address.

**GitHub Pages:** new public repo → upload `index.html` → Settings → Pages → Branch `main` / root → Save. URL looks like `https://<user>.github.io/<repo>/`.

**Cloudflare Pages:** dash.cloudflare.com → Workers & Pages → Create → Pages → Upload assets → drop the folder with `index.html`. URL looks like `https://noctua.pages.dev/`.

## 3. Register it in @BotFather
1. `/newbot` → name and username → copy the token.
2. `/newapp` → choose the bot → title, short description, a 640×360 image → paste your HTTPS URL → short name `app`. You get `https://t.me/<bot>/app`.
3. Optional: `/setmenubutton` → choose the bot → paste the URL → button text `Noctua`. (`bot.py` also does this automatically.)

## 4. Run the launcher bot (optional but recommended)
```
cp .env.example .env      # paste token, APP_URL, CHANNEL_URL
py -m pip install -r requirements.txt
py bot.py
```
For 24/7, run it on any small VPS or a free tier host.

## What changes inside Telegram
- Top site nav and sticky CTA are hidden; bottom tabs are always on.
- Telegram's **Main Button** shows "Join the free channel" on Home and "Get Pro" on Pro.
- Telegram's **Back Button** returns to Home from any tab.
- Links open with Telegram's own link handler; the channel opens natively.
- Haptic feedback on tabs, flaps and game over.
- Owl Run best score is saved in Telegram **CloudStorage**, so it follows the user across devices.
- "Share your score" opens Telegram's share sheet with a link to the Mini App.
- Vertical swipe-to-close is disabled so the game doesn't close the app.

## Before launch
- Replace sample data (call record, Pro price, emote progress, ticker) with real data or keep the "sample" labels.
- Keep the disclaimer in the footer and in the bot's `/start` text.
- Revoke any bot token that was ever sent in a chat or archive.
