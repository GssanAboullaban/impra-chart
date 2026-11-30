// terminal/chart/trading.js — TradingView's Chart Settings → Trading tab: the one
// trading setup for every chart (saved in this browser), and the pure pieces the
// chart draws it with: profit / loss text, where trade labels sit (alignment), the
// line either side of a label, execution arrows, and the execution chime.
//
// Loaded by trading.html as <script src="/terminal/chart/trading.js"> (globals) and
// by tests as require('../terminal/chart/trading.js').
(function (root) {
  const CHART_TRADING_KEY = 'nx.chart.trading';
  // `instant` (Instant order placement) is our 1-click switch: it lives in
  // nx.orderPanel.oneClick and is only mirrored here while the window is open.
  const CHART_TRADING_DEFAULTS = Object.freeze({
    buySell: true, instant: false, sound: false, notify: 'all',
    positions: true, positionsPL: true, plFormat: 'pipsMoney',
    orders: true, bracketFormat: 'pipsMoney',
    // Executions = your closed trades as their green / red lines; Execution labels on =
    // their boxes always, off = boxes only on the hovered line.
    executions: true, execLabels: false, extendLines: true, align: 'left',
  });
  // TradingView: Money · Ticks · Percent ("Pips" = our forex word for ticks).
  // "Pips and money" is ours: what the chart showed before this tab existed.
  const CHART_PL_FORMATS = [['pipsMoney', 'Pips and money'], ['money', 'Money'], ['pips', 'Pips'], ['percent', 'Percent']];
  const PL_IDS = CHART_PL_FORMATS.map((f) => f[0]);
  const RULES = {
    buySell: 'bool', sound: 'bool', positions: 'bool', positionsPL: 'bool', orders: 'bool',
    executions: 'bool', execLabels: 'bool', extendLines: 'bool',
    notify: ['all', 'rejections'], plFormat: PL_IDS, bracketFormat: PL_IDS, align: ['left', 'center', 'right'],
  };
  // Always a fresh object: defaults, overwritten by every valid saved field.
  function chartTradingClean(raw) {
    const out = Object.assign({}, CHART_TRADING_DEFAULTS);
    if (!raw || typeof raw !== 'object') return out;
    for (const k of Object.keys(RULES)) {
      const v = raw[k], r = RULES[k];
      if (r === 'bool' ? typeof v === 'boolean' : r.includes(v)) out[k] = v;
    }
    return out;
  }
  function chartTradingLoad(storage) {
    try { return chartTradingClean(JSON.parse(storage.getItem(CHART_TRADING_KEY) || 'null')); }
    catch (_) { return chartTradingClean(null); }
  }
  function chartTradingSave(storage, t) {
    const c = chartTradingClean(t);
    delete c.instant;
    try { storage.setItem(CHART_TRADING_KEY, JSON.stringify(c)); return true; } catch (_) { return false; }
  }

  // ── profit / loss text on a trade or order line ──────────────────────────
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  function chartPlText(mode, v) {
    v = v || {};
    const money = fin(v.usd) ? (v.usd >= 0 ? '+' : '-') + '$' + Math.abs(v.usd).toFixed(2) : '—';
    const pips = 'Pips: ' + (fin(v.pips) ? v.pips.toFixed(1) : '—');
    if (mode === 'money') return money;
    if (mode === 'pips') return pips;
    if (mode === 'percent') return fin(v.pct) ? (v.pct >= 0 ? '+' : '') + v.pct.toFixed(2) + '%' : '—';
    return pips + ' │ ' + money;
  }

  // ── where labels sit: one anchor per chart, every label on it ────────────
  // Right alignment keeps room for the ✕ that opens beside a hovered label (4 + 18)
  // plus a 4px margin, so nothing crosses the price scale.
  const CHART_TRADE_TAIL = 26;
  function chartTradeAnchorX(align, pL, plotR) {
    if (align === 'right') return Math.round(plotR - CHART_TRADE_TAIL);
    if (align === 'center') return Math.round((pL + plotR) / 2);
    return Math.round(pL);
  }
  // A label's left x: its left edge (left), centre (center) or right edge (right) on the anchor.
  function chartTradePillX(align, anchor, w) {
    if (align === 'right') return Math.round(anchor - w);
    if (align === 'center') return Math.round(anchor - w / 2);
    return anchor;
  }
  // The price line around a label spanning [x0, x1]: always label → price scale;
  // with "Extended price line" also chart's left edge → label.
  function chartTradeLineSegs(extend, pL, plotR, x0, x1) {
    const segs = [];
    if (extend && x0 - 2 > pL) segs.push([pL, x0 - 2]);
    const a = Math.max(x1 + 2, pL);
    if (plotR - a > 1) segs.push([a, plotR]);
    return segs;
  }

  // ── trade history on the chart (Executions) ──────────────────────────────
  // The closed trades whose [open, close] crosses the visible time range [t0, t1],
  // oldest close first (so the newest is drawn on top). Each one is drawn exactly
  // like a History row clicked today (trading.html historyLine). A trade entirely
  // off screen is left out — drawn, it would pile up clamped at the chart's edge.
  const when = (v) => (typeof v === 'number' ? v : Date.parse(v));
  function chartTradesInView(rows, t0, t1) {
    const out = [];
    for (const r of rows || []) {
      if (!r) continue;
      const a = when(r.opened_at), b = when(r.closed_at);
      if (!fin(a) || !fin(b) || b < t0 || a > t1) continue;
      out.push({ r, b });
    }
    return out.sort((x, y) => x.b - y.b).map((x) => x.r);
  }
  // Distance from (px, py) to the segment (x1, y1)–(x2, y2): hovering a trade's line.
  function chartDistToSegment(px, py, x1, y1, x2, y2) {
    if (![px, py, x1, y1, x2, y2].every(fin)) return Infinity;
    const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
    const k = len2 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2)) : 0;
    return Math.hypot(px - (x1 + k * dx), py - (y1 + k * dy));
  }

  // ── the execution chime: two short tones, made here (no sound file) ──────
  // Browsers only allow sound after a click / key press: chartChimeUnlock() is
  // called from one; until then chartChime() quietly does nothing.
  let AC = null, lastAt = -Infinity;
  function chartChimeReset() { AC = null; lastAt = -Infinity; }
  function ctor(o) {
    if (o && 'AudioContext' in o) return o.AudioContext;
    return root ? (root.AudioContext || root.webkitAudioContext || null) : null;
  }
  function chartChimeUnlock(o) {
    try {
      const C = ctor(o);
      if (!C) return false;
      if (!AC) AC = new C();
      if (AC.state === 'suspended' && AC.resume) AC.resume();
      return true;
    } catch (_) { return false; }
  }
  function chartChime(o) {
    const now = o && fin(o.now) ? o.now : Date.now();
    if (now - lastAt < 250) return false;
    try {
      if (!AC && !chartChimeUnlock(o)) return false;
      const t0 = AC.currentTime;
      [[880, 0], [1320, 0.11]].forEach(([f, d]) => {
        const osc = AC.createOscillator(), g = AC.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t0 + d);
        g.gain.setValueAtTime(0.0001, t0 + d);
        g.gain.exponentialRampToValueAtTime(0.18, t0 + d + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.16);
        osc.connect(g); g.connect(AC.destination);
        osc.start(t0 + d); osc.stop(t0 + d + 0.18);
      });
      lastAt = now;
      return true;
    } catch (_) { return false; }
  }

  const API = {
    CHART_TRADING_KEY, CHART_TRADING_DEFAULTS, CHART_PL_FORMATS, CHART_TRADE_TAIL,
    chartTradingClean, chartTradingLoad, chartTradingSave, chartPlText,
    chartTradeAnchorX, chartTradePillX, chartTradeLineSegs, chartTradesInView, chartDistToSegment,
    chartChime, chartChimeUnlock, chartChimeReset,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const n in API) root[n] = API[n]; }
})(typeof window !== 'undefined' ? window : null);
