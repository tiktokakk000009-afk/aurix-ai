/* Aurix terminal v3 — UI layer. Data: Aurix.feed · calculation: .engine · text: .explain · virtual money: .account */
{
const AX = window.Aurix, F = AX.feed, E = AX.engine, ACC = AX.account, X = AX.explain, PAIRS = F.pairs, TFS = F.tfs;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = X.fmt, side = X.side;
const money = (v, sign) => { const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return (sign ? (v >= 0 ? "+" : "−") : (v < 0 ? "−" : "")) + "$" + s; };
const pct = (v, sign = true) => (sign && v >= 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2) + "%";
const simTime = t => new Date(t * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const S = { pair: "EUR/USD", tf: "15m", setup: null, last: null, busy: false, plan: "guest", filter: "all", dock: null, amount: null, paused: false,
  m: { analyses: 0, found: 0, opened: 0, start: Date.now() }, eq: [] };
function toast(t) { const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 3200); }
const FLAG = {
  "EUR/USD": `<svg class="flag" viewBox="0 0 20 20"><rect width="20" height="20" fill="#1e40af"/>${Array.from({ length: 12 }, (_, k) => { const a = k / 12 * Math.PI * 2; return `<circle cx="${(10 + 5.6 * Math.cos(a)).toFixed(2)}" cy="${(10 + 5.6 * Math.sin(a)).toFixed(2)}" r=".9" fill="#facc15"/>`; }).join("")}</svg>`,
  "GBP/USD": `<svg class="flag" viewBox="0 0 20 20"><rect width="20" height="20" fill="#1e3a8a"/><path d="M0 0 20 20M20 0 0 20" stroke="#fff" stroke-width="4"/><path d="M0 0 20 20M20 0 0 20" stroke="#dc2626" stroke-width="1.6"/><path d="M10 0V20M0 10H20" stroke="#fff" stroke-width="6"/><path d="M10 0V20M0 10H20" stroke="#dc2626" stroke-width="3.2"/></svg>`,
  "USD/JPY": `<svg class="flag" viewBox="0 0 20 20"><rect width="20" height="20" fill="#f8fafc"/><circle cx="10" cy="10" r="5" fill="#dc2626"/></svg>`
};
const GR = ["linear-gradient(135deg,#6366f1,#22d3ee)", "linear-gradient(135deg,#8b5cf6,#ec4899)", "linear-gradient(135deg,#3b82f6,#14b8a6)", "linear-gradient(135deg,#f59e0b,#ef4444)", "linear-gradient(135deg,#22c55e,#3b82f6)", "linear-gradient(135deg,#a855f7,#6366f1)"];
const ini = n => n.split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
const avatar = (n, k, cls = "") => `<span class="av ${cls}" style="background:${GR[k % GR.length]}">${esc(ini(n))}</span>`;

/* ================= CHART ================= */
const LC = window.LightweightCharts; let chart, cs, s10, s30, srs, mk, plines = [], AN = null;
function initChart() {
  if (!LC) { $("ch-ch").textContent = "chart library failed to load (check the internet connection)"; return; }
  chart = LC.createChart($("chart"), { autoSize: true,
    layout: { background: { type: "solid", color: "#080b22" }, textColor: "#8e97c9", fontFamily: "Inter, system-ui, sans-serif", fontSize: 12, panes: { separatorColor: "rgba(99,102,241,.25)", separatorHoverColor: "rgba(99,102,241,.4)" } },
    grid: { vertLines: { color: "rgba(99,102,241,.07)" }, horzLines: { color: "rgba(99,102,241,.07)" } },
    rightPriceScale: { borderColor: "rgba(99,102,241,.22)", scaleMargins: { top: .14, bottom: .08 } },
    timeScale: { borderColor: "rgba(99,102,241,.22)", timeVisible: true, secondsVisible: false, rightOffset: 22 },
    crosshair: { mode: 0, vertLine: { color: "rgba(147,197,253,.4)", labelBackgroundColor: "#3730a3" }, horzLine: { color: "rgba(147,197,253,.4)", labelBackgroundColor: "#3730a3" } } });
  cs = chart.addSeries(LC.CandlestickSeries, { upColor: "#22c55e", downColor: "#ef4444", borderVisible: false, wickUpColor: "#22c55e", wickDownColor: "#ef4444" });
  s10 = chart.addSeries(LC.LineSeries, { color: "#3b82f6", lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  s30 = chart.addSeries(LC.LineSeries, { color: "#a855f7", lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  srs = chart.addSeries(LC.LineSeries, { color: "#a78bfa", lineWidth: 1.5, priceLineVisible: false, priceFormat: { type: "price", precision: 1, minMove: .1 } }, 1);
  [70, 30].forEach(v => srs.createPriceLine({ price: v, color: "rgba(165,180,252,.35)", lineWidth: 1, lineStyle: 2, axisLabelVisible: true }));
  try { chart.panes()[1].setHeight(80); } catch (e) { }
  mk = LC.createSeriesMarkers(cs, []);
  chart.timeScale().subscribeVisibleLogicalRangeChange(drawPos);
  new ResizeObserver(drawPos).observe($("chartw"));
}
function render(fit) {
  AN = E.analyze(S.pair, S.tf); if (!chart) return; const P = PAIRS[S.pair];
  cs.applyOptions({ priceFormat: { type: "price", precision: P.dp, minMove: P.pip / 10 } });
  cs.setData(AN.bars.map(b => ({ ...b })));
  const ln = a => AN.bars.map((b, i) => ({ time: b.time, value: a[i] }));
  const showE = $("o-ema").checked; s10.setData(showE ? ln(AN.e10).slice(10) : []); s30.setData(showE ? ln(AN.e30).slice(30) : []);
  srs.setData($("o-rsi").checked ? AN.bars.map((b, i) => AN.r[i] == null ? null : { time: b.time, value: AN.r[i] }).filter(Boolean) : []);
  try { chart.panes()[1].setHeight($("o-rsi").checked ? 80 : 1); } catch (e) { }
  chart.timeScale().applyOptions({ timeVisible: S.tf !== "1D" });
  setMarkers(); setLevels(); drawPos(); renderPairs(); renderHead();
  if (fit) chart.timeScale().setVisibleLogicalRange({ from: AN.bars.length - 100, to: AN.bars.length + 22 });
}
function setMarkers() {
  if (!$("o-sig").checked) { mk.setMarkers([]); return; }
  const big = document.body.classList.contains("pres"), m = [];
  AN.sigs.forEach(s => { m.push({ time: s.time, position: s.dir > 0 ? "belowBar" : "aboveBar", color: s.dir > 0 ? "#22c55e" : "#ef4444", shape: s.dir > 0 ? "arrowUp" : "arrowDown", text: side(s.dir), size: big ? 1.8 : 1.1 }); });
  m.sort((a, b) => a.time - b.time); mk.setMarkers(m);
}
function plan() {
  const t = ACC.state.open.find(t => t.pair === S.pair); if (t) return { kind: "trade", dir: t.dir, entry: t.entry, stop: t.stop, target: t.target, z: E.sizeFromUnits(t.pair, t.entry, t.stop, t.target, t.units, ACC.state.balance) };
  if (S.setup && S.setup.pair === S.pair) return { kind: "setup", dir: S.setup.dir, entry: S.setup.entry, stop: S.setup.stop, target: S.setup.target, z: sizing() };
  return null;
}
function setLevels() {
  plines.forEach(l => cs.removePriceLine(l)); plines = []; const p = plan(); if (!p) return;
  [[p.entry, "#e0e7ff", p.kind === "trade" ? "DEMO TRADE" : "ENTRY", 0], [p.stop, "#ef4444", "SL", 2], [p.target, "#22c55e", "TP", 2]].forEach(([price, color, title, st]) => plines.push(cs.createPriceLine({ price, color, lineWidth: 1, lineStyle: st, axisLabelVisible: true, title })));
}
function rr(x, X0, Y0, w, h, r) { x.beginPath(); x.moveTo(X0 + r, Y0); x.arcTo(X0 + w, Y0, X0 + w, Y0 + h, r); x.arcTo(X0 + w, Y0 + h, X0, Y0 + h, r); x.arcTo(X0, Y0 + h, X0, Y0, r); x.arcTo(X0, Y0, X0 + w, Y0, r); x.closePath(); }
function drawPos() {
  const cv = $("pos"), w = $("chartw"); if (!chart || !AN) return;
  const dpr = Math.min(devicePixelRatio || 1, 2); let ph; try { ph = chart.panes()[0].getHeight(); } catch (e) { ph = w.clientHeight * .75; }
  const W = w.clientWidth - chart.priceScale("right").width(); cv.style.width = W + "px"; cv.style.height = ph + "px"; cv.width = W * dpr; cv.height = ph * dpr;
  const x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, ph);
  if ($("o-zones").checked) AN.zones.forEach(z => { const y1 = cs.priceToCoordinate(z.hi), y2 = cs.priceToCoordinate(z.lo); if (y1 == null || y2 == null) return;
    const col = z.type === "R" ? "239,68,68" : "34,197,94"; x.fillStyle = `rgba(${col},.06)`; x.fillRect(0, y1, W, y2 - y1);
    x.strokeStyle = `rgba(${col},.28)`; x.setLineDash([3, 4]); x.beginPath(); x.moveTo(0, (y1 + y2) / 2); x.lineTo(W, (y1 + y2) / 2); x.stroke(); x.setLineDash([]); });
  const p = plan(); if (!p || !p.z) return;
  let x0 = chart.timeScale().timeToCoordinate(AN.bars[AN.bars.length - 1].time); if (x0 == null) x0 = W * .75; x0 = Math.max(0, Math.min(W - 80, x0));
  const ye = cs.priceToCoordinate(p.entry), yt = cs.priceToCoordinate(p.target), ys = cs.priceToCoordinate(p.stop); if (ye == null || yt == null || ys == null) return;
  const gT = x.createLinearGradient(0, yt, 0, ye); gT.addColorStop(0, "rgba(34,197,94,.32)"); gT.addColorStop(1, "rgba(34,197,94,.04)");
  const gS = x.createLinearGradient(0, ye, 0, ys); gS.addColorStop(0, "rgba(239,68,68,.04)"); gS.addColorStop(1, "rgba(239,68,68,.32)");
  x.fillStyle = gT; x.fillRect(x0, Math.min(ye, yt), W - x0, Math.abs(yt - ye)); x.fillStyle = gS; x.fillRect(x0, Math.min(ye, ys), W - x0, Math.abs(ys - ye));
  /* glowing arrow from entry to the target */
  const ax = W - 64, ay = yt + (p.dir > 0 ? 14 : -14);
  x.save(); x.shadowColor = "rgba(34,197,94,.9)"; x.shadowBlur = 12; x.strokeStyle = "#22c55e"; x.lineWidth = 3; x.beginPath(); x.moveTo(x0 + 6, ye); x.lineTo(ax, ay); x.stroke();
  const an = Math.atan2(ay - ye, ax - x0 - 6); x.fillStyle = "#22c55e"; x.beginPath(); x.moveTo(ax + 10 * Math.cos(an), ay + 10 * Math.sin(an)); x.lineTo(ax + 9 * Math.cos(an + 2.5), ay + 9 * Math.sin(an + 2.5)); x.lineTo(ax + 9 * Math.cos(an - 2.5), ay + 9 * Math.sin(an - 2.5)); x.fill(); x.restore();
  const bal = ACC.state.balance, big = document.body.classList.contains("pres"), fs = big ? 14 : 12;
  const tag = (txt, y, col, bg) => { x.font = `700 ${fs}px Inter, sans-serif`; const tw = x.measureText(txt).width + 16, th = fs + 12, bx = Math.max(4, W - tw - 6), by = y - th / 2;
    x.save(); x.shadowColor = col; x.shadowBlur = 10; x.fillStyle = bg; rr(x, bx, by, tw, th, 7); x.fill(); x.restore(); x.strokeStyle = col; x.lineWidth = 1; rr(x, bx, by, tw, th, 7); x.stroke(); x.fillStyle = "#fff"; x.fillText(txt, bx + 8, by + th - 7); };
  tag(`TP ${money(p.z.profitUSD, true)} (${pct(p.z.profitUSD / bal * 100)})`, yt, "#22c55e", "rgba(6,40,20,.92)");
  tag(`SL ${money(-p.z.lossUSD, true)} (${pct(-p.z.lossUSD / bal * 100)})`, ys, "#ef4444", "rgba(50,8,12,.92)");
}

/* ================= HEADER BITS ================= */
function renderPairs() {
  $("pairs").innerHTML = Object.keys(PAIRS).map(p => `<button class="pt" data-pair="${p}" aria-pressed="${p === S.pair}">${FLAG[p]}${p}</button>`).join("");
  $("tfs").innerHTML = Object.keys(TFS).map(t => `<button data-tf="${t}" aria-pressed="${t === S.tf}">${t}</button>`).join("");
}
function renderHead() {
  const px = F.spot[S.pair], b = F.get(S.pair, "1h").bars, ref = b[b.length - 25].close, d = px - ref, ch = d / ref * 100;
  $("ch-p").textContent = S.pair; $("ch-px").textContent = fmt(px, S.pair); $("ch-px").style.color = ch >= 0 ? "#4ade80" : "#f87171";
  const e = $("ch-ch"); e.textContent = `${d >= 0 ? "+" : "−"}${fmt(Math.abs(d), S.pair)} (${pct(ch)})`; e.className = "ch " + (ch >= 0 ? "pos" : "neg");
}
function renderMO() { $("mo").innerHTML = Object.keys(PAIRS).map(p => { const ch = F.change24h(p); return `<button class="row" data-pair="${p}"><b>${p}</b><span>${fmt(F.spot[p], p)}</span><span class="${ch >= 0 ? "pos" : "neg"}">${ch >= 0 ? "▲" : "▼"} ${Math.abs(ch).toFixed(2)}%</span></button>`; }).join(""); }
function market() { const d = new Date(), w = d.getUTCDay(), h = d.getUTCHours() + d.getUTCMinutes() / 60, open = !(w === 6 || (w === 5 && h >= 22) || (w === 0 && h < 22));
  $("mk").className = "mk" + (open ? " open" : ""); $("mk-t").textContent = open ? "Market open" : "Market closed"; }

/* ================= ANALYZER ================= */
const CHK = ["trend", "mom", "room", "value"];
function setChecks(state, best) { document.querySelectorAll("#chl li").forEach((li, k) => { const key = li.dataset.k; let c = "";
  if (state === "run") c = k <= S.step ? (k < S.step ? "ok" : "run") : ""; else if (state === "done") { const ck = best && best.checks.find(c => c.key === key); c = ck ? (ck.ok ? "ok" : "no") : "ok"; }
  li.className = c; }); }
async function runAnalyzer() {
  if (S.busy) return; S.busy = true; $("find").disabled = true; S.amount = null; S.m.analyses++;
  if (document.body.dataset.view !== "dash") go("dash");
  const result = E.findBestEntry();                                 // 1) calculation
  await animateScan(result);                                        // 2) animation
  present(result);                                                  // 3) explanation
  $("find").disabled = false; S.busy = false; renderStream();
}
function animateScan(r) {
  return new Promise(done => {
    const total = 2300 + Math.random() * 1300, n = r.scanned.length, step = total / n, t0 = performance.now();
    $("scan").classList.add("on"); $("aihud").classList.remove("on"); $("ring").className = "ring spin"; $("anst").textContent = "Analyzing market…"; $("rbox").innerHTML = "";
    renderResult("scan");
    const timer = setInterval(() => { $("antime").textContent = ((performance.now() - t0) / 1000).toFixed(1) + "s"; }, 80);
    let k = 0;
    const next = () => {
      if (k >= n) { clearInterval(timer); $("antime").textContent = ((performance.now() - t0) / 1000).toFixed(1) + "s"; $("scan").classList.remove("on"); return done(); }
      const s = r.scanned[k++]; S.pair = s.pair; S.tf = s.tf; render(true);
      S.step = Math.min(3, Math.floor(k / n * 4)); setChecks("run");
      $("scan").querySelector("span").textContent = `AI ANALYZING MARKET · ${s.pair} ${s.tf}`;
      const line = document.createElement("div"); line.innerHTML = `<span>${s.pair} · ${s.tf}</span><span class="${s.ok ? "ok" : "no"}">${s.ok ? "✓ passes" : "✗ " + esc(s.failed[0].name.toLowerCase())}</span>`;
      $("rbox").prepend(line);
      setTimeout(next, step);
    };
    next();
  });
}
function present(r) {
  S.last = r; const b = r.best; S.setup = b;
  $("ring").className = "ring " + (b ? "done" : "none"); setChecks("done", b);
  if (b) { S.m.found++; S.pair = b.pair; S.tf = b.tf; render(true); $("anst").textContent = `${side(b.dir)} ${b.pair} · ${b.tf}`; }
  else { render(true); $("anst").textContent = "No valid setup"; }
  const t = b ? X.setupText(b) : X.noSetupText(r);
  $("aihud").innerHTML = b ? `<h5>Why here? <span class="demo">TEMPLATE · DEMO</span></h5>${esc(t.why)}` : `<h5>Aurix analysis <span class="demo">DEMO</span></h5>No valid setup on any of the 9 charts. ${esc(t.tip)}`;
  $("aihud").classList.add("on");
  addMsg("a", b ? `<h5>${side(b.dir)} ${b.pair} ${b.tf} <span class="demo">DEMO</span></h5><div>${esc(t.plan)}</div>` : `<h5>No valid setup <span class="demo">DEMO</span></h5><div>${esc(t.head)}</div>`);
  renderResult(); updHud();
  if (innerWidth < 1100) $("res").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ================= RESULT PANEL ================= */
function sizing() {
  const s = S.setup, bal = ACC.state.balance; if (!s) return null;
  if (S.amount != null) return E.sizeFromUnits(s.pair, s.entry, s.stop, s.target, S.amount / E.baseToUSD(s.pair, s.entry), bal);
  return E.size(s.pair, s.entry, s.stop, s.target, bal, ACC.state.riskPct);
}
const stale = () => S.setup && Math.abs(F.spot[S.setup.pair] - S.setup.entry) > 0.6 * S.setup.stopDist;
function qring(n, m, label, col) { const c = 2 * Math.PI * 52, f = m ? n / m : 0;
  return `<div class="qring"><svg viewBox="0 0 124 124"><circle cx="62" cy="62" r="52" fill="none" stroke="rgba(99,102,241,.18)" stroke-width="10"/><circle cx="62" cy="62" r="52" fill="none" stroke="${col}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" style="filter:drop-shadow(0 0 6px ${col})"/></svg><div><b>${n}/${m}</b><small>${label}</small></div></div>`; }
const ICO_OK = `<svg width="26" height="26" viewBox="0 0 24 24"><path d="M5 12.5 10 17 19 7" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const BULB = `<svg viewBox="0 0 32 32" fill="none" stroke="#a5b4fc" stroke-width="1.8"><path d="M16 4a8 8 0 0 0-5 14.2c1 .9 1.6 2 1.6 3.3V23h6.8v-1.5c0-1.3.6-2.4 1.6-3.3A8 8 0 0 0 16 4z"/><path d="M13 27h6M14 30h4"/><path d="M16 1v1M4 12h1M27 12h1M7 4l1 1M25 4l-1 1" stroke-linecap="round"/></svg>`;
function renderResult(mode) {
  const el = $("res");
  if (mode === "scan") { el.innerHTML = `<div class="rhead"><div class="ic idle"><span class="dots"><i></i><i></i><i></i></span></div><div><h3>Scanning 9 charts…</h3><p>EUR/USD, GBP/USD, USD/JPY × 15m · 1h · 4h</p></div></div><p class="note">The analyzer checks trend, momentum, key levels and risk on demo data. It returns a setup only if every required check passes.</p>`; return; }
  const s = S.setup;
  if (!S.last) { el.innerHTML = `<div class="rhead"><div class="ic idle"><svg width="22" height="22" viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="#a5b4fc"/></svg></div><div><h3>Find the best entry</h3><p>Press <b>Find Best Entry</b>: the analyzer scans 9 charts and shows a full trade plan here.</p></div></div>
    <div class="rmain"><div class="rbox2">${["Entry Price", "Stop Loss", "Take Profit", "R:R Ratio"].map(k => `<div class="kv"><span>${k}</span><b>—</b></div>`).join("")}</div>${qring(0, 4, "checks", "#6366f1")}</div>
    <div class="why">${BULB}<div><b>How it decides</b><p>Trend aligned, momentum confirmed, price not chasing the move and room to the target before the next strong level. If any of these fails on every chart, it says so.</p></div></div>
    <button class="btn-g apply" data-find>⚡ Find Best Entry</button><p class="note">Demo engine on simulated prices · not investment advice</p>`; return; }
  if (!s) { const t = X.noSetupText(S.last);
    el.innerHTML = `<div class="rhead"><div class="ic no"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round"><path d="M12 7v6M12 17h.01"/></svg></div><div><h3 class="noc">No Valid Setup Found</h3><p>${esc(t.head)}</p></div></div>
    <div class="rmain"><div class="rbox2"><ul class="reasons">${t.list.map(l => `<li>${esc(l)}</li>`).join("")}</ul></div>${qring(S.last.scanned.filter(x => x.ok).length, S.last.scanned.length, "charts passed", "#fbbf24")}</div>
    <div class="why">${BULB}<div><b>Why no trade?</b><p>${esc(t.tip)}</p></div></div>
    <button class="btn-g apply" data-find>⚡ Scan again</button><p class="note">Demo engine on simulated prices · not investment advice</p>`; return; }
  const req = s.checks.filter(c => c.need), passed = s.checks.filter(c => c.ok).length, d = s.dir > 0 ? "buy" : "sell", t = X.setupText(s);
  if (mode !== "update" || !$("r-risk")) {
    el.innerHTML = `<div class="rhead"><div class="ic ok">${ICO_OK}</div><div><h3 class="okc">Valid Entry Found!</h3><p>Passed ${passed} of ${s.checks.length} checks · rule-based, not a probability <span class="demo">DEMO</span></p></div></div>
    <div class="rmain"><div class="rbox2"><div class="rtag"><span class="dirb ${d}">${side(s.dir)}</span>${FLAG[s.pair]}<b>${s.pair}</b><span class="tfc">${s.tf}</span></div>
      <div class="kv"><span>Entry Price</span><b>${fmt(s.entry, s.pair)}</b></div><div class="kv"><span>Stop Loss</span><b class="neg">${fmt(s.stop, s.pair)}</b></div><div class="kv"><span>Take Profit</span><b class="pos">${fmt(s.target, s.pair)}</b></div><div class="kv"><span>R:R Ratio</span><b>1:${s.rr.toFixed(1)}</b></div></div>
      ${qring(passed, s.checks.length, "checks<br>passed", "url(#gR)")}</div>
    <div class="pl"><div><small>Potential profit at TP</small><b class="pos" id="r-p"></b></div><div><small>Potential loss at SL</small><b class="neg" id="r-l"></b></div></div>
    <div class="risk"><label for="r-risk"><span>Risk per trade · demo balance <b id="r-bal"></b></span><b class="mono" id="r-rv"></b></label><input type="range" id="r-risk" min="0.25" max="5" step="0.25">
      <div class="amt">Trade amount $<input id="r-amt" type="number" min="100" step="100" inputmode="decimal"><span id="r-lots" class="mono"></span></div></div>
    <div class="why">${BULB}<div><b>Why here?</b><p>${esc(t.why)} <br><b style="display:inline;color:#a5b4fc">Invalid if:</b> ${esc(t.invalid)}</p></div></div>
    <button class="btn-g apply" id="apply">Apply This Trade →</button><div class="err" id="r-e"></div>
    <p class="note" id="r-n"></p>`;
    $("r-risk").addEventListener("input", e => { S.amount = null; ACC.setRisk(+e.target.value); renderResult("update"); drawPos(); updHud(); });
    $("r-amt").addEventListener("input", e => { const v = +e.target.value; if (v > 0) { S.amount = v; renderResult("update"); drawPos(); updHud(); } });
    $("apply").addEventListener("click", openTrade);
  }
  const z = sizing(), bal = ACC.state.balance;
  $("r-p").textContent = `${money(z.profitUSD, true)} (${pct(z.profitUSD / bal * 100)})`; $("r-l").textContent = `${money(-z.lossUSD, true)} (${pct(-z.lossUSD / bal * 100)})`;
  $("r-bal").textContent = money(bal); $("r-rv").textContent = z.riskPct.toFixed(2) + "%";
  if (document.activeElement !== $("r-risk")) $("r-risk").value = Math.min(5, Math.max(.25, Math.round(z.riskPct * 4) / 4));
  if (document.activeElement !== $("r-amt")) $("r-amt").value = Math.round(z.notional);
  $("r-lots").textContent = `${z.lots.toFixed(2)} lots`;
  $("r-n").textContent = `Includes demo spread ${z.spreadPips} ${z.spreadPips === 1 ? "pip" : "pips"} · margin at 1:30 ${money(z.margin30)} · not a forecast: price can hit the stop first.`;
  const st = stale(), over = z.margin30 > bal, btn = $("apply");
  btn.disabled = st || over; btn.textContent = st ? "Price moved — scan again" : over ? "Amount too large for the balance" : "Apply This Trade →";
}
function openTrade() {
  const s = S.setup, z = sizing(); if (!s || !z) return;
  const r = ACC.open(s, z.units); if (r.error) { $("r-e").textContent = r.error; return; }
  $("r-e").textContent = ""; S.m.opened++; toast(`Demo ${side(s.dir)} ${s.pair} opened · risk ${money(z.lossUSD)}`); setDock("pos"); setLevels(); drawPos(); renderStream();
}

/* ================= DRAWER (positions / history / free signals) ================= */
function setDock(d) {
  S.dock = S.dock === d && $("drawer").classList.contains("on") ? null : d;
  $("drawer").classList.toggle("on", !!S.dock);
  document.querySelectorAll(".cbot [data-dt]").forEach(b => b.setAttribute("aria-selected", b.dataset.dt === S.dock));
  document.querySelectorAll(".dpane").forEach(p => p.classList.toggle("on", p.id === "dp-" + S.dock));
  $("dr-t").textContent = { pos: "Open positions · demo", hist: "Trade history · demo", sig: "Free signals · demo" }[S.dock] || "";
  if (S.dock === "pos") renderPositions(); if (S.dock === "hist") renderHistory();
}
function renderPositions() {
  const o = ACC.state.open, sig = o.map(t => t.id).join(",");
  if ($("dp-pos").dataset.sig !== sig || !$("dp-pos").innerHTML) { $("dp-pos").dataset.sig = sig;
    $("dp-pos").innerHTML = o.length ? `<table><thead><tr><th>Pair</th><th>Side</th><th>Size</th><th>Entry</th><th>SL</th><th>TP</th><th>Price</th><th>P/L</th><th></th></tr></thead><tbody>${o.map(t => `<tr data-row="${t.id}"><td>${FLAG[t.pair]} <b>${t.pair}</b></td><td class="${t.dir > 0 ? "pos" : "neg"}">${side(t.dir)}</td><td class="mono">${(t.units / 1e5).toFixed(2)} lots</td><td class="mono">${fmt(t.entry, t.pair)}</td><td class="mono neg">${fmt(t.stop, t.pair)}</td><td class="mono pos">${fmt(t.target, t.pair)}</td><td class="mono px"></td><td class="mono pl"></td><td><button class="x" data-closet="${t.id}">Close</button></td></tr>`).join("")}</tbody></table>`
      : `<div class="empty">No open demo trades. Press <b>Find Best Entry</b>, then <b>Apply This Trade</b>. Trades close automatically at the stop loss or take profit.</div>`; }
  o.forEach(t => { const r = $("dp-pos").querySelector(`[data-row="${t.id}"]`); if (!r) return; const pl = ACC.plOf(t, F.spot[t.pair]);
    r.querySelector(".px").textContent = fmt(F.spot[t.pair], t.pair); const c = r.querySelector(".pl"); c.textContent = money(pl, true); c.className = "mono pl " + (pl >= 0 ? "pos" : "neg"); });
}
function renderHistory() { const h = ACC.state.history; $("dp-hist").dataset.n = h.length;
  $("dp-hist").innerHTML = h.length ? `<table><thead><tr><th>Closed</th><th>Pair</th><th>Side</th><th>Entry</th><th>Exit</th><th>Reason</th><th>P/L</th><th>R</th></tr></thead><tbody>${h.map(t => `<tr><td>${esc(simTime(t.closedAt))}</td><td>${FLAG[t.pair]} <b>${t.pair}</b> ${t.tf}</td><td class="${t.dir > 0 ? "pos" : "neg"}">${side(t.dir)}</td><td class="mono">${fmt(t.entry, t.pair)}</td><td class="mono">${fmt(t.exit, t.pair)}</td><td>${esc(t.reason)}</td><td class="mono ${t.pl >= 0 ? "pos" : "neg"}">${money(t.pl, true)}</td><td class="mono">${(t.R >= 0 ? "+" : "") + t.R.toFixed(2)}</td></tr>`).join("")}</tbody></table>` : `<div class="empty">No closed demo trades yet.</div>`; }

/* ================= ACCOUNT ================= */
function renderAccount() {
  const st = ACC.stats(), A0 = ACC.state, ch = (st.equity / st.start - 1) * 100;
  $("bal").textContent = money(st.equity); $("n-pos").textContent = A0.open.length; $("n-hist").textContent = A0.history.length;
  if (!$("acc-eq")) $("accp").innerHTML = `<h3 class="ttl">Your Account <span class="demo">DEMO ACCOUNT</span></h3>
    <div class="prof"><span class="av">DT</span><div><b>Demo Trader</b><div class="bd"><span class="planb" id="acc-plan"></span><span class="demo">VIRTUAL $</span></div><small id="acc-since"></small></div></div>
    <div class="eqrow"><div class="eqv"><b id="acc-eq"></b><span id="acc-ch"></span></div><canvas id="eqc"></canvas></div>
    <div class="stats3"><div><small>Total trades</small><b id="acc-n"></b></div><div><small>Win rate</small><b id="acc-wr"></b></div><div><small>Profit</small><b id="acc-pr"></b></div><button class="btn-g" data-dt="hist">View Details →</button></div>
    <p class="note">Your own demo trades · balance <b id="acc-bal"></b> · open P/L <b id="acc-opl"></b> · saved in this browser only · <button class="lnk" id="reset-btn">Reset</button></p>`;
  $("acc-plan").textContent = S.plan === "premium" ? "Premium preview" : S.plan === "free" ? "Free" : "Guest";
  $("acc-since").textContent = "Demo started " + new Date(A0.created || Date.now()).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
  $("acc-eq").textContent = money(st.equity); const c = $("acc-ch"); c.textContent = (ch >= 0 ? "▲ " : "▼ ") + pct(ch); c.className = ch >= 0 ? "pos" : "neg";
  $("acc-n").textContent = st.trades; $("acc-wr").textContent = st.trades ? Math.round(st.wins / st.trades * 100) + "%" : "—";
  const pr = $("acc-pr"); pr.textContent = money(st.realized, true); pr.className = st.realized >= 0 ? "pos" : "neg";
  $("acc-bal").textContent = money(st.balance); const o = $("acc-opl"); o.textContent = money(st.openPL, true); o.className = st.openPL >= 0 ? "pos" : "neg";
  drawEq();
  if (S.dock === "pos") renderPositions(); if (S.dock === "hist" && $("dp-hist").dataset.n != A0.history.length) renderHistory();
}
function lineChart(cv, vals, c1, c2) {
  const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; const dpr = Math.min(devicePixelRatio || 1, 2); cv.width = w * dpr; cv.height = h * dpr;
  const x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h); if (vals.length < 2) vals = [vals[0] || 0, vals[0] || 0];
  const mn = Math.min(...vals), mx = Math.max(...vals), sp = mx - mn || 1, P = (v, i) => [i / (vals.length - 1) * (w - 4) + 2, h - 6 - (v - mn) / sp * (h - 14)];
  const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, c1); g.addColorStop(1, c2);
  const fill = x.createLinearGradient(0, 0, 0, h); fill.addColorStop(0, "rgba(99,102,241,.28)"); fill.addColorStop(1, "rgba(99,102,241,0)");
  x.beginPath(); vals.forEach((v, i) => { const [a, b] = P(v, i); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.lineTo(w - 2, h); x.lineTo(2, h); x.closePath(); x.fillStyle = fill; x.fill();
  x.save(); x.shadowColor = c2; x.shadowBlur = 10; x.strokeStyle = g; x.lineWidth = 2.2; x.beginPath(); vals.forEach((v, i) => { const [a, b] = P(v, i); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.stroke(); x.restore();
  const [lx, ly] = P(vals[vals.length - 1], vals.length - 1); x.fillStyle = c2; x.beginPath(); x.arc(lx, ly, 3.5, 0, 7); x.fill();
}
function drawEq() { const A0 = ACC.state; let b = A0.start; const pts = [b, ...[...A0.history].reverse().map(h => (b += h.pl))]; pts.push(ACC.stats().equity); lineChart($("eqc"), pts, "#6366f1", "#60a5fa"); }

/* ================= COMMUNITY (demo) ================= */
const TRADERS = [
  { n: "Mira K.", sp: "London session breakouts", on: true, msg: "EUR/USD is back at resistance. I'd wait for a close above it.", tag: "Top Traders" },
  { n: "Daniel R.", sp: "Risk management, sizing", on: true, msg: "Size for the whole zone, not the last candle. 1% max.", tag: "Insights" },
  { n: "Sara L.", sp: "Macro calendar and news risk", on: true, msg: "US data at 13:30 UTC tomorrow: spreads widen before it.", tag: "Insights" },
  { n: "Oleh T.", sp: "Trend following on 4h", on: false, msg: "USD/JPY 4h trend intact until a close under EMA 30.", tag: "Top Traders" },
  { n: "Ken W.", sp: "Asian session ranges", on: false, msg: "Who moves the stop to breakeven at 1R?", tag: "Questions" }];
const THREAD = { "Mira K.": ["EUR/USD 1h is pushing into the resistance zone again.", "I'd wait for a close above it rather than buy into it. Watch the level on the chart."], "Daniel R.": ["If you take a setup, size for the full zone, not just the last candle.", "1% per trade keeps a losing streak survivable."], "Sara L.": ["Heads-up: US data at 13:30 UTC tomorrow.", "Spreads widen before the release; demo spreads stay fixed, real ones don't."], "Oleh T.": ["USD/JPY 4h: EMA 10 still above EMA 30, RSI near 60.", "Trend intact until a close back under EMA 30."], "Ken W.": ["Question for the room: who moves the stop to breakeven at 1R?", "I leave it until 1.5R. Moving it too early turned winners into scratches."] };
const C = { tab: "All Chats", sel: "Mira K.", follow: {}, mine: [] };
function renderCommunity() {
  const list = TRADERS.filter(t => C.tab === "All Chats" || t.tag === C.tab), sel = TRADERS.find(t => t.n === C.sel) || TRADERS[0], k = TRADERS.indexOf(sel);
  $("com").innerHTML = `<div class="hd"><h3 class="ttl"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" stroke-width="2"><path d="M4 5h11v8H8l-4 3z"/><path d="M15 9h5v8l-3-2h-6v-2"/></svg>Trader Community</h3><span class="online"><i></i>${TRADERS.filter(t => t.on).length} of ${TRADERS.length} online</span><span class="demo" style="margin-left:auto">DEMO PROFILES · SAMPLE CHAT</span></div>
  <div class="cnav">${["All Chats", "Top Traders", "Questions", "Insights"].map(t => `<button data-ctab="${t}" aria-current="${t === C.tab}">${t}${t === "All Chats" ? `<span class="n" style="font-size:10.5px;color:var(--mute)">${TRADERS.length}</span>` : ""}</button>`).join("")}</div>
  <div class="clist">${list.map(t => { const i = TRADERS.indexOf(t); return `<button class="ci" data-csel="${esc(t.n)}" aria-current="${t.n === sel.n}">${avatar(t.n, i)}<b>${esc(t.n)}<small>${t.on ? "online" : "offline"}</small></b><span>${esc(t.msg)}</span></button>`; }).join("")}</div>
  <div class="conv"><div class="convh">${avatar(sel.n, k)}<div><b>${esc(sel.n)}</b><small>${esc(sel.sp)}</small></div><button class="follow" data-follow="${esc(sel.n)}" aria-pressed="${!!C.follow[sel.n]}">${C.follow[sel.n] ? "Following" : "Follow"}</button></div>
    <div class="cbody">${(THREAD[sel.n] || []).map((m, j) => `<div class="bub">${esc(m)}<time>${esc(simTime(F.clock - (3 - j) * 900))}</time></div>`).join("")}${C.mine.filter(m => m.to === sel.n).map(m => `<div class="bub me">${esc(m.t)}<time>only you see this · demo</time></div>`).join("")}</div>
    <form class="cin" id="cin"><input id="cin-q" placeholder="Ask a trader…" aria-label="Message"><button aria-label="Send">➤</button></form></div>`;
  $("cin").addEventListener("submit", e => { e.preventDefault(); if (S.plan !== "premium") return openDlg("d-upg"); const v = $("cin-q").value.trim(); if (!v) return; C.mine.push({ to: C.sel, t: v }); renderCommunity(); });
}

/* ================= STRATEGY AGENTS (demo backtest) ================= */
let agentsAt = 0;
function renderAgents() {
  const ag = E.agents(); agentsAt = Date.now();
  $("agents").innerHTML = `<h3 class="ttl"><svg width="20" height="20" viewBox="0 0 24 24"><path d="M7 4h10v4a5 5 0 0 1-10 0zM4 5h3v3a3 3 0 0 1-3-3zM20 5h-3v3a3 3 0 0 0 3-3zM10 14h4l1 4H9z" fill="#fbbf24"/><rect x="7" y="18" width="10" height="2" rx="1" fill="#fbbf24"/></svg>Top Strategy Agents <span class="demo" style="margin-left:auto">DEMO BACKTEST</span></h3>
  <div class="agl">${ag.map((a, i) => `<div class="agr"><span class="rk">${i + 1}</span>${avatar(a.name, i + 2)}<div><b>${esc(a.name)}</b><small>${esc(a.desc)} · ${a.tf}</small></div><div class="v ${a.netR >= 0 ? "pos" : "neg"}">${a.netR >= 0 ? "+" : ""}${a.netR.toFixed(1)}R<small>${a.trades} trades · ${a.winPct == null ? "—" : Math.round(a.winPct) + "% won"}</small></div></div>`).join("")}</div>
  <p class="note">Rule-based variants backtested on the simulated history of all 3 pairs (net result in R, no spread). Not real or future performance.</p>`;
}

/* ================= STREAMER DASHBOARD ================= */
const SNAV = [["Overview", "M3 12 12 4l9 8v8H3z"], ["Clients", "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c.6-3.4 3-5 6-5s5.4 1.6 6 5M17 11a2.5 2.5 0 1 0 0-5M16 14c2.6.2 4.4 1.8 5 5"], ["Messages", "M4 5h16v11H8l-4 3z"], ["Analytics", "M4 20V10M10 20V4M16 20v-8M22 20H2"], ["Settings", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .3-1.5-1.5.3-2-3-1-1 2h-2l-1-2-3 1 .3 2L6 7.3 4 7 3 10l2 1v2l-2 1 1 3 2-.3 1.5 1.5-.3 2 3 1 1-2h2l1 2 3-1-.3-2 1.5-1.5 2 .3 1-3-2-1z"]];
const LCHAT = [["Viewer_01", "How does it pick the pair?"], ["FX_Learner", "Can it say no trade?"], ["Mila_T", "What is R:R?"], ["Andrii", "Try 60× speed!"]];
function renderStream(full) {
  const mins = Math.floor((Date.now() - S.m.start) / 60000);
  if (full || !$("m-an")) $("strm").innerHTML = `<div class="hd"><div class="logo"><svg width="24" height="24"><use href="#i-logo"/></svg><span>AURIX</span></div><b>Streamer Dashboard</b><span class="demo">LOCAL SESSION</span><button class="live" id="live" aria-pressed="false"><i></i><span>GO LIVE</span></button></div>
    <div class="snav">${SNAV.map(([n, d], k) => `<button data-snav="${n}" aria-current="${k === 0}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="${d}"/></svg>${n}</button>`).join("")}</div>
    <div class="smain"><div class="met">
      <div><span class="mi" style="background:linear-gradient(135deg,#3b82f6,#22d3ee)"><svg width="18" height="18" viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="#fff"/></svg></span><span><small>Analyses run</small><b id="m-an"></b><em id="m-t"></em></span></div>
      <div><span class="mi" style="background:linear-gradient(135deg,#22c55e,#14b8a6)"><svg width="18" height="18" viewBox="0 0 24 24"><path d="M5 12.5 10 17 19 7" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg></span><span><small>Setups found</small><b id="m-fd"></b><em id="m-fr"></em></span></div>
      <div><span class="mi" style="background:linear-gradient(135deg,#f59e0b,#f97316)"><svg width="18" height="18" viewBox="0 0 24 24"><path d="M12 3l2.6 5.6 6 .6-4.5 4 1.3 6L12 16.3 6.6 19.2l1.3-6-4.5-4 6-.6z" fill="#fff"/></svg></span><span><small>Demo trades opened</small><b id="m-op"></b><em>this session</em></span></div></div>
      <div class="scw"><small>Demo equity this session</small><canvas id="sc"></canvas></div></div>
    <div class="lchat"><h4>Live Chat <span class="demo">SAMPLE</span></h4>${LCHAT.map(([n, t], k) => `<div class="lc">${avatar(n, k + 1)}<span><b>${esc(n)}</b>${esc(t)}</span></div>`).join("")}<p class="note">Stream chat connects in a later release.</p></div>`;
  $("m-an").textContent = S.m.analyses; $("m-t").textContent = `this session · ${mins} min`; $("m-fd").textContent = S.m.found;
  $("m-fr").textContent = S.m.analyses ? `${S.m.found} of ${S.m.analyses} scans` : "this session"; $("m-op").textContent = S.m.opened;
  const on = document.body.classList.contains("pres"); $("live").setAttribute("aria-pressed", on); $("live").querySelector("span").textContent = on ? "LIVE · PRESENTING" : "GO LIVE";
  lineChart($("sc"), S.eq.length ? S.eq : [ACC.stats().equity], "#8b5cf6", "#c084fc");
}

/* ================= PREMIUM BANNER ART ================= */
function renderBars() { const hs = [34, 52, 70, 92, 118, 150];
  $("bars").innerHTML = `${hs.map((h, i) => `<i style="height:${h}px;animation-delay:${i * .12}s"></i>`).join("")}<svg viewBox="0 0 300 180" preserveAspectRatio="none"><defs><linearGradient id="ar" x1="0" x2="1"><stop offset="0" stop-color="#60a5fa" stop-opacity="0"/><stop offset="1" stop-color="#93c5fd"/></linearGradient></defs><path d="M30 150 C110 130 170 90 262 26" fill="none" stroke="url(#ar)" stroke-width="5" stroke-linecap="round" style="filter:drop-shadow(0 0 8px #60a5fa)"/><path d="M248 22 270 18 262 40z" fill="#93c5fd"/></svg>
  <div class="bub2"><svg width="30" height="30" viewBox="0 0 32 32" fill="none" stroke="#93c5fd" stroke-width="1.6"><path d="M11 6a5 5 0 0 0-5 5 5 5 0 0 0 1 9 5 5 0 0 0 9 4V6a5 5 0 0 0-5 0zM21 6a5 5 0 0 1 5 5 5 5 0 0 1-1 9 5 5 0 0 1-9 4"/></svg><span><b>Your AI assistant</b>explains every setup in plain words</span></div>`; }

/* ================= ASSISTANT ================= */
const QUICK = ["Find the best entry", "What's happening in the market?", "Analyze EUR/USD", "What are the risks?"];
$("qk").innerHTML = QUICK.map(q => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join("");
function addMsg(cls, html) { const d = document.createElement("div"); d.className = "m " + cls; d.innerHTML = html; $("msgs").appendChild(d); $("msgs").scrollTop = 1e9; return d; }
function renderAnswer(o) {
  const chips = o.chips.length ? `<div class="chips">${o.chips.map(([k, v]) => `<span class="chip">${k} <b class="mono">${esc(v)}</b></span>`).join("")}</div>` : "";
  const sc = o.sc ? `<div class="sc"><b>${esc(o.sc.h)}</b><div>${esc(o.sc.t)}</div></div>` : "";
  return `<h5>${esc(o.title)} <span class="demo">TEMPLATE</span></h5>${chips}<ul>${o.bul.map(b => `<li>${b}</li>`).join("")}</ul>${sc}${o.action === "entry" ? `<button class="act" data-find>⚡ Find best entry</button>` : ""}<div class="ts">${o.pair} · ${o.tf} · simulated data · not advice</div>`;
}
async function ask(q) {
  q = q.trim(); if (!q) return; addMsg("u", esc(q));
  const t = addMsg("a", `<div class="typing"><span class="dots"><i></i><i></i><i></i></span>Reading the chart…</div>`);
  await new Promise(r => setTimeout(r, 650));
  const ai = await X.remote(q, { pair: S.pair, tf: S.tf });
  if (ai) { t.innerHTML = `<h5>Aurix AI</h5><div>${esc(ai).replace(/\n/g, "<br>")}</div>`; return; }
  t.innerHTML = renderAnswer(X.chat(q, { pair: S.pair, tf: S.tf })); $("msgs").scrollTop = 1e9;
}
$("ask").addEventListener("submit", e => { e.preventDefault(); const q = $("q").value; $("q").value = ""; ask(q); });
addMsg("a", `<h5>Hi, I'm your Aurix copilot <span class="demo">DEMO</span></h5><div>I read the chart you have open. Answers are templates filled with numbers from the analysis engine; a language model connects later. Try <b>Find Best Entry</b>.</div>`);

/* ================= SIGNALS VIEW ================= */
const stText = { active: "Active", win: "Target reached", loss: "Stopped out", time: "Time exit" };
function card(s, pro) { const d = s.dir > 0 ? "buy" : "sell", lock = pro ? " blur" : "";
  return `<button class="sc-card" data-sig="${s.pair}|${s.tf}"><div class="sc-top">${FLAG[s.pair]}<b>${s.pair}</b><span class="dir ${d}">${side(s.dir)}</span><span class="tfc">${s.tf}</span><span class="demo">DEMO</span></div>
  <div class="lv${lock}"><div><small>Entry</small><b>${fmt(s.entry, s.pair)}</b></div><div><small>Stop loss</small><b class="neg">${fmt(s.stop, s.pair)}</b></div><div><small>Take profit</small><b class="pos">${fmt(s.target, s.pair)}</b></div><div><small>R:R</small><b>1:2.0</b></div></div>
  <p class="sc-exp${lock}">EMA 10 crossed ${s.dir > 0 ? "above" : "below"} EMA 30 with RSI ${s.rsi.toFixed(0)}: momentum confirms the turn without being stretched.</p>
  ${pro ? `<div class="ext${lock}"><b>Scenario:</b> continuation ${s.dir > 0 ? "higher" : "lower"} while price holds ${s.dir > 0 ? "above" : "below"} ${fmt(s.stop, s.pair)}. <b>Invalidation:</b> close beyond the stop or EMA 10 crossing back.</div>` : ""}
  <div class="sc-foot"><span>Published ${esc(simTime(s.time))}</span><span class="stt ${s.status}">${stText[s.status]}${s.R != null ? " · " + (s.R > 0 ? "+" : "") + s.R.toFixed(2) + "R" : ""}</span></div>
  ${pro ? `<div class="lock"><span>Premium scenario</span><span data-up role="button" tabindex="0">Unlock</span></div>` : ""}</button>`; }
const allSigs = tf => Object.keys(PAIRS).flatMap(p => E.analyze(p, tf).sigs.slice(-2));
function renderSignals() {
  const f = S.filter, ok = s => f === "all" || (f === "buy" && s.dir > 0) || (f === "sell" && s.dir < 0) || s.pair === f;
  const free = allSigs("4h").sort((a, b) => b.time - a.time), pro = allSigs("1h").sort((a, b) => b.time - a.time);
  $("strip").innerHTML = free.slice(0, 6).map(s => card(s, false)).join("");
  $("free-cards").innerHTML = free.filter(ok).map(s => card(s, false)).join("") || `<p class="empty">No free signals match this filter.</p>`;
  $("pro-cards").innerHTML = pro.filter(ok).slice(0, 6).map(s => card(s, true)).join("") || `<p class="empty">No premium signals match this filter.</p>`;
}
$("flt").innerHTML = [["all", "All"], ["buy", "BUY"], ["sell", "SELL"], ["EUR/USD", "EUR/USD"], ["GBP/USD", "GBP/USD"], ["USD/JPY", "USD/JPY"]].map(([v, l]) => `<button data-f="${v}" aria-pressed="${v === "all"}">${l}</button>`).join("");

/* ================= HUD (presentation) ================= */
function updHud() { const s = S.setup; if (!s) { $("hud").innerHTML = `<div class="d" style="font-size:20px">${FLAG[S.pair]} ${S.pair} · ${S.tf}</div><small>Press FIND BEST ENTRY</small>`; return; }
  const z = sizing(); $("hud").innerHTML = `<div style="display:flex;gap:8px;align-items:center"><span class="d ${s.dir > 0 ? "pos" : "neg"}">${side(s.dir)} ${s.pair}</span><span class="tfc">${s.tf}</span><span class="demo">DEMO</span></div>
  <div class="row"><div><small>Entry</small><b>${fmt(s.entry, s.pair)}</b></div><div><small>Stop loss</small><b class="neg">${fmt(s.stop, s.pair)}</b></div><div><small>Take profit</small><b class="pos">${fmt(s.target, s.pair)}</b></div></div>
  <div class="row"><div><small>Potential profit</small><b class="pos">${money(z.profitUSD, true)}</b></div><div><small>Potential loss</small><b class="neg">${money(-z.lossUSD, true)}</b></div><div><small>R:R</small><b>1:${s.rr.toFixed(1)}</b></div></div>`; }

/* ================= NAV, DIALOGS ================= */
function go(v) {
  const sect = { community: "com", premium: "banner", account: "accp" }[v];
  document.body.dataset.view = v === "signals" ? "signals" : "dash";
  document.querySelectorAll("nav [data-go]").forEach(b => b.setAttribute("aria-current", b.dataset.go === v));
  if (v === "signals") { renderSignals(); scrollTo(0, 0); return; }
  if (sect) setTimeout(() => $(sect).scrollIntoView({ behavior: "smooth", block: "center" }), 30); else scrollTo({ top: 0, behavior: "smooth" });
  setTimeout(() => { render(false); }, 40);
}
function openDlg(id) { $(id).hidden = false; $(id).querySelector("button,input,a")?.focus(); }
function closeDlg() { document.querySelectorAll(".dlg-ov").forEach(o => o.hidden = true); }
function setPlan(p) { S.plan = p; document.body.dataset.plan = p; $("plan-badge").textContent = p === "premium" ? "Premium" : p === "free" ? "Free" : "Guest"; document.querySelectorAll("input[name=pv]").forEach(i => i.checked = i.value === p); try { localStorage.setItem("aurixPreviewPlan", p); } catch (e) { } if ($("acc-plan")) renderAccount(); }
function pres() { const on = document.body.classList.toggle("pres"); $("pres-btn").setAttribute("aria-pressed", on); if (on) { go("dash"); scrollTo(0, 0); }
  if (chart) chart.applyOptions({ layout: { fontSize: on ? 14 : 12 } }); setTimeout(() => { render(false); updHud(); renderStream(); }, 60); }
function full() { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => { }); } catch (e) { } }
document.addEventListener("click", e => {
  const t = e.target.closest("[data-go],[data-up],[data-close],[data-pair],[data-tf],[data-f],[data-q],[data-sig],[data-dt],[data-closet],[data-find],[data-ctab],[data-csel],[data-follow],[data-snav],#reset-btn,#live,#dr-x"); if (!t) return;
  if (t.dataset.up !== undefined) { e.preventDefault(); e.stopPropagation(); return openDlg("d-upg"); }
  if (t.dataset.close !== undefined) return closeDlg();
  if (t.dataset.find !== undefined) return runAnalyzer();
  if (t.id === "reset-btn") return openDlg("d-reset");
  if (t.id === "live") return pres();
  if (t.id === "dr-x") return setDock(S.dock);
  if (t.dataset.go) return go(t.dataset.go);
  if (t.dataset.pair) { if (S.busy) return; S.pair = t.dataset.pair; render(true); updHud(); if (t.closest(".mo")) $("chartw").scrollIntoView({ behavior: "smooth", block: "center" }); return; }
  if (t.dataset.tf) { if (S.busy) return; S.tf = t.dataset.tf; render(true); return; }
  if (t.dataset.dt) { if (t.closest(".acc")) $("chartw").scrollIntoView({ behavior: "smooth", block: "center" }); S.dock = t.closest(".acc") ? null : S.dock; return setDock(t.dataset.dt); }
  if (t.dataset.closet) { ACC.close(+t.dataset.closet, "Closed manually"); return; }
  if (t.dataset.f) { S.filter = t.dataset.f; document.querySelectorAll("#flt button").forEach(b => b.setAttribute("aria-pressed", b === t)); return renderSignals(); }
  if (t.dataset.q) return /find the best entry/i.test(t.dataset.q) ? runAnalyzer() : ask(t.dataset.q);
  if (t.dataset.ctab) { C.tab = t.dataset.ctab; const l = TRADERS.filter(x => C.tab === "All Chats" || x.tag === C.tab); if (l.length && !l.some(x => x.n === C.sel)) C.sel = l[0].n; return renderCommunity(); }
  if (t.dataset.csel) { C.sel = t.dataset.csel; return renderCommunity(); }
  if (t.dataset.follow) { if (S.plan === "guest") return openDlg("d-acct"); C.follow[t.dataset.follow] = !C.follow[t.dataset.follow]; return renderCommunity(); }
  if (t.dataset.snav) { if (t.dataset.snav !== "Overview") toast(`${t.dataset.snav} becomes available once accounts and a backend are connected.`); return; }
  if (t.dataset.sig) { const [p, tf] = t.dataset.sig.split("|"); if (t.closest("#pro-cards") && S.plan !== "premium") return openDlg("d-upg"); S.pair = p; S.tf = tf; go("dash"); render(true); }
});
document.querySelectorAll(".dlg-ov").forEach(o => o.addEventListener("click", e => { if (e.target === o) closeDlg(); }));
document.querySelectorAll("input[name=pv]").forEach(i => i.addEventListener("change", () => { setPlan(i.value); renderSignals(); }));
$("reset-go").onclick = () => { ACC.reset(); S.amount = null; S.eq = []; closeDlg(); toast("Demo account reset to $10,000"); renderResult(); renderAccount(); };
$("find").onclick = runAnalyzer; $("acct-btn").onclick = () => openDlg("d-acct"); $("pres-btn").onclick = pres;
$("bal-btn").onclick = () => go("account"); $("t-full").onclick = full; $("t-full2").onclick = full;
$("play").onclick = () => { S.paused = !S.paused; $("play").textContent = S.paused ? "▶" : "❚❚"; $("play").setAttribute("aria-pressed", S.paused); toast(S.paused ? "Demo feed paused" : "Demo feed running"); };
const SPEEDS = [1, 10, 60]; $("speed").onclick = () => { F.speed = SPEEDS[(SPEEDS.indexOf(F.speed) + 1) % SPEEDS.length]; $("speed").textContent = F.speed + "×"; toast(F.speed === 1 ? "Real-time demo feed" : `Accelerated demo time: ${F.speed} seconds per second`); };
["o-ema", "o-zones", "o-sig", "o-rsi"].forEach(id => $(id).addEventListener("change", () => render(false)));
addEventListener("keydown", e => { if (e.target.matches("input,textarea")) return; const k = e.key.toLowerCase();
  if (e.key === "Escape") closeDlg(); else if (k === "e") runAnalyzer(); else if (k === "p") pres(); else if (k === "f") full(); });
ACC.on((type, x) => { if (type === "close") toast(`${x.pair} demo trade closed · ${x.reason} · ${money(x.pl, true)}`); renderAccount(); setLevels(); drawPos(); if (S.setup) renderResult("update"); });

/* ================= LOOP ================= */
let tick = 0;
function loop() {
  tick++;
  if (!S.paused) {
    const rolled = F.tick(); ACC.update();
    if (!S.busy && chart) {
      if (rolled.includes(S.pair + "|" + S.tf)) render(false);
      else { const b = F.get(S.pair, S.tf).bars, L = b[b.length - 1]; cs.update({ ...L }); AN.c[AN.c.length - 1] = L.close; renderHead(); drawPos(); }
      if (rolled.some(k => k.endsWith("|4h") || k.endsWith("|1h"))) renderSignals();
      if (rolled.length && Date.now() - agentsAt > 20000) renderAgents();
    }
  }
  if (tick % 5 === 0) { S.eq.push(ACC.stats().equity); if (S.eq.length > 240) S.eq.shift(); }
  renderMO(); renderAccount(); if (S.setup && !S.busy) renderResult("update"); if (tick % 5 === 0) renderStream();
}

/* ================= START ================= */
let saved = "guest"; try { saved = localStorage.getItem("aurixPreviewPlan") || "guest"; } catch (e) { }
setPlan(["guest", "free", "premium"].includes(saved) ? saved : "guest");
market(); setInterval(market, 30000);
initChart(); render(true); renderMO(); renderSignals(); renderResult(); renderAccount(); renderCommunity(); renderAgents(); renderStream(true); renderBars(); updHud();
S.eq.push(ACC.stats().equity);
setInterval(loop, 1000);
addEventListener("resize", () => { drawEq(); renderStream(); });
}
