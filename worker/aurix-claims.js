/**
 * Aurix VIP — claim notifier (Cloudflare Worker)
 * POST JSON from https://bg1.site → validates → saves a backup copy to KV (binding CLAIMS, optional)
 * → sends a Telegram message to the admin (secrets TG_BOT_TOKEN + variable TG_ADMIN_CHAT_ID, optional).
 * The primary copy is still stored by submit_claim.php on the hosting.
 */
const ALLOWED = ["https://bg1.site", "https://www.bg1.site"];
const TIERS = { Starter: 120, Pro: 250, Elite: 500 };
const SRC_KEYS = ["sub_id", "sub_id1", "sub_id2", "sub_id3", "sub_id4", "sub_id5", "click_id", "site_id", "utm_source", "utm_campaign", "v"];

const cors = (origin) => ({
  "Access-Control-Allow-Origin": ALLOWED.includes(origin) ? origin : ALLOWED[0],
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
});
const json = (body, status, origin) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...cors(origin) } });
const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, max);

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== "POST") return json({ ok: false, error: "method" }, 405, origin);
    if (!ALLOWED.includes(origin)) return json({ ok: false, error: "origin" }, 403, origin);

    let input;
    try { input = await request.json(); } catch { return json({ ok: false, error: "json" }, 400, origin); }
    if (input.website) return json({ ok: true }, 200, origin); // honeypot

    const traderId = String(input.trader_id ?? "").replace(/\D/g, "");
    if (!/^\d{6,12}$/.test(traderId)) return json({ ok: false, error: "trader_id" }, 422, origin);
    const tg = clean(input.telegram_username, 64).replace(/^(https?:\/\/)?(t\.me|telegram\.me)\//i, "").replace(/^@/, "");
    if (!/^[A-Za-z0-9_]{5,32}$/.test(tg)) return json({ ok: false, error: "telegram" }, 422, origin);
    const tier = clean(input.tier, 16);
    if (!TIERS[tier]) return json({ ok: false, error: "tier" }, 422, origin);
    const deposit = Math.max(0, Math.min(1e6, Math.round(Number(input.deposit_amount) || 0)));
    const source = {};
    for (const k of SRC_KEYS) { const v = clean(input.source?.[k], 120); if (v) source[k] = v; }

    const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
    const ipHash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("aurix|" + ip)))]
      .slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");

    // Rate limit + backup copy (only when the KV binding CLAIMS exists)
    if (env.CLAIMS) {
      const rlKey = "rl:" + ipHash;
      const n = Number(await env.CLAIMS.get(rlKey)) || 0;
      if (n >= 3) return json({ ok: false, error: "rate" }, 429, origin);
      await env.CLAIMS.put(rlKey, String(n + 1), { expirationTtl: 600 });
    }
    const claim = {
      id: crypto.randomUUID().slice(0, 12), created: new Date().toISOString(), tier, tier_min: TIERS[tier],
      deposit_amount: deposit, trader_id: traderId, telegram: "@" + tg, source, ip_hash: ipHash,
      country: request.cf?.country || "", status: "new",
    };
    if (env.CLAIMS) await env.CLAIMS.put("claim:" + claim.created + ":" + claim.id, JSON.stringify(claim));

    let notified = false;
    if (env.TG_BOT_TOKEN && env.TG_ADMIN_CHAT_ID) {
      const src = Object.keys(source).length ? Object.entries(source).map(([k, v]) => `${k}=${v}`).join(", ") : "direct";
      const text = `🔔 New Aurix VIP request!\nLevel: ${tier} ($${TIERS[tier]}+)\nTrader ID: ${traderId}\nTelegram: @${tg}\nDeposit (calculator): $${deposit}\nSource: ${src}\nCountry: ${claim.country || "?"}`;
      const r = await fetch(`https://api.telegram.org/bot${env.TG_BOT_TOKEN}/sendMessage`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: env.TG_ADMIN_CHAT_ID, text, disable_web_page_preview: true }),
      }).catch(() => null);
      notified = !!(r && r.ok);
    }
    return json({ ok: true, claim_id: claim.id, notified }, 200, origin);
  },
};
