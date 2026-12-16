/* Aurix terminal — explanation layer.
 * Turns structured engine output into text. Today: fixed templates (labelled "template", not AI).
 * Tomorrow: set Aurix.CFG.ai.endpoint to a server route that receives {question, context} and
 * returns {answer}; the UI does not change. The model only ever gets numbers from the engine.
 */
window.Aurix = window.Aurix || {};
(function (A) {
  const F = A.feed, E = A.engine, PAIRS = F.pairs;
  A.CFG = A.CFG || { ai: { endpoint: "" } };
  const fmt = (v, p) => v == null || !isFinite(v) ? "—" : (+v).toFixed(PAIRS[p].dp);
  const pips = (d, p) => Math.round(Math.abs(d) / PAIRS[p].pip);
  const side = d => d > 0 ? "BUY" : "SELL";

  /* Setup explanation in plain language (for people new to trading). */
  function setupText(s) {
    const up = s.dir > 0, P = s.pair;
    return {
      why: `${P} on the ${s.tf} chart is in ${up ? "an uptrend" : "a downtrend"}: the fast average (EMA 10) is ${up ? "above" : "below"} the slow one (EMA 30) and the slow one is ${up ? "rising" : "falling"}. Momentum agrees (RSI ${s.rsi.toFixed(0)}) without being overstretched, and price is close to its short-term average, so the entry is not chasing a move that already happened.`,
      plan: `Entry ${fmt(s.entry, P)}. Stop loss ${fmt(s.stop, P)} (${pips(s.stopDist, P)} pips away, 1.5× the usual move). Take profit ${fmt(s.target, P)} (${pips(s.target - s.entry, P)} pips)${s.capped ? `, placed before the ${s.capped.type === "R" ? "resistance" : "support"} zone` : ""}.`,
      invalid: `The idea is no longer valid if price closes ${up ? "below" : "above"} ${fmt(s.stop, P)}, or if EMA 10 crosses back ${up ? "below" : "above"} EMA 30 before entry.`
    };
  }
  function noSetupText(r) {
    const reasons = {}; r.scanned.forEach(s => s.failed.forEach(f => { reasons[f.name] = (reasons[f.name] || 0) + 1; }));
    const top = Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, k]) => `${n} failed on ${k} of ${r.scanned.length} charts`);
    return { head: "No chart passed every check right now.", list: top, tip: "Waiting is a position too. Conditions change with each new candle; run the analyzer again later." };
  }

  /* Chat answers (rule-based demo). */
  function pickPair(q, cur) { const t = q.toLowerCase(); if (/eur/.test(t)) return "EUR/USD"; if (/gbp|pound|cable|фунт/.test(t)) return "GBP/USD"; if (/jpy|yen|єн/.test(t)) return "USD/JPY"; return cur; }
  function intent(q) { const t = q.toLowerCase(); if (/best|entry|find|вхід|знайд/.test(t)) return "entry"; if (/risk|ризик|stop|size|розмір|lot/.test(t)) return "risk"; if (/signal|сигнал|why|чому|explain|поясн/.test(t)) return "signal"; if (/buy|sell|scenario|сценар|купи|прода/.test(t)) return "scenario"; if (/market|ринок|happen|відбув|overview|огляд/.test(t) && !/eur|gbp|jpy/.test(t)) return "overview"; return "analyze"; }
  function chat(q, ctx) {
    const pair = pickPair(q, ctx.pair), tf = ctx.tf, a = E.analyze(pair, tf), i = a.c.length - 1, it = intent(q);
    const trend = a.e10[i] > a.e30[i] ? "up" : "down", r = a.r[i], at = a.a[i], s = a.sigs[a.sigs.length - 1];
    const res = a.zones.find(z => z.type === "R"), sup = a.zones.find(z => z.type === "S");
    const o = { pair, tf, title: "", chips: [["Price", fmt(F.spot[pair], pair)], ["Trend", trend === "up" ? "Up" : "Down"], ["RSI 14", r.toFixed(0)], ["ATR", pips(at, pair) + " pips"]], bul: [], sc: null, action: null };
    if (it === "overview") {
      o.title = "Market overview"; o.chips = [];
      o.bul = Object.keys(PAIRS).map(p => { const b = E.analyze(p, tf), j = b.c.length - 1, ch = F.change24h(p); return `<b>${p}</b> ${fmt(F.spot[p], p)} · ${(ch >= 0 ? "+" : "") + ch.toFixed(2)}% 24h · trend ${b.e10[j] > b.e30[j] ? "up" : "down"} · RSI ${b.r[j].toFixed(0)}`; });
      o.action = "entry";
    } else if (it === "entry") {
      o.title = "Finding the best entry"; o.chips = [];
      o.bul = ["The analyzer checks 9 charts (3 pairs × 15m, 1h, 4h) against 4 required rules: trend, momentum, not chasing, room to target.", "If none passes, it says so instead of forcing a trade."]; o.action = "entry";
    } else if (it === "risk") {
      o.title = `Risk on ${pair} ${tf}`;
      const stopP = pips(1.5 * a.v[i], pair), riskUSD = 100, z = E.sizeFromUnits(pair, F.spot[pair], F.spot[pair] - 1.5 * a.v[i], F.spot[pair] + 3 * a.v[i], 1, 1e4), units = riskUSD / z.lossUSD;
      o.bul = [`A typical ${tf} candle moves ${pips(at, pair)} pips (ATR). Stops tighter than that tend to be hit by noise.`, `Example: $10,000 demo balance, 1% risk = $100. With a ${stopP}-pip stop that is about <b>${(units / 1e5).toFixed(2)} lots</b> (${Math.round(units).toLocaleString("en-US")} units).`, "Losing streaks of 5–8 trades happen even with a working method. Keep the risk per trade small and the same every time.", res && sup ? `Nearest resistance ${fmt(res.p, pair)}, support ${fmt(sup.p, pair)}.` : "Few clear levels in the visible history."];
    } else if (it === "signal") {
      o.title = `Last strategy signal on ${pair} ${tf}`;
      o.bul = s ? [`${side(s.dir)} at ${fmt(s.entry, pair)}: EMA 10 crossed ${s.dir > 0 ? "above" : "below"} EMA 30 with RSI ${s.rsi.toFixed(0)}.`, `Stop ${fmt(s.stop, pair)}, target ${fmt(s.target, pair)} (2R).`, `Status: ${{ active: "active", win: "target reached", loss: "stopped out", time: "closed after 20 candles" }[s.status]}.`] : ["No strategy signal in the visible history."];
    } else {
      o.title = it === "scenario" ? `${pair} ${tf}: BUY or SELL?` : `${pair} ${tf} analysis`;
      o.bul = [`Trend is <b>${trend}</b>: EMA 10 ${fmt(a.e10[i], pair)} vs EMA 30 ${fmt(a.e30[i], pair)}.`, `RSI ${r.toFixed(0)}: ${r > 70 ? "overbought, momentum stretched" : r < 30 ? "oversold, momentum stretched" : r > 55 ? "buyers in control" : r < 45 ? "sellers in control" : "no clear momentum"}.`, res ? `Resistance near <b>${fmt(res.p, pair)}</b>.` : "No resistance zone nearby.", sup ? `Support near <b>${fmt(sup.p, pair)}</b>.` : "No support zone nearby."];
      const ev = E.evaluate(pair, tf);
      o.sc = ev.ok ? { h: `${side(ev.dir)} setup passes all checks`, t: `Entry ${fmt(ev.entry, pair)}, SL ${fmt(ev.stop, pair)}, TP ${fmt(ev.target, pair)}, R:R 1:${ev.rr.toFixed(1)}.` } : { h: "No valid trading setup at the moment", t: "Failed: " + ev.failed.map(f => `${f.name.toLowerCase()} (${f.detail})`).join("; ") + "." };
      o.action = "entry";
    }
    return o;
  }
  function context(pair, tf) {
    const a = E.analyze(pair, tf), i = a.c.length - 1;
    return { instrument: pair, timeframe: tf, data: { source: "demo-simulated", simulated: true, clock: F.clock, price: F.spot[pair] }, indicators: { ema10: a.e10[i], ema30: a.e30[i], rsi14: a.r[i], atr14: a.a[i] }, levels: a.zones.map(z => ({ type: z.type === "R" ? "resistance" : "support", price: z.p })), analyzer: E.evaluate(pair, tf) };
  }
  async function remote(question, ctx) {
    const url = A.CFG.ai.endpoint; if (!url) return null;
    try { const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, context: context(ctx.pair, ctx.tf) }) }); const j = await r.json(); return j && j.answer ? String(j.answer) : null; } catch (e) { return null; }
  }
  A.explain = { setupText, noSetupText, chat, context, remote, fmt, pips, side };
})(window.Aurix);
