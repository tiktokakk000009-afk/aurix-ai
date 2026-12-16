/* Aurix terminal — DEMO market feed (simulated prices).
 * One spot price per pair drives every timeframe, so the chart, the analyzer and the
 * demo account always see the same price. Replace this module with a real data adapter
 * later: the rest of the app only uses Aurix.feed.get(), .spot, .clock and .tick().
 */
window.Aurix = window.Aurix || {};
(function (A) {
  const PAIRS = {
    "EUR/USD": { base: 1.0733, pip: 1e-4, dp: 5, vol: 0.0011, spread: 0.8, seed: 11, name: "Euro / US dollar" },
    "GBP/USD": { base: 1.2826, pip: 1e-4, dp: 5, vol: 0.0014, spread: 1.2, seed: 23, name: "Pound / US dollar" },
    "USD/JPY": { base: 162.04, pip: 0.01, dp: 3, vol: 0.17, spread: 1.0, seed: 37, name: "US dollar / Yen" }
  };
  const TFS = { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "4h": 14400, "1D": 86400 };
  const N = 320;

  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function gauss(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  const F = { pairs: PAIRS, tfs: TFS, clock: Math.floor(Date.now() / 1000), speed: 1, spot: {}, series: {}, live: rng(Date.now() % 1e9) };
  Object.entries(PAIRS).forEach(([p, P]) => { F.spot[p] = P.base * (1 + (rng(P.seed)() - 0.5) * 0.004); });

  function generate(pair, tf) {
    const P = PAIRS[pair], sec = TFS[tf], r = rng(P.seed * 131 + sec), sig = P.vol * Math.sqrt(sec / 3600);
    const end = Math.floor(F.clock / sec) * sec; let price = P.base, drift = 0; const bars = [];
    for (let i = N - 1; i >= 0; i--) {
      if (i % 37 === 0 || r() < 0.02) drift = (r() - 0.5) * 0.55 * sig;
      const o = price, c = o + gauss(r) * sig + drift + (P.base - o) * 0.012;
      bars.push({ time: end - i * sec, open: o, high: Math.max(o, c) + Math.abs(gauss(r)) * sig * 0.45, low: Math.min(o, c) - Math.abs(gauss(r)) * sig * 0.45, close: c });
      price = c;
    }
    const shift = F.spot[pair] - bars[bars.length - 1].close;           // anchor history to the common spot price
    bars.forEach(b => { b.open += shift; b.high += shift; b.low += shift; b.close += shift; });
    return { bars, sec };
  }
  F.get = function (pair, tf) { const k = pair + "|" + tf; if (!F.series[k]) F.series[k] = generate(pair, tf); return F.series[k]; };
  F.price = pair => F.spot[pair];

  /* One tick = one real second = `speed` simulated seconds. Returns keys of series that opened a new candle. */
  F.tick = function () {
    F.clock += F.speed; const rolled = [];
    Object.entries(PAIRS).forEach(([p, P]) => {
      const s1 = P.vol / 60;                                             // hourly vol scaled to one second
      F.spot[p] += gauss(F.live) * s1 * Math.sqrt(F.speed) + (P.base - F.spot[p]) * 0.0002 * F.speed;
      Object.keys(TFS).forEach(tf => {
        const d = F.series[p + "|" + tf]; if (!d) return; const b = d.bars;
        while (F.clock >= b[b.length - 1].time + d.sec) { const o = b[b.length - 1].close; b.push({ time: b[b.length - 1].time + d.sec, open: o, high: o, low: o, close: o }); b.shift(); rolled.push(p + "|" + tf); }
        const L = b[b.length - 1]; L.close = F.spot[p]; L.high = Math.max(L.high, L.close); L.low = Math.min(L.low, L.close);
      });
    });
    return rolled;
  };
  F.change24h = function (pair) { const b = F.get(pair, "1h").bars, n = b.length; return (b[n - 1].close / b[n - 25].close - 1) * 100; };
  A.feed = F;
})(window.Aurix);
