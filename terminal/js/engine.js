/* Aurix terminal — analysis engine (deterministic, no AI).
 * 1. Indicators: EMA, RSI (Wilder), ATR, average close-to-close move.
 * 2. Strategy v0.1 (same rule as the live site replay): EMA10/30 cross + RSI band, stop 1.5× avg move, target 2R.
 * 3. Entry analyzer: scans pairs × timeframes, runs explicit checks, returns the best setup or null with reasons.
 * 4. Position sizing: instrument-aware money maths for the demo account.
 */
window.Aurix = window.Aurix || {};
(function (A) {
  const F = A.feed, PAIRS = F.pairs;
  const ema = (a, n) => { const k = 2 / (n + 1), o = [a[0]]; for (let i = 1; i < a.length; i++) o.push(a[i] * k + o[i - 1] * (1 - k)); return o; };
  function rsi(a, n = 14) { const o = Array(a.length).fill(null); let g = 0, l = 0; for (let i = 1; i < a.length; i++) { const ch = a[i] - a[i - 1], u = Math.max(ch, 0), d = Math.max(-ch, 0); if (i <= n) { g += u; l += d; if (i === n) { g /= n; l /= n; o[i] = l ? 100 - 100 / (1 + g / l) : 100; } } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + d) / n; o[i] = l ? 100 - 100 / (1 + g / l) : 100; } } return o; }
  function volp(a, n = 14) { const o = Array(a.length).fill(null); for (let i = n; i < a.length; i++) { let s = 0; for (let j = i - n + 1; j <= i; j++) s += Math.abs(a[j] - a[j - 1]); o[i] = s / n; } return o; }
  function atr(b, n = 14) { const o = Array(b.length).fill(null); let s = 0; for (let i = 1; i < b.length; i++) { const tr = Math.max(b[i].high - b[i].low, Math.abs(b[i].high - b[i - 1].close), Math.abs(b[i].low - b[i - 1].close)); if (i <= n) { s += tr; if (i === n) o[i] = s / n; } else o[i] = (o[i - 1] * (n - 1) + tr) / n; } return o; }

  function zones(b, at) {
    const piv = [], k = 3, from = Math.max(k, b.length - 170);
    for (let i = from; i < b.length - k; i++) { let hi = true, lo = true; for (let j = 1; j <= k; j++) { if (b[i].high <= b[i - j].high || b[i].high <= b[i + j].high) hi = false; if (b[i].low >= b[i - j].low || b[i].low >= b[i + j].low) lo = false; } if (hi) piv.push(b[i].high); if (lo) piv.push(b[i].low); }
    const cl = []; piv.forEach(p => { const z = cl.find(z => Math.abs(z.p - p) < at * 0.7); if (z) { z.p = (z.p * z.n + p) / (z.n + 1); z.n++; } else cl.push({ p, n: 1 }); });
    const last = b[b.length - 1].close;
    const res = cl.filter(z => z.p > last).sort((x, y) => x.p - y.p).slice(0, 2), sup = cl.filter(z => z.p < last).sort((x, y) => y.p - x.p).slice(0, 2);
    const w = at * 0.22;
    return [...res.map(z => ({ type: "R", lo: z.p - w, hi: z.p + w, p: z.p, n: z.n })), ...sup.map(z => ({ type: "S", lo: z.p - w, hi: z.p + w, p: z.p, n: z.n }))];
  }

  function analyze(pair, tf) {
    const { bars } = F.get(pair, tf), c = bars.map(b => b.close), e10 = ema(c, 10), e30 = ema(c, 30), r = rsi(c), v = volp(c), a = atr(bars), sigs = []; let busy = -1;
    for (let i = 31; i < c.length; i++) {
      const up = e10[i - 1] <= e30[i - 1] && e10[i] > e30[i], dn = e10[i - 1] >= e30[i - 1] && e10[i] < e30[i]; if (!up && !dn) continue;
      const dir = up ? 1 : -1; if (!(dir > 0 ? r[i] > 50 && r[i] < 70 : r[i] < 50 && r[i] > 30) || i <= busy) continue;
      const entry = c[i], sd = 1.5 * v[i], s = { pair, tf, i, time: bars[i].time, dir, entry, stop: entry - dir * sd, target: entry + dir * 2 * sd, sd, rsi: r[i], status: "active" };
      for (let j = i + 1; j < c.length && j <= i + 20; j++) { if (dir * (c[j] - s.stop) <= 0) { s.status = "loss"; s.x = j; break; } if (dir * (c[j] - s.target) >= 0) { s.status = "win"; s.x = j; break; } }
      if (s.x == null && i + 20 < c.length) { s.status = "time"; s.x = i + 20; }
      if (s.x != null) { s.exit = c[s.x]; s.R = dir * (s.exit - entry) / sd; busy = s.x; } else busy = c.length;
      s.rr = 2; sigs.push(s);
    }
    return { pair, tf, bars, c, e10, e30, r, v, a, sigs, zones: zones(bars, a[a.length - 1]), last: c[c.length - 1] };
  }

  /* ---------- Entry analyzer ---------- */
  const SCAN_TFS = ["15m", "1h", "4h"];
  function evaluate(pair, tf) {
    const a = analyze(pair, tf), i = a.c.length - 1, P = PAIRS[pair], at = a.a[i], price = F.spot[pair];
    const dir = a.e10[i] > a.e30[i] ? 1 : -1, slope = a.e30[i] - a.e30[i - 5], rv = a.r[i];
    const atrs = a.a.slice(-100).filter(x => x != null).sort((x, y) => x - y), med = atrs[atrs.length >> 1];
    const stopDist = 1.5 * a.v[i], entry = price, stop = entry - dir * stopDist;
    let target = entry + dir * 2 * stopDist, capped = null;
    const block = a.zones.filter(z => z.type === (dir > 0 ? "R" : "S") && z.n >= 2).find(z => dir > 0 ? z.lo > entry && z.lo < target : z.hi < entry && z.hi > target);
    if (block) { capped = block; target = dir > 0 ? block.lo - 0.1 * at : block.hi + 0.1 * at; }
    const rr = Math.abs(target - entry) / stopDist;
    const pip = v => Math.round(Math.abs(v) / P.pip);
    const checks = [
      { key: "trend", name: "Trend aligned", ok: Math.sign(slope) === dir && Math.abs(a.e10[i] - a.e30[i]) > 0.15 * at, detail: `EMA 10 ${dir > 0 ? "above" : "below"} EMA 30, EMA 30 sloping ${slope > 0 ? "up" : "down"}`, need: true },
      { key: "mom", name: "Momentum confirmed", ok: dir > 0 ? rv > 50 && rv < 70 : rv > 30 && rv < 50, detail: `RSI ${rv.toFixed(0)} (${dir > 0 ? "50–70" : "30–50"} wanted)`, need: true },
      { key: "value", name: "Not chasing the move", ok: Math.abs(price - a.e10[i]) <= 0.8 * at, detail: `price ${pip(price - a.e10[i])} pips from EMA 10`, need: true },
      { key: "room", name: "Room to target", ok: rr >= 1.5, detail: capped ? `${capped.type === "R" ? "resistance" : "support"} at ${capped.p.toFixed(P.dp)} limits target, R:R 1:${rr.toFixed(1)}` : `no strong level (2+ touches) before the 2R target`, need: true },
      { key: "vol", name: "Volatility normal", ok: at >= 0.6 * med && at <= 1.8 * med, detail: `ATR ${pip(at)} pips vs usual ${pip(med)}`, need: false }
    ];
    const recent = [...a.sigs].reverse().find(s => s.i >= i - 12 && s.dir === dir && s.status === "active");
    if (recent) checks.push({ key: "sig", name: "Strategy v0.1 signal", ok: true, detail: `${dir > 0 ? "BUY" : "SELL"} signal ${i - recent.i} bars ago still active`, need: false });
    const failed = checks.filter(c => c.need && !c.ok);
    const score = checks.filter(c => c.ok).length + Math.min(rr, 3) * 0.3;
    return { pair, tf, dir, entry, stop, target, stopDist, rr, at, rsi: rv, checks, ok: !failed.length, failed, score, capped, zones: a.zones, time: a.bars[i].time };
  }
  function findBestEntry() {
    const scanned = [];
    Object.keys(PAIRS).forEach(p => SCAN_TFS.forEach(tf => scanned.push(evaluate(p, tf))));
    const valid = scanned.filter(s => s.ok).sort((x, y) => y.score - x.score);
    return { best: valid[0] || null, scanned, at: F.clock };
  }

  /* ---------- Position sizing (instrument-aware) ---------- */
  const quoteToUSD = (pair, px) => pair.endsWith("/USD") ? 1 : 1 / px;   // USD value of 1 unit of the quote currency
  const baseToUSD = (pair, px) => pair.startsWith("USD/") ? 1 : px;        // USD value of 1 unit of the base currency
  function size(pair, entry, stop, target, balance, riskPct) {
    const P = PAIRS[pair], q = quoteToUSD(pair, entry), spread = P.spread * P.pip;
    const riskUSD = balance * riskPct / 100, slDist = Math.abs(entry - stop), tpDist = Math.abs(target - entry);
    const units = riskUSD / ((slDist + spread) * q);                          // the spread is part of the money at risk
    return sizeFromUnits(pair, entry, stop, target, units, balance);
  }
  function sizeFromUnits(pair, entry, stop, target, units, balance) {
    const P = PAIRS[pair], q = quoteToUSD(pair, entry), spread = P.spread * P.pip;
    const slDist = Math.abs(entry - stop), tpDist = Math.abs(target - entry);
    const loss = units * (slDist + spread) * q, profit = units * (tpDist - spread) * q, notional = units * baseToUSD(pair, entry);
    return { units, lots: units / 1e5, notional, lossUSD: loss, profitUSD: profit, riskPct: loss / balance * 100, rr: profit / loss, stopPips: slDist / P.pip, tpPips: tpDist / P.pip, spreadPips: P.spread, margin30: notional / 30, pipValue: units * P.pip * q };
  }


  /* ---------- Strategy agents: rule variants backtested on the current (demo) history ---------- */
  const cross = (f, s, i) => f[i - 1] <= s[i - 1] && f[i] > s[i] ? 1 : f[i - 1] >= s[i - 1] && f[i] < s[i] ? -1 : 0;
  const band = (d, r) => d > 0 ? r > 50 && r < 70 : r < 50 && r > 30;
  const AGENTS = [
    { id: "trend", name: "Trend Rider", tf: "1h", desc: "EMA 10/30 cross + RSI band (strategy v0.1)", rule: (k, i) => { const d = cross(k.e10, k.e30, i); return d && band(d, k.r[i]) ? d : 0; } },
    { id: "swift", name: "Swift Scalper", tf: "15m", desc: "EMA 5/20 cross + RSI band", rule: (k, i) => { const d = cross(k.e5, k.e20, i); return d && band(d, k.r[i]) ? d : 0; } },
    { id: "swing", name: "Swing Pilot", tf: "4h", desc: "EMA 20/50 cross + RSI band", rule: (k, i) => { const d = cross(k.e20, k.e50, i); return d && band(d, k.r[i]) ? d : 0; } },
    { id: "range", name: "Range Hunter", tf: "1h", desc: "RSI leaves 30/70 zone (mean reversion)", rule: (k, i) => k.r[i - 1] < 30 && k.r[i] >= 30 ? 1 : k.r[i - 1] > 70 && k.r[i] <= 70 ? -1 : 0 },
    { id: "break", name: "Breakout Scout", tf: "1h", desc: "Close beyond the 20-candle high/low", rule: (k, i) => { let h = -Infinity, l = Infinity; for (let j = i - 20; j < i; j++) { h = Math.max(h, k.b[j].high); l = Math.min(l, k.b[j].low); } return k.c[i] > h ? 1 : k.c[i] < l ? -1 : 0; } }
  ];
  function backtest(pair, ag) {
    const b = F.get(pair, ag.tf).bars, c = b.map(x => x.close), k = { b, c, e5: ema(c, 5), e10: ema(c, 10), e20: ema(c, 20), e30: ema(c, 30), e50: ema(c, 50), r: rsi(c), v: volp(c) }, out = []; let busy = -1;
    for (let i = 51; i < c.length - 1; i++) {
      if (i <= busy) continue; const d = ag.rule(k, i); if (!d) continue;
      const e = c[i], sd = 1.5 * k.v[i], st = e - d * sd, tg = e + d * 2 * sd; let x = null;
      for (let j = i + 1; j < c.length && j <= i + 20; j++) { if (d * (c[j] - st) <= 0 || d * (c[j] - tg) >= 0) { x = j; break; } }
      if (x == null) { if (i + 20 < c.length) x = i + 20; else break; }
      out.push(d * (c[x] - e) / sd); busy = x;
    }
    return out;
  }
  function agents() {
    return AGENTS.map(ag => { const rs = Object.keys(PAIRS).flatMap(p => backtest(p, ag)); const w = rs.filter(r => r > 0).length, net = rs.reduce((a, r) => a + r, 0);
      return { ...ag, trades: rs.length, wins: w, winPct: rs.length ? w / rs.length * 100 : null, netR: net, avgR: rs.length ? net / rs.length : 0 }; })
      .sort((a, b) => b.netR - a.netR);
  }

  A.engine = { ema, rsi, volp, atr, analyze, evaluate, findBestEntry, size, sizeFromUnits, quoteToUSD, baseToUSD, SCAN_TFS, agents };
})(window.Aurix);
