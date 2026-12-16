/* Aurix terminal — UI layer. Uses Aurix.feed (data), .engine (calculation), .explain (text), .account (demo money). */
{
const AX = window.Aurix, F = AX.feed, E = AX.engine, ACC = AX.account, X = AX.explain, PAIRS = F.pairs, TFS = F.tfs;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = X.fmt, pips = X.pips, side = X.side;
const money = (v, sign) => { const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return (sign ? (v >= 0 ? "+" : "−") : (v < 0 ? "−" : "")) + "$" + s; };
const simTime = t => new Date(t * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const S = { pair: "EUR/USD", tf: "1h", setup: null, busy: false, plan: "guest", filter: "all", dock: "pos", amount: null };
function toast(t) { const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 3200); }

/* ================= CHART ================= */
const LC = window.LightweightCharts; let chart, cs, s10, s30, srs, mk, plines = [], AN = null;
function initChart() {
  if (!LC) { $("cb-px").textContent = "chart library failed to load (check the internet connection)"; return; }
  chart = LC.createChart($("chart"), { autoSize: true,
    layout: { background: { type: "solid", color: "#0b0f17" }, textColor: "#7d8aa5", fontFamily: "Inter, system-ui, sans-serif", fontSize: 12, panes: { separatorColor: "#1b2433", separatorHoverColor: "rgba(34,211,238,.25)" } },
    grid: { vertLines: { color: "#111824" }, horzLines: { color: "#111824" } },
    rightPriceScale: { borderColor: "#1b2433", scaleMargins: { top: .12, bottom: .08 } },
    timeScale: { borderColor: "#1b2433", timeVisible: true, secondsVisible: false, rightOffset: 22 },
    crosshair: { mode: 0, vertLine: { color: "rgba(165,243,252,.35)", labelBackgroundColor: "#155e75" }, horzLine: { color: "rgba(165,243,252,.35)", labelBackgroundColor: "#155e75" } } });
  cs = chart.addSeries(LC.CandlestickSeries, { upColor: "#2dd4bf", downColor: "#fb5f7a", borderVisible: false, wickUpColor: "#2dd4bf", wickDownColor: "#fb5f7a" });
  s10 = chart.addSeries(LC.LineSeries, { color: "#22d3ee", lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  s30 = chart.addSeries(LC.LineSeries, { color: "#a78bfa", lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  srs = chart.addSeries(LC.LineSeries, { color: "#a5f3fc", lineWidth: 1.5, priceLineVisible: false, priceFormat: { type: "price", precision: 1, minMove: .1 } }, 1);
  [70, 30].forEach(v => srs.createPriceLine({ price: v, color: "#2a3550", lineWidth: 1, lineStyle: 2, axisLabelVisible: false }));
  try { chart.panes()[1].setHeight(90); } catch (e) { }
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
  try { chart.panes()[1].setHeight($("o-rsi").checked ? (document.body.classList.contains("pres") ? 110 : 90) : 1); } catch (e) { }
  chart.timeScale().applyOptions({ timeVisible: S.tf !== "1D" });
  setMarkers(); setLevels(); drawPos(); renderTop();
  if (fit) chart.timeScale().setVisibleLogicalRange({ from: AN.bars.length - 110, to: AN.bars.length + 22 });
}
function setMarkers() {
  if (!$("o-sig").checked) { mk.setMarkers([]); return; }
  const big = document.body.classList.contains("pres"), m = [];
  AN.sigs.forEach(s => { m.push({ time: s.time, position: s.dir > 0 ? "belowBar" : "aboveBar", color: s.dir > 0 ? "#2dd4bf" : "#fb5f7a", shape: s.dir > 0 ? "arrowUp" : "arrowDown", text: side(s.dir), size: big ? 1.8 : 1.2 });
    if (s.x != null) m.push({ time: AN.bars[s.x].time, position: s.dir > 0 ? "aboveBar" : "belowBar", color: s.status === "win" ? "#2dd4bf" : s.status === "loss" ? "#fb5f7a" : "#8a96ad", shape: "circle", text: s.status === "win" ? "TP" : s.status === "loss" ? "SL" : "exit", size: big ? 1.2 : .8 }); });
  m.sort((a, b) => a.time - b.time); mk.setMarkers(m);
}
/* The plan shown on the chart: an open demo trade on this pair first, otherwise the analyzer setup for this pair. */
function plan() {
  const t = ACC.state.open.find(t => t.pair === S.pair); if (t) return { kind: "trade", dir: t.dir, entry: t.entry, stop: t.stop, target: t.target, units: t.units, pair: t.pair };
  if (S.setup && S.setup.pair === S.pair) { const z = sizing(); return { kind: "setup", dir: S.setup.dir, entry: S.setup.entry, stop: S.setup.stop, target: S.setup.target, z, pair: S.setup.pair }; }
  return null;
}
function setLevels() {
  plines.forEach(l => cs.removePriceLine(l)); plines = []; const p = plan(); if (!p) return;
  const big = document.body.classList.contains("pres"), tag = p.kind === "trade" ? "DEMO TRADE " : "";
  [[p.entry, "#e9eff9", tag + "ENTRY", 0], [p.stop, "#fb5f7a", "SL", 2], [p.target, "#2dd4bf", "TP", 2]].forEach(([price, color, title, st]) => plines.push(cs.createPriceLine({ price, color, lineWidth: big ? 2 : 1, lineStyle: st, axisLabelVisible: true, title })));
}
function drawPos() {
  const cv = $("pos"), w = $("chartw"); if (!chart || !AN) return;
  const dpr = Math.min(devicePixelRatio || 1, 2); let ph; try { ph = chart.panes()[0].getHeight(); } catch (e) { ph = w.clientHeight * .75; }
  const W = w.clientWidth - chart.priceScale("right").width(); cv.style.width = W + "px"; cv.style.height = ph + "px"; cv.width = W * dpr; cv.height = ph * dpr;
  const x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, ph);
  if ($("o-zones").checked) AN.zones.forEach(z => { const y1 = cs.priceToCoordinate(z.hi), y2 = cs.priceToCoordinate(z.lo); if (y1 == null || y2 == null) return;
    const col = z.type === "R" ? "251,95,122" : "45,212,191"; x.fillStyle = `rgba(${col},.07)`; x.fillRect(0, y1, W, y2 - y1);
    x.strokeStyle = `rgba(${col},.3)`; x.setLineDash([3, 4]); x.beginPath(); x.moveTo(0, y1); x.lineTo(W, y1); x.moveTo(0, y2); x.lineTo(W, y2); x.stroke(); x.setLineDash([]);
    x.fillStyle = `rgba(${col},.85)`; x.font = "600 11px Inter, sans-serif"; x.fillText((z.type === "R" ? "Resistance " : "Support ") + fmt(z.p, S.pair), 8, y1 - 4); });
  const p = plan(); if (!p) return;
  let x0 = chart.timeScale().timeToCoordinate(AN.bars[AN.bars.length - 1].time); if (x0 == null) x0 = W * .75; x0 = Math.max(0, Math.min(W - 60, x0));
  const ye = cs.priceToCoordinate(p.entry), yt = cs.priceToCoordinate(p.target), ys = cs.priceToCoordinate(p.stop); if (ye == null || yt == null || ys == null) return;
  const big = document.body.classList.contains("pres");
  x.fillStyle = "rgba(45,212,191,.16)"; x.fillRect(x0, Math.min(ye, yt), W - x0, Math.abs(yt - ye));
  x.fillStyle = "rgba(251,95,122,.16)"; x.fillRect(x0, Math.min(ye, ys), W - x0, Math.abs(ys - ye));
  x.strokeStyle = "rgba(165,243,252,.5)"; x.strokeRect(x0 + .5, Math.min(yt, ys) + .5, W - x0 - 1, Math.abs(yt - ys));
  let prof, loss;
  if (p.kind === "trade") { const z = E.sizeFromUnits(p.pair, p.entry, p.stop, p.target, p.units, ACC.state.balance); prof = z.profitUSD; loss = z.lossUSD; } else { prof = p.z.profitUSD; loss = p.z.lossUSD; }
  x.font = `700 ${big ? 15 : 12}px "JetBrains Mono", monospace`;
  x.fillStyle = "#2dd4bf"; x.fillText(`TP ${money(prof, true)}`, x0 + 8, (ye + yt) / 2 + 4);
  x.fillStyle = "#fb5f7a"; x.fillText(`SL ${money(-loss, true)}`, x0 + 8, (ye + ys) / 2 + 4);
}

/* ================= TOP BAR, PAIRS ================= */
function renderTop() {
  $("cb-p").textContent = S.pair + " · " + S.tf; $("cb-px").textContent = fmt(F.spot[S.pair], S.pair);
  $("pairs").innerHTML = Object.keys(PAIRS).map(p => { const ch = F.change24h(p); return `<button class="pt" data-pair="${p}" aria-pressed="${p === S.pair}"><b>${p}</b><span class="px mono">${fmt(F.spot[p], p)}</span><small class="mono ${ch >= 0 ? "pos" : "neg"}">${(ch >= 0 ? "+" : "") + ch.toFixed(2)}% 24h</small></button>`; }).join("");
}
function setTf() { $("tfs").innerHTML = Object.keys(TFS).map(t => `<button data-tf="${t}" aria-pressed="${t === S.tf}">${t}</button>`).join(""); }
function setSpeed() { $("speed").innerHTML = [[1, "1×"], [10, "10×"], [60, "60×"]].map(([v, l]) => `<button data-speed="${v}" aria-pressed="${F.speed === v}" title="${v === 1 ? "Real-time demo feed" : "Accelerated demo time: " + v + " seconds per second"}">${l}</button>`).join(""); }
function market() { const d = new Date(), w = d.getUTCDay(), h = d.getUTCHours() + d.getUTCMinutes() / 60, open = !(w === 6 || (w === 5 && h >= 22) || (w === 0 && h < 22));
  const ses = [["Sydney", 21, 6], ["Tokyo", 0, 9], ["London", 7, 16], ["New York", 12, 21]].filter(([n, a, b]) => a < b ? h >= a && h < b : h >= a || h < b).map(s => s[0]);
  $("mk").className = "mk" + (open ? " open" : ""); $("mk-t").textContent = open ? "FX market open" : "FX market closed"; $("mk-s").textContent = open && ses.length ? "· " + ses.join(" + ") : ""; }

/* ================= ANALYZER ================= */
async function runAnalyzer() {
  if (S.busy) return; S.busy = true; const btn = $("find"); btn.disabled = true; S.amount = null;
  if (document.body.dataset.view !== "trade") go("trade");
  const result = E.findBestEntry();                                  // 1) calculation: instant and deterministic
  await animateScan(result);                                         // 2) animation only: reveals what was checked
  present(result);                                                   // 3) explanation: template text from the result
  btn.disabled = false; S.busy = false;
}
function animateScan(r) {
  return new Promise(done => {
    const total = 2300 + Math.random() * 1300, n = r.scanned.length, step = total / n;
    $("scan").classList.add("on"); $("aihud").classList.remove("on");
    $("an").innerHTML = `<div class="anz"><div class="st"><i></i>AI ANALYZING MARKET</div><div class="prog"><i id="prog"></i></div><div class="scl" id="scl"></div><p class="note">Rule-based scan on simulated prices · no AI model connected</p></div>`;
    let k = 0;
    const next = () => {
      if (k >= n) { $("scan").classList.remove("on"); return done(); }
      const s = r.scanned[k++]; S.pair = s.pair; S.tf = s.tf; setTf(); render(true);
      $("scan").querySelector("span").textContent = `AI ANALYZING MARKET · ${s.pair} ${s.tf}`;
      const line = document.createElement("div");
      line.innerHTML = `<span>${s.pair} · ${s.tf}</span><span class="${s.ok ? "ok" : "no"}">${s.ok ? "✓ passes all checks" : "✗ " + esc(s.failed[0].name.toLowerCase())}</span>`;
      $("scl").appendChild(line); $("prog").style.width = (k / n * 100) + "%";
      setTimeout(next, step);
    };
    next();
  });
}
function present(r) {
  const b = r.best; S.setup = b;
  if (b) {
    S.pair = b.pair; S.tf = b.tf; setTf(); render(true);
    const t = X.setupText(b), d = b.dir > 0 ? "buy" : "sell";
    $("an").innerHTML = `<div class="res ${d}">
      <div class="rtop"><span class="dirb ${d}">${side(b.dir)}</span><b>${b.pair}</b><span class="tfc">${b.tf}</span><span class="demo" style="margin-left:auto">DEMO</span></div>
      <div class="lv"><div><small>Entry</small><b>${fmt(b.entry, b.pair)}</b></div><div><small>Stop loss</small><b class="neg">${fmt(b.stop, b.pair)}</b></div><div><small>Take profit</small><b class="pos">${fmt(b.target, b.pair)}</b></div><div><small>Risk/Reward</small><b>1:${b.rr.toFixed(1)}</b></div></div>
      <div class="chk">${b.checks.map(c => `<div class="${c.ok ? "ok" : "no"}"><div>${esc(c.name)} <span>· ${esc(c.detail)}</span></div></div>`).join("")}</div>
      <p class="why"><b>Why this entry:</b> ${esc(t.why)}</p>
      <p class="why"><b>Invalid if:</b> ${esc(t.invalid)}</p>
      <div class="tpl">Found ${esc(simTime(r.at))} on demo data · explanation is template text from the rule engine, not an AI model · <button class="lnk" data-q="Explain the ${b.pair} setup">ask the assistant</button></div></div>`;
    $("aihud").innerHTML = `<h5>Aurix explanation <span class="demo">TEMPLATE · DEMO</span></h5>${esc(t.why)}<div style="margin-top:6px;color:var(--mute)">${esc(t.invalid)}</div>`;
    addMsg("a", `<h5>${side(b.dir)} ${b.pair} ${b.tf} <span class="demo">DEMO</span></h5><div>${esc(t.plan)}</div><div class="ts">From the analyzer · simulated data</div>`);
  } else {
    const t = X.noSetupText(r); render(true);
    $("an").innerHTML = `<div class="nos"><b>NO VALID SETUP FOUND</b><p>${esc(t.head)}</p><ul>${t.list.map(l => `<li>${esc(l)}</li>`).join("")}</ul><p>${esc(t.tip)}</p></div>`;
    $("aihud").innerHTML = `<h5>Aurix explanation <span class="demo">TEMPLATE · DEMO</span></h5>No valid setup on any of the 9 charts. ${esc(t.tip)}`;
    addMsg("a", `<h5>No valid setup <span class="demo">DEMO</span></h5><div>${esc(t.head)} ${esc(t.list.join("; "))}.</div>`);
  }
  $("aihud").classList.add("on"); renderPTR(true); updHud();
  if (innerWidth < 900) document.querySelector(".analyzer").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ================= POTENTIAL TRADE RESULT ================= */
function sizing() {
  const s = S.setup, bal = ACC.state.balance; if (!s) return null;
  if (S.amount != null) return E.sizeFromUnits(s.pair, s.entry, s.stop, s.target, S.amount / E.baseToUSD(s.pair, s.entry), bal);
  return E.size(s.pair, s.entry, s.stop, s.target, bal, ACC.state.riskPct);
}
function stale() { const s = S.setup; return s && Math.abs(F.spot[s.pair] - s.entry) > 0.6 * s.stopDist; }
function renderPTR(full) {
  const s = S.setup, st = ACC.stats();
  if (!s) { $("ptr").innerHTML = `<div class="kv"><span>Demo balance</span><b>${money(st.balance)}</b></div><p class="note">Run <b>Find Best Entry</b> to get a trade plan. The profit and the loss at the take-profit and stop-loss levels are calculated here.</p>`; return; }
  if (full || !$("ptr-r")) {
    $("ptr").innerHTML = `<div class="kv"><span>Demo balance</span><b id="ptr-bal"></b></div>
      <div class="rng"><label for="ptr-r"><span>Risk per trade</span><b class="mono" id="ptr-rv"></b></label><input type="range" id="ptr-r" min="0.25" max="5" step="0.25"></div>
      <div class="rng"><label for="ptr-a"><span>Trade amount (position value, USD)</span><span class="mono" id="ptr-l"></span></label><div class="amt"><input id="ptr-a" type="number" min="100" step="100" inputmode="decimal"></div></div>
      <div class="kv"><span>Risk (money at stake)</span><b id="ptr-risk"></b></div>
      <div class="kv big"><span>Potential profit at TP</span><b class="pos" id="ptr-p"></b></div>
      <div class="kv big"><span>Potential loss at SL</span><b class="neg" id="ptr-s"></b></div>
      <div class="plbar"><i id="ptr-bl"></i><i id="ptr-bp"></i></div>
      <p class="note" id="ptr-n"></p>
      <button class="go" id="open-btn">Open demo trade</button><div class="err" id="ptr-e"></div>`;
    $("ptr-r").addEventListener("input", e => { S.amount = null; ACC.setRisk(+e.target.value); renderPTR(false); drawPos(); });
    $("ptr-a").addEventListener("input", e => { const v = +e.target.value; if (v > 0) { S.amount = v; renderPTR(false); drawPos(); } });
    $("open-btn").addEventListener("click", openTrade);
  }
  const z = sizing(); if (!z) return;
  $("ptr-bal").textContent = money(st.balance);
  if (document.activeElement !== $("ptr-r")) $("ptr-r").value = Math.min(5, Math.max(.25, Math.round(z.riskPct * 4) / 4));
  $("ptr-rv").textContent = z.riskPct.toFixed(2) + "%";
  if (document.activeElement !== $("ptr-a")) $("ptr-a").value = Math.round(z.notional);
  $("ptr-l").textContent = `${z.lots.toFixed(2)} lots · ${Math.round(z.units).toLocaleString("en-US")} ${s.pair.slice(0, 3)}`;
  $("ptr-risk").textContent = `${money(z.lossUSD)} · ${z.riskPct.toFixed(2)}%`;
  $("ptr-p").textContent = money(z.profitUSD, true) + ` (${Math.round(z.tpPips)} pips)`;
  $("ptr-s").textContent = money(-z.lossUSD, true) + ` (${Math.round(z.stopPips)} pips)`;
  const tot = z.profitUSD + z.lossUSD; $("ptr-bl").style.width = (z.lossUSD / tot * 100) + "%"; $("ptr-bp").style.width = (z.profitUSD / tot * 100) + "%";
  const lev = z.notional / st.balance;
  $("ptr-n").innerHTML = `Includes the demo spread (${z.spreadPips} ${z.spreadPips === 1 ? "pip" : "pips"}). Net reward-to-risk 1:${z.rr.toFixed(2)}. Position ${lev.toFixed(1)}× the balance, margin at 1:30 leverage ${money(z.margin30)}${z.margin30 > st.balance ? ' <b class="neg">— more than the balance, lower the amount</b>' : ""}. Not a forecast: price can reach the stop first.`;
  const isStale = stale(), btn = $("open-btn");
  btn.disabled = isStale || z.margin30 > st.balance;
  btn.textContent = isStale ? "Price moved since the analysis — run it again" : `Open demo ${side(s.dir)} ${s.pair}`;
}
function openTrade() {
  const s = S.setup, z = sizing(); if (!s || !z) return;
  const r = ACC.open(s, z.units);
  if (r.error) { $("ptr-e").textContent = r.error; return; }
  $("ptr-e").textContent = ""; toast(`Demo ${side(s.dir)} ${s.pair} opened · risk ${money(z.lossUSD)}`);
  setDock("pos"); setLevels(); drawPos(); renderAccount();
}

/* ================= DEMO ACCOUNT ================= */
function renderAccount() {
  const st = ACC.stats(), S0 = ACC.state;
  $("bal").textContent = money(st.equity);
  if (!$("acc-bal")) $("acc").innerHTML = `<div class="accg"><div><small>Balance</small><b id="acc-bal"></b></div><div><small>Equity</small><b id="acc-eq"></b></div>
    <div><small>Open P/L</small><b id="acc-opl"></b></div><div><small>Result since start</small><b id="acc-real"></b></div>
    <div><small>Open trades</small><b id="acc-open"></b></div><div><small>Closed: won / lost</small><b id="acc-wl"></b></div></div>
    <p class="note">Virtual $10,000 start · saved in this browser only · <button class="lnk" id="reset-btn">Reset</button></p>`;
  $("acc-bal").textContent = money(st.balance); $("acc-eq").textContent = money(st.equity);
  $("acc-opl").textContent = money(st.openPL, true); $("acc-opl").className = st.openPL >= 0 ? "pos" : "neg";
  $("acc-real").textContent = money(st.realized, true); $("acc-real").className = st.realized >= 0 ? "pos" : "neg";
  $("acc-open").textContent = `${S0.open.length} / ${ACC.MAX_OPEN}`; $("acc-wl").textContent = `${st.wins} / ${st.losses}`;
  $("n-pos").textContent = S0.open.length; $("n-hist").textContent = S0.history.length;
  if (S.dock === "pos") renderPositions(); if (S.dock === "hist" && $("dp-hist").dataset.n != S0.history.length) renderHistory();
}
function renderPositions() {
  const o = ACC.state.open, sig = o.map(t => t.id).join(",");
  if ($("dp-pos").dataset.sig !== sig) {
    $("dp-pos").dataset.sig = sig;
    $("dp-pos").innerHTML = o.length ? `<table><thead><tr><th>Pair</th><th>Side</th><th>Size</th><th>Entry</th><th>SL</th><th>TP</th><th>Price</th><th>P/L</th><th></th></tr></thead><tbody>${o.map(t => `<tr data-row="${t.id}"><td><b>${t.pair}</b> <span class="demo">DEMO</span></td><td class="${t.dir > 0 ? "pos" : "neg"}">${side(t.dir)}</td><td class="mono">${(t.units / 1e5).toFixed(2)} lots</td><td class="mono">${fmt(t.entry, t.pair)}</td><td class="mono neg">${fmt(t.stop, t.pair)}</td><td class="mono pos">${fmt(t.target, t.pair)}</td><td class="mono px"></td><td class="mono pl"></td><td><button class="x" data-closet="${t.id}">Close</button></td></tr>`).join("")}</tbody></table>`
      : `<div class="empty">No open demo trades. Press <b>Find Best Entry</b>, then <b>Open demo trade</b>. Trades close automatically at the stop loss or take profit.</div>`;
  }
  o.forEach(t => { const r = $("dp-pos").querySelector(`[data-row="${t.id}"]`); if (!r) return; const pl = ACC.plOf(t, F.spot[t.pair]);
    r.querySelector(".px").textContent = fmt(F.spot[t.pair], t.pair); const c = r.querySelector(".pl"); c.textContent = money(pl, true); c.className = "mono pl " + (pl >= 0 ? "pos" : "neg"); });
}
function renderHistory() {
  const h = ACC.state.history; $("dp-hist").dataset.n = h.length;
  $("dp-hist").innerHTML = h.length ? `<table><thead><tr><th>Closed</th><th>Pair</th><th>Side</th><th>Entry</th><th>Exit</th><th>Reason</th><th>P/L</th><th>R</th></tr></thead><tbody>${h.map(t => `<tr><td>${esc(simTime(t.closedAt))}</td><td><b>${t.pair}</b> ${t.tf}</td><td class="${t.dir > 0 ? "pos" : "neg"}">${side(t.dir)}</td><td class="mono">${fmt(t.entry, t.pair)}</td><td class="mono">${fmt(t.exit, t.pair)}</td><td>${esc(t.reason)}</td><td class="mono ${t.pl >= 0 ? "pos" : "neg"}">${money(t.pl, true)}</td><td class="mono">${(t.R >= 0 ? "+" : "") + t.R.toFixed(2)}</td></tr>`).join("")}</tbody></table>`
    : `<div class="empty">No closed demo trades yet.</div>`;
}
function setDock(d) { S.dock = d; document.querySelectorAll(".dtabs [data-dt]").forEach(b => b.setAttribute("aria-selected", b.dataset.dt === d)); document.querySelectorAll(".dpane").forEach(p => p.classList.toggle("on", p.id === "dp-" + d)); if (d === "pos") renderPositions(); if (d === "hist") renderHistory(); }
ACC.on((type, x) => {
  if (type === "close") toast(`${x.pair} demo trade closed · ${x.reason} · ${money(x.pl, true)}`);
  renderAccount(); setLevels(); drawPos(); if (S.setup) renderPTR(false);
});

/* ================= HUD (presentation) ================= */
function updHud() { const s = S.setup; if (!s) { $("hud").innerHTML = `<div class="d" style="font-size:20px;color:var(--ice)">${S.pair} · ${S.tf}</div><small>Press FIND BEST ENTRY</small>`; return; }
  const z = sizing(); $("hud").innerHTML = `<div style="display:flex;gap:8px;align-items:center"><span class="d ${s.dir > 0 ? "pos" : "neg"}">${side(s.dir)} ${s.pair}</span><span class="tfc">${s.tf}</span><span class="demo">DEMO</span></div>
  <div class="row"><div><small>Entry</small><b>${fmt(s.entry, s.pair)}</b></div><div><small>Stop loss</small><b class="neg">${fmt(s.stop, s.pair)}</b></div><div><small>Take profit</small><b class="pos">${fmt(s.target, s.pair)}</b></div></div>
  <div class="row"><div><small>Potential profit</small><b class="pos">${money(z.profitUSD, true)}</b></div><div><small>Potential loss</small><b class="neg">${money(-z.lossUSD, true)}</b></div><div><small>R:R</small><b>1:${s.rr.toFixed(1)}</b></div></div>`; }

/* ================= ASSISTANT ================= */
const QUICK = ["Find the best entry", "What's happening in the market?", "Analyze EUR/USD", "Explain the last signal", "What are the risks?"];
$("qk").innerHTML = QUICK.map(q => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join("");
function addMsg(cls, html) { const d = document.createElement("div"); d.className = "m " + cls; d.innerHTML = html; $("msgs").appendChild(d); $("msgs").scrollTop = 1e9; return d; }
function renderAnswer(o) {
  const chips = o.chips.length ? `<div class="chips">${o.chips.map(([k, v]) => `<span class="chip">${k} <b class="mono">${esc(v)}</b></span>`).join("")}</div>` : "";
  const sc = o.sc ? `<div class="sc"><b>${esc(o.sc.h)}</b><div style="margin-top:3px">${esc(o.sc.t)}</div></div>` : "";
  const act = o.action === "entry" ? `<button class="act" data-find>Find best entry</button>` : "";
  return `<h5>${esc(o.title)} <span class="demo">TEMPLATE</span></h5>${chips}<ul>${o.bul.map(b => `<li>${b}</li>`).join("")}</ul>${sc}${act}<div class="ts">${o.pair} · ${o.tf} · simulated data · analytics, not advice</div>`;
}
async function ask(q) {
  q = q.trim(); if (!q) return; addMsg("u", esc(q));
  const t = addMsg("a", `<div class="typing"><span class="dots"><i></i><i></i><i></i></span><span>Reading the chart…</span></div>`);
  await new Promise(r => setTimeout(r, 700));
  const ai = await X.remote(q, { pair: S.pair, tf: S.tf });
  if (ai) { t.innerHTML = `<h5>Aurix AI</h5><div>${esc(ai).replace(/\n/g, "<br>")}</div>`; return; }
  if (/explain the .* setup/i.test(q) && S.setup) { const tx = X.setupText(S.setup); t.innerHTML = `<h5>${side(S.setup.dir)} ${S.setup.pair} ${S.setup.tf} <span class="demo">TEMPLATE</span></h5><ul><li>${esc(tx.why)}</li><li>${esc(tx.plan)}</li><li>${esc(tx.invalid)}</li></ul><div class="ts">simulated data · analytics, not advice</div>`; $("msgs").scrollTop = 1e9; return; }
  t.innerHTML = renderAnswer(X.chat(q, { pair: S.pair, tf: S.tf })); $("msgs").scrollTop = 1e9;
}
$("ask").addEventListener("submit", e => { e.preventDefault(); const q = $("q").value; $("q").value = ""; ask(q); });
addMsg("a", `<h5>Hi, I'm the Aurix assistant <span class="demo">DEMO</span></h5><div>I read the chart you have open: trend, momentum, levels and risk. In this build my answers are templates filled with numbers from the analysis engine; no language model is connected yet. Try <b>Find Best Entry</b> to get a full trade plan.</div>`);

/* ================= SIGNALS, PREMIUM, COMMUNITY ================= */
const stText = { active: "Active", win: "Target reached", loss: "Stopped out", time: "Time exit" };
function card(s, pro) {
  const d = s.dir > 0 ? "buy" : "sell", lock = pro ? " blur" : "";
  return `<button class="sc-card" data-sig="${s.pair}|${s.tf}|${s.time}"><div class="sc-top"><b>${s.pair}</b><span class="dir ${d}">${side(s.dir)}</span><span class="tfc">${s.tf}</span><span class="demo">DEMO</span></div>
  <div class="lv${lock}"><div><small>Entry</small><b>${fmt(s.entry, s.pair)}</b></div><div><small>Stop loss</small><b class="neg">${fmt(s.stop, s.pair)}</b></div><div><small>Take profit</small><b class="pos">${fmt(s.target, s.pair)}</b></div><div><small>R:R</small><b>1:2.0</b></div></div>
  <p class="sc-exp${lock}">EMA 10 crossed ${s.dir > 0 ? "above" : "below"} EMA 30 with RSI ${s.rsi.toFixed(0)}: momentum confirms the turn without being stretched.</p>
  ${pro ? `<div class="ext${lock}">${extScenario(s)}</div>` : ""}
  <div class="sc-foot"><span>Published ${esc(simTime(s.time))}</span><span class="stt ${s.status}">${stText[s.status]}${s.R != null ? " · " + (s.R > 0 ? "+" : "") + s.R.toFixed(2) + "R" : ""}</span></div>
  ${pro ? `<div class="lock"><span>Premium scenario</span><span data-up role="button" tabindex="0">Unlock</span></div>` : ""}</button>`;
}
function extScenario(s) { const tr = ["1h", "4h", "1D"].map(tf => { const a = E.analyze(s.pair, tf), i = a.c.length - 1; return `${tf} ${a.e10[i] > a.e30[i] ? "up" : "down"}`; }).join(" · ");
  return `<b>Scenario:</b> continuation ${s.dir > 0 ? "higher" : "lower"} while price holds ${s.dir > 0 ? "above" : "below"} ${fmt(s.stop, s.pair)}. <b>Trend map:</b> ${tr}. <b>Invalidation:</b> close beyond the stop or EMA 10 crossing back.`; }
const allSigs = tf => Object.keys(PAIRS).flatMap(p => E.analyze(p, tf).sigs.slice(-2));
function renderSignals() {
  const f = S.filter, ok = s => f === "all" || (f === "buy" && s.dir > 0) || (f === "sell" && s.dir < 0) || s.pair === f;
  const free = allSigs("4h").sort((a, b) => b.time - a.time), pro = allSigs("1h").sort((a, b) => b.time - a.time);
  $("strip").innerHTML = free.slice(0, 6).map(s => card(s, false)).join("");
  $("free-cards").innerHTML = free.filter(ok).map(s => card(s, false)).join("") || `<p class="empty">No free signals match this filter.</p>`;
  $("pro-cards").innerHTML = pro.filter(ok).slice(0, 6).map(s => card(s, true)).join("") || `<p class="empty">No premium signals match this filter.</p>`;
}
$("flt").innerHTML = [["all", "All"], ["buy", "BUY"], ["sell", "SELL"], ["EUR/USD", "EUR/USD"], ["GBP/USD", "GBP/USD"], ["USD/JPY", "USD/JPY"]].map(([v, l]) => `<button data-f="${v}" aria-pressed="${v === "all"}">${l}</button>`).join("");
const TRADERS = [["Mira K.", "London session breakouts", "EUR/USD · GBP/USD", true, "#22d3ee"], ["Daniel R.", "Risk management, position sizing", "All majors", true, "#a5f3fc"], ["Oleh T.", "Trend following on 4h", "USD/JPY · EUR/USD", false, "#a78bfa"], ["Sara L.", "Macro calendar and news risk", "GBP/USD", true, "#2dd4bf"], ["Ken W.", "Asian session ranges", "USD/JPY", false, "#7dd3fc"]];
const ini = n => n.split(" ").map(w => w[0]).join("");
$("traders").innerHTML = TRADERS.map(([n, sp, ins, on, c]) => `<div class="tr"><div class="av" style="background:${c}">${ini(n)}<i class="${on ? "on" : ""}"></i></div><b>${n} <span class="demo">DEMO PROFILE</span></b><small>${on ? "Online" : "Offline"} · ${sp}</small><div class="tags">${ins.split(" · ").map(t => `<span>${t}</span>`).join("")}</div></div>`).join("");
const CHAT = [["Mira K.", "EUR/USD 1h is pushing into the resistance zone again. I'd wait for a close above it rather than buy into it."], ["Daniel R.", "Same view. If you take it, size for the full zone, not just the last candle. 1% max."], ["Sara L.", "Heads-up: US data at 13:30 UTC tomorrow. Spreads widen before the release."], ["Oleh T.", "USD/JPY 4h: EMA 10 still above EMA 30, RSI near 60. Trend intact until a close back under EMA 30."], ["Mira K.", "Question for the room: who moves the stop to breakeven at 1R, and who leaves it?"], ["Daniel R.", "I leave it until 1.5R. Moving it too early turned many of my winners into scratches."]];
function renderChat() { const now = Date.now() / 1000; $("cl").innerHTML = CHAT.map(([n, t], k) => { const tr = TRADERS.find(x => x[0] === n) || [n, "", "", true, "#334155"]; return `<div class="cmsg${n === "You" ? " me" : ""}"><div class="av" style="background:${tr[4]}">${ini(n)}</div><div><b>${esc(n)}</b><time>${n === "You" ? "now" : esc(simTime(now - (CHAT.length - k) * 740))}</time><p>${esc(t)}</p></div></div>`; }).join(""); $("cl").scrollTop = 1e9; }
$("cin").addEventListener("submit", e => { e.preventDefault(); if (S.plan !== "premium") return openDlg("d-upg"); const v = $("cin-q").value.trim(); if (!v) return; CHAT.push(["You", v + " (visible only to you in this demo)"]); $("cin-q").value = ""; renderChat(); });
$("ask-btn").onclick = () => { if (S.plan !== "premium") return openDlg("d-upg"); $("ask-note").textContent = "Saved on this screen only. Consultations open with Premium launch."; };
const FREE_F = ["Charts for EUR/USD, GBP/USD, USD/JPY", "Find Best Entry analyzer", "Demo account", "Free signals", "Basic assistant"], PRO_F = ["Extended signals (1h setups)", "Advanced assistant with multi-timeframe map", "Detailed trading scenarios", "Aurix Trader Community", "Chat with traders", "Consultations"];
$("cmp").innerHTML = `<div class="plan"><h3>Free</h3><div class="price">$0</div><ul>${FREE_F.map(f => `<li>${f}</li>`).join("")}</ul><button class="cta" data-go="trade">Open the terminal</button></div><div class="plan pro"><h3>Premium</h3><div class="price">$29 <small>/ month</small></div><ul>${PRO_F.map(f => `<li>${f}</li>`).join("")}</ul><a class="cta" href="https://bg1.site/#pricing" target="_blank" rel="noopener">Join the waitlist</a></div>`;
$("upg-l").innerHTML = PRO_F.map(f => `<li>${f}</li>`).join("");

/* ================= NAV, PANELS, DIALOGS ================= */
function go(v) { document.body.dataset.view = v; document.querySelectorAll("nav [data-go]").forEach(b => b.setAttribute("aria-current", b.dataset.go === v)); if (v === "trade") setTimeout(() => render(false), 30); if (v === "signals") renderSignals(); }
function openDlg(id) { $(id).hidden = false; $(id).querySelector("button,input,a")?.focus(); }
function closeDlg() { document.querySelectorAll(".dlg-ov").forEach(o => o.hidden = true); }
function setPlan(p) { S.plan = p; document.body.dataset.plan = p; $("plan-badge").textContent = p === "premium" ? "Premium preview" : p === "free" ? "Free" : "Guest"; document.querySelectorAll("input[name=pv]").forEach(i => i.checked = i.value === p); try { localStorage.setItem("aurixPreviewPlan", p); } catch (e) { } }
function toggle(cls, btn) { const on = document.body.classList.toggle(cls); if (btn) $(btn).setAttribute("aria-pressed", !on); const cb = cls === "nodock" ? $("o-dock") : cls === "noai" ? $("o-ai") : null; if (cb) cb.checked = !on; setTimeout(drawPos, 60); }
function pres() { const on = document.body.classList.toggle("pres"); $("pres-btn").setAttribute("aria-pressed", on); if (on) go("trade");
  if (chart) chart.applyOptions({ layout: { fontSize: on ? 15 : 12 } }); render(false); updHud(); if (S.setup) renderPTR(false); }
/* Assistant placement: own column ≥1280px, a dock tab at 900–1279px, a separate screen on phones. */
function placeAI() { const ai = $("ai"), w = innerWidth, dock = w < 1280 && w >= 900;
  if (dock && ai.parentElement !== $("dp-ai")) { $("dp-ai").appendChild(ai); $("dt-ai").hidden = false; }
  else if (!dock && ai.parentElement !== document.querySelector("main")) { document.querySelector("main").insertBefore(ai, document.querySelector(".chartcol")); $("dt-ai").hidden = true; if (S.dock === "ai") setDock("pos"); }
  if (w >= 900 && document.body.dataset.view === "ai") go("trade"); }
document.addEventListener("click", e => {
  const t = e.target.closest("[data-go],[data-up],[data-close],[data-pair],[data-tf],[data-speed],[data-f],[data-q],[data-sig],[data-dt],[data-closet],[data-find],#reset-btn"); if (!t) return;
  if (t.dataset.up !== undefined) { e.preventDefault(); e.stopPropagation(); return openDlg("d-upg"); }
  if (t.dataset.close !== undefined) return closeDlg();
  if (t.dataset.find !== undefined) return runAnalyzer();
  if (t.id === "reset-btn") return openDlg("d-reset");
  if (t.dataset.go) return go(t.dataset.go);
  if (t.dataset.pair) { if (S.busy) return; S.pair = t.dataset.pair; render(true); updHud(); return; }
  if (t.dataset.tf) { if (S.busy) return; S.tf = t.dataset.tf; setTf(); render(true); return; }
  if (t.dataset.speed) { F.speed = +t.dataset.speed; setSpeed(); return; }
  if (t.dataset.dt) return setDock(t.dataset.dt);
  if (t.dataset.closet) { ACC.close(+t.dataset.closet, "Closed manually"); return; }
  if (t.dataset.f) { S.filter = t.dataset.f; document.querySelectorAll("#flt button").forEach(b => b.setAttribute("aria-pressed", b === t)); return renderSignals(); }
  if (t.dataset.q) { if (innerWidth < 900) go("ai"); return /find the best entry/i.test(t.dataset.q) ? runAnalyzer() : ask(t.dataset.q); }
  if (t.dataset.sig) { const [p, tf] = t.dataset.sig.split("|"); if (t.closest("#pro-cards") && S.plan !== "premium") return openDlg("d-upg"); S.pair = p; S.tf = tf; setTf(); go("trade"); render(true); }
});
document.querySelectorAll(".dlg-ov").forEach(o => o.addEventListener("click", e => { if (e.target === o) closeDlg(); }));
document.querySelectorAll("input[name=pv]").forEach(i => i.addEventListener("change", () => { setPlan(i.value); renderSignals(); }));
$("reset-go").onclick = () => { ACC.reset(); S.amount = null; closeDlg(); toast("Demo account reset to $10,000"); if (S.setup) renderPTR(true); else renderPTR(); };
$("find").onclick = runAnalyzer; $("acct-btn").onclick = () => openDlg("d-acct"); $("pres-btn").onclick = pres;
$("bal-btn").onclick = () => { go("trade"); $("acct").scrollIntoView({ behavior: "smooth", block: "nearest" }); };
$("t-ai").onclick = () => toggle("noai", "t-ai"); $("t-dock").onclick = () => toggle("nodock", "t-dock");
$("t-full").onclick = () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => { }); } catch (e) { } };
["o-ema", "o-zones", "o-sig", "o-rsi"].forEach(id => $(id).addEventListener("change", () => render(false)));
$("o-dock").addEventListener("change", e => { if (e.target.checked === document.body.classList.contains("nodock")) toggle("nodock", "t-dock"); });
$("o-ai").addEventListener("change", e => { if (e.target.checked === document.body.classList.contains("noai")) toggle("noai", "t-ai"); });
addEventListener("keydown", e => { if (e.target.matches("input,textarea")) return; const k = e.key.toLowerCase();
  if (e.key === "Escape") closeDlg(); else if (k === "e") runAnalyzer(); else if (k === "p") pres(); else if (k === "a") toggle("noai", "t-ai"); else if (k === "b") toggle("nodock", "t-dock"); else if (k === "f") $("t-full").click(); });
addEventListener("resize", placeAI);

/* ================= LOOP ================= */
function loop() {
  const rolled = F.tick(); ACC.update();
  if (!S.busy && chart) {
    if (rolled.includes(S.pair + "|" + S.tf)) { render(false); }
    else { const b = F.get(S.pair, S.tf).bars, L = b[b.length - 1]; cs.update({ ...L }); AN.c[AN.c.length - 1] = L.close; $("cb-px").textContent = fmt(L.close, S.pair); drawPos(); }
    if (rolled.some(k => k.endsWith("|4h") || k.endsWith("|1h"))) renderSignals();
  }
  document.querySelectorAll(".pt").forEach(b => { const p = b.dataset.pair; b.querySelector(".px").textContent = fmt(F.spot[p], p); });
  renderAccount(); if (S.setup && !S.busy) renderPTR(false);
}

/* ================= START ================= */
let saved = "guest"; try { saved = localStorage.getItem("aurixPreviewPlan") || "guest"; } catch (e) { }
setPlan(["guest", "free", "premium"].includes(saved) ? saved : "guest");
setTf(); setSpeed(); market(); setInterval(market, 30000);
initChart(); render(true); renderSignals(); renderChat(); renderPTR(); renderAccount(); setDock("pos"); placeAI(); updHud();
setInterval(loop, 1000);
}
