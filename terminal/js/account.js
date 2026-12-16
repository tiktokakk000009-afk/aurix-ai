/* Aurix terminal — Demo account (virtual money, stored only in this browser).
 * Trades fill at the demo mid price ± half the demo spread, close automatically at SL or TP,
 * or manually at market. No server, no real money.
 */
window.Aurix = window.Aurix || {};
(function (A) {
  const F = A.feed, E = A.engine, KEY = "aurixDemo.v1", START = 10000, MAX_OPEN = 3;
  const fresh = () => ({ start: START, balance: START, riskPct: 1, open: [], history: [], nextId: 1, created: Date.now() });
  let st;
  try { st = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch (e) { st = fresh(); }
  if (!Array.isArray(st.open) || !Array.isArray(st.history) || !isFinite(st.balance)) st = fresh();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } };
  const half = p => F.pairs[p].spread * F.pairs[p].pip / 2;
  const listeners = [];

  function plOf(t, mid) {
    const exitPx = mid - t.dir * half(t.pair);                       // a long closes on the bid, a short on the ask
    return t.dir * (exitPx - t.entry) * t.units * E.quoteToUSD(t.pair, mid);
  }
  function open(setup, units) {
    if (st.open.length >= MAX_OPEN) return { error: `Up to ${MAX_OPEN} open demo trades at a time.` };
    if (st.open.some(t => t.pair === setup.pair)) return { error: `You already have an open ${setup.pair} demo trade.` };
    const mid = F.spot[setup.pair], entry = mid + setup.dir * half(setup.pair);
    const t = { id: st.nextId++, pair: setup.pair, tf: setup.tf, dir: setup.dir, entry, stop: setup.stop, target: setup.target, units, riskUSD: E.sizeFromUnits(setup.pair, entry, setup.stop, setup.target, units, st.balance).lossUSD, openedAt: F.clock, openedReal: Date.now() };
    st.open.push(t); save(); emit("open", t); return { trade: t };
  }
  function close(id, reason, levelPx) {
    const i = st.open.findIndex(t => t.id === id); if (i < 0) return;
    const t = st.open[i], mid = levelPx != null ? levelPx : F.spot[t.pair], pl = plOf(t, mid);
    st.open.splice(i, 1); st.balance += pl;
    const h = { ...t, closedAt: F.clock, closedReal: Date.now(), exit: mid - t.dir * half(t.pair), pl, R: t.riskUSD ? pl / t.riskUSD : 0, reason };
    st.history.unshift(h); st.history = st.history.slice(0, 200); save(); emit("close", h); return h;
  }
  /* Called every tick: closes trades whose SL or TP was touched by the mid price. */
  function update() {
    [...st.open].forEach(t => { const mid = F.spot[t.pair];
      if (t.dir * (mid - t.stop) <= 0) close(t.id, "Stop loss", t.stop);
      else if (t.dir * (mid - t.target) >= 0) close(t.id, "Take profit", t.target); });
  }
  function stats() {
    const openPL = st.open.reduce((s, t) => s + plOf(t, F.spot[t.pair]), 0);
    const wins = st.history.filter(h => h.pl > 0).length, losses = st.history.filter(h => h.pl <= 0).length;
    return { balance: st.balance, equity: st.balance + openPL, openPL, realized: st.balance - st.start, start: st.start, wins, losses, trades: st.history.length };
  }
  function reset() { st = fresh(); save(); emit("reset"); }
  function setRisk(p) { st.riskPct = p; save(); }
  function emit(type, x) { listeners.forEach(f => f(type, x)); }

  A.account = { get state() { return st; }, open, close, update, stats, reset, setRisk, plOf, on: f => listeners.push(f), MAX_OPEN };
})(window.Aurix);
