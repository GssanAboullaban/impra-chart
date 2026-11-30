// terminal/chart/types.js — TradingView's chart types: the list (its order and groups), their
// icons, Heikin Ashi bars, and one painter per type, used for the cached history image and for
// the live bar alike. Starred types (★ in the menu) get a one-click button in the toolbar.
// Left out: Renko, Line break, Kagi, Point & figure, Range (they drop the time scale that trade
// lines, drawings and trade history are built on) and Volume footprint / TPO / Session volume
// profile (they need every single trade).
//
// Loaded by trading.html as <script src="/terminal/chart/types.js"> (globals) and by tests as
// require('../terminal/chart/types.js').
(function (root) {
  const load = (p) => (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(p) : root;
  const L = load('./look.js');

  const I = {   // 24 × 24 icons, one stroke style
    bars: '<path d="M8 4v16M5 8h3M8 15h3M16 6v12M13 10h3M16 14h3"/>',
    candle: '<path d="M8 4v3M8 17v3M16 6v3M16 15v3"/><rect x="6" y="7" width="4" height="10" rx=".6" fill="currentColor"/><rect x="14" y="9" width="4" height="6" rx=".6"/>',
    hollow: '<path d="M8 4v3M8 17v3M16 6v3M16 15v3"/><rect x="6" y="7" width="4" height="10" rx=".6"/><rect x="14" y="9" width="4" height="6" rx=".6" fill="currentColor"/>',
    volcandle: '<path d="M7 4v3M7 17v3M16.5 6v3M16.5 15v3"/><rect x="4" y="7" width="6" height="10" rx=".6" fill="currentColor"/><rect x="15" y="9" width="3" height="6" rx=".6"/>',
    line: '<path d="M3 17l5-6 4 3 5-7 4 4"/>',
    linemarkers: '<path d="M3 17l5-6 4 3 5-7 4 4"/><circle cx="8" cy="11" r="1.6" fill="currentColor"/><circle cx="12" cy="14" r="1.6" fill="currentColor"/><circle cx="17" cy="7" r="1.6" fill="currentColor"/>',
    step: '<path d="M3 17h4v-5h5v3h4V7h5"/>',
    area: '<path d="M3 17l5-6 4 3 5-7 4 4v9H3z" fill="currentColor" fill-opacity=".25"/><path d="M3 17l5-6 4 3 5-7 4 4"/>',
    hlcarea: '<path d="M3 12l5-5 4 3 5-5 4 3"/><path d="M3 19l5-5 4 3 5-5 4 3"/><path d="M3 15.5l5-5 4 3 5-5 4 3" stroke-dasharray="2 2"/>',
    baseline: '<path d="M3 12h18" stroke-dasharray="2 2"/><path d="M3 16l4-6 4 2 3-6 3 9 4-3"/>',
    columns: '<path d="M5 20V12M10 20V8M15 20v-6M20 20V6" stroke-width="3"/>',
    hilo: '<rect x="5" y="5" width="4" height="11" rx=".6" fill="currentColor"/><rect x="15" y="8" width="4" height="10" rx=".6" fill="currentColor"/>',
    heikin: '<path d="M8 3v4M8 17v3M16 5v4M16 15v3"/><rect x="6" y="7" width="4" height="10" rx="2" fill="currentColor"/><rect x="14" y="9" width="4" height="6" rx="2"/>',
  };
  // TradingView's menu, in its order; `group` = the divider before a new group.
  const CHART_TYPES = [
    { id: 'bars', name: 'Bars', group: 0 }, { id: 'candle', name: 'Candles', group: 0 },
    { id: 'hollow', name: 'Hollow candles', group: 0 }, { id: 'volcandle', name: 'Volume candles', group: 0 },
    { id: 'line', name: 'Line', group: 1 }, { id: 'linemarkers', name: 'Line with markers', group: 1 }, { id: 'step', name: 'Step line', group: 1 },
    { id: 'area', name: 'Area', group: 2 }, { id: 'hlcarea', name: 'HLC area', group: 2 }, { id: 'baseline', name: 'Baseline', group: 2 },
    { id: 'columns', name: 'Columns', group: 3 }, { id: 'hilo', name: 'High-low', group: 3 },
    { id: 'heikin', name: 'Heikin Ashi', group: 4 },
  ];
  const IDS = CHART_TYPES.map((t) => t.id);
  const chartTypeClean = (t) => (IDS.includes(t) ? t : 'candle');
  const chartTypeName = (t) => (CHART_TYPES.find((x) => x.id === t) || CHART_TYPES[1]).name;
  // Types drawn as one path through the bars: the live bar is the last segment, not a bar of its own.
  const JOINED = new Set(['line', 'linemarkers', 'step', 'area', 'hlcarea', 'baseline']);
  const chartTypeJoined = (t) => JOINED.has(t);
  function chartTypeIcon(t, size) {
    const s = size || 16;
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (I[chartTypeClean(t)]) + '</svg>';
  }

  // ── starred types (this browser) ──
  const CHART_TYPE_FAV_KEY = 'nx.chart.typeFavs';
  function chartTypeFavs(storage) {
    try { const a = JSON.parse(storage.getItem(CHART_TYPE_FAV_KEY) || '[]'); return Array.isArray(a) ? IDS.filter((id) => a.includes(id)) : []; }
    catch (_) { return []; }
  }
  function chartTypeToggleFav(storage, id) {
    const f = chartTypeFavs(storage);
    const out = f.includes(id) ? f.filter((x) => x !== id) : IDS.filter((x) => x === id || f.includes(x));
    try { storage.setItem(CHART_TYPE_FAV_KEY, JSON.stringify(out)); } catch (_) {}
    return out;
  }

  // ── Heikin Ashi: close = (o+h+l+c)/4, open = the middle of the last HA body, high / low include both ──
  const _ha = new WeakMap();
  function chartHeikinBars(bars) {
    const n = bars.length, last = n ? bars[n - 1] : null;
    const sig = n + '|' + (n ? bars[0].t : 0) + '|' + (last ? last.t + ',' + last.o + ',' + last.h + ',' + last.l + ',' + last.c : '');
    const hit = _ha.get(bars);
    if (hit && hit.sig === sig) return hit.out;
    // Bars only appended / the live one moved: keep the history, redo the tail.
    let out, from = 0;
    if (hit && hit.out.length && hit.first === (n ? bars[0].t : 0) && hit.out.length <= n) { out = hit.out.slice(0, Math.max(0, hit.out.length - 1)); from = out.length; }
    else out = [];
    for (let i = from; i < n; i++) {
      const b = bars[i], hc = (b.o + b.h + b.l + b.c) / 4;
      const ho = i === 0 ? (b.o + b.c) / 2 : (out[i - 1].o + out[i - 1].c) / 2;
      out.push({ t: b.t, o: ho, h: Math.max(b.h, ho, hc), l: Math.min(b.l, ho, hc), c: hc, v: b.v });
    }
    _ha.set(bars, { sig, first: n ? bars[0].t : 0, out });
    return out;
  }

  // ── painting ──────────────────────────────────────────────────────────────
  // items: [{ x, b (a bar), pb (the bar before it, or undefined) }] — the bars to draw, left to
  // right. A live redraw passes only the newest bar (bar types) or the last two (joined types).
  // g: { toY, bW, barW, top, bottom, maxVol, base (Baseline's price), fmt (prices, High-low labels),
  //      live (true = only the newest bar's extras, e.g. its marker) }. s: the look's symbol settings.
  const dash = (st) => (st === 'dashed' ? [8, 5] : st === 'dot' ? [2, 4] : []);
  const up = (b, pb, prevClose) => L.chartIsUp(b, pb, prevClose);
  function candleStyle(s, p) {   // a candle type's own colours, shaped as Candles'
    return { bodyShow: s[p + 'BodyShow'], bodyUp: s[p + 'BodyUp'], bodyDown: s[p + 'BodyDown'], borderShow: s[p + 'BorderShow'],
      borderUp: s[p + 'BorderUp'], borderDown: s[p + 'BorderDown'], wickShow: s[p + 'WickShow'], wickUp: s[p + 'WickUp'], wickDown: s[p + 'WickDown'] };
  }
  function paintCandles(ctx, items, g, s, prevClose, widthOf) {
    L.chartPaintCandles(ctx, items.map((it) => ({ x: it.x, bW: widthOf ? widthOf(it) : g.bW, yO: g.toY(it.b.o), yH: g.toY(it.b.h),
      yL: g.toY(it.b.l), yC: g.toY(it.b.c), up: up(it.b, it.pb, prevClose) })), s);
  }
  // Hollow candles: the colour says up / down from the last close; the body is hollow when close > open.
  function paintHollow(ctx, items, g, s) {
    ctx.setLineDash([]); ctx.lineWidth = 1;
    for (const it of items) {
      const b = it.b, isUp = !it.pb || b.c >= it.pb.c, hollow = b.c > b.o;
      const x = Math.round(it.x) + 0.5, top = g.toY(Math.max(b.o, b.c)), bot = g.toY(Math.min(b.o, b.c)), h = Math.max(bot - top, 2), left = it.x - g.bW / 2;
      if (s.hollowWickShow) {
        ctx.strokeStyle = isUp ? s.hollowWickUp : s.hollowWickDown;
        ctx.beginPath(); ctx.moveTo(x, g.toY(b.h)); ctx.lineTo(x, top); ctx.moveTo(x, top + h); ctx.lineTo(x, g.toY(b.l)); ctx.stroke();
      }
      if (!hollow && s.hollowBodyShow) { ctx.fillStyle = isUp ? s.hollowBodyUp : s.hollowBodyDown; ctx.fillRect(left, top, g.bW, h); }
      if (s.hollowBorderShow || hollow) {
        ctx.strokeStyle = isUp ? s.hollowBorderUp : s.hollowBorderDown;
        ctx.strokeRect(left + 0.5, top + 0.5, Math.max(0, g.bW - 1), Math.max(0, h - 1));
      }
    }
  }
  // Bars (OHLC): high–low line, open tick left (not with HLC bars), close tick right.
  function paintBars(ctx, items, g, s) {
    const lw = s.barsThin ? 1 : Math.max(1, Math.round(g.barW / 7)), tick = Math.max(2, g.bW / 2);
    ctx.setLineDash([]); ctx.lineWidth = lw; ctx.lineCap = 'butt';
    for (const colUp of [true, false]) {
      ctx.strokeStyle = colUp ? s.barsUp : s.barsDown;
      ctx.beginPath();
      for (const it of items) {
        if (up(it.b, it.pb, s.barsPrevClose) !== colUp) continue;
        const x = lw % 2 ? Math.round(it.x) + 0.5 : Math.round(it.x), b = it.b;
        ctx.moveTo(x, g.toY(b.h)); ctx.lineTo(x, g.toY(b.l));
        if (!s.barsHlc) { const yo = Math.round(g.toY(b.o)) + 0.5; ctx.moveTo(x - tick, yo); ctx.lineTo(x, yo); }
        const yc = Math.round(g.toY(b.c)) + 0.5; ctx.moveTo(x, yc); ctx.lineTo(x + tick, yc);
      }
      ctx.stroke();
    }
  }
  // Columns: from the bottom of the chart up to the price source.
  function paintColumns(ctx, items, g, s) {
    for (const it of items) {
      const v = L.chartSourceOf(it.b, s.colSource), pv = it.pb ? L.chartSourceOf(it.pb, s.colSource) : null;
      const isUp = s.colPrevClose ? (pv == null || v >= pv) : it.b.c >= it.b.o;
      const y = Math.round(g.toY(v));
      ctx.fillStyle = isUp ? s.colUp : s.colDown;
      ctx.fillRect(Math.round(it.x - g.bW / 2), y, Math.max(1, Math.round(g.bW)), Math.max(0, g.bottom - y));
    }
  }
  // High-low: a block from each bar's low to its high; labels (the high and the low) when there is room.
  function paintHilo(ctx, items, g, s) {
    ctx.setLineDash([]); ctx.lineWidth = 1;
    const labels = s.hiloLabelsShow && g.barW >= 38 && g.fmt;
    for (const it of items) {
      const yh = g.toY(it.b.h), yl = g.toY(it.b.l), left = it.x - g.bW / 2, h = Math.max(1, yl - yh);
      if (s.hiloBodyShow) { ctx.fillStyle = s.hiloBody; ctx.fillRect(left, yh, g.bW, h); }
      if (s.hiloBorderShow) { ctx.strokeStyle = s.hiloBorder; ctx.strokeRect(left + 0.5, yh + 0.5, Math.max(0, g.bW - 1), Math.max(0, h - 1)); }
      if (labels) {
        ctx.fillStyle = s.hiloLabels; ctx.font = '10px Segoe UI'; ctx.textAlign = 'center';
        ctx.fillText(g.fmt(it.b.h), it.x, yh - 4); ctx.fillText(g.fmt(it.b.l), it.x, yl + 12);
      }
    }
    ctx.textAlign = 'left';
  }
  function stroke(ctx, pts, color, width, style, step) {
    if (pts.length < 2) return;
    ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash(style)); ctx.lineJoin = 'round';
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) { if (step) ctx.lineTo(pts[i][0], pts[i - 1][1]); ctx.lineTo(pts[i][0], pts[i][1]); }
    ctx.stroke(); ctx.setLineDash([]); ctx.lineJoin = 'miter';
  }
  function fillBetween(ctx, a, b, fill) {
    if (a.length < 2) return;
    ctx.beginPath(); ctx.moveTo(a[0][0], a[0][1]);
    for (let i = 1; i < a.length; i++) ctx.lineTo(a[i][0], a[i][1]);
    for (let i = b.length - 1; i >= 0; i--) ctx.lineTo(b[i][0], b[i][1]);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }
  function paintJoined(ctx, type, items, g, s) {
    const src = type === 'area' ? s.areaSource : type === 'baseline' ? s.baseSource : s.lineSource;
    const pts = items.map((it) => [it.x, g.toY(L.chartSourceOf(it.b, src))]);
    if (type === 'line' || type === 'linemarkers' || type === 'step') {
      stroke(ctx, pts, s.lineColor, s.lineWidth, s.lineStyle, type === 'step');
      if (type === 'linemarkers') {
        ctx.fillStyle = s.lineColor;
        const r = s.lineWidth + 1.5;
        for (const p of g.live ? pts.slice(-1) : pts) { ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill(); }
      }
      return;
    }
    if (type === 'area') {
      const grd = ctx.createLinearGradient(0, g.top, 0, g.bottom);
      grd.addColorStop(0, s.areaTop); grd.addColorStop(1, s.areaBottom);
      fillBetween(ctx, pts, pts.map((p) => [p[0], g.bottom]), grd);
      stroke(ctx, pts, s.areaColor, s.areaWidth, s.areaStyle);
      return;
    }
    if (type === 'hlcarea') {
      const hi = items.map((it) => [it.x, g.toY(it.b.h)]), lo = items.map((it) => [it.x, g.toY(it.b.l)]), cl = items.map((it) => [it.x, g.toY(it.b.c)]);
      fillBetween(ctx, hi, cl, s.hlcFillTop); fillBetween(ctx, cl, lo, s.hlcFillBottom);
      stroke(ctx, hi, s.hlcHighColor, s.hlcHighWidth, s.hlcHighStyle);
      stroke(ctx, lo, s.hlcLowColor, s.hlcLowWidth, s.hlcLowStyle);
      stroke(ctx, cl, s.hlcCloseColor, s.hlcCloseWidth, s.hlcCloseStyle);
      return;
    }
    if (type === 'baseline') {
      const yb = g.toY(g.base), base = pts.map((p) => [p[0], yb]);
      ctx.save(); ctx.beginPath(); ctx.rect(-1e5, g.top - 1e4, 2e5, yb - g.top + 1e4); ctx.clip();
      let grd = ctx.createLinearGradient(0, g.top, 0, yb);
      grd.addColorStop(0, s.baseTopFill1); grd.addColorStop(1, s.baseTopFill2);
      fillBetween(ctx, pts, base, grd); stroke(ctx, pts, s.baseTopColor, s.baseTopWidth, s.baseTopStyle);
      ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(-1e5, yb, 2e5, g.bottom - yb + 1e4); ctx.clip();
      grd = ctx.createLinearGradient(0, yb, 0, g.bottom);
      grd.addColorStop(0, s.baseBottomFill1); grd.addColorStop(1, s.baseBottomFill2);
      fillBetween(ctx, pts, base, grd); stroke(ctx, pts, s.baseBottomColor, s.baseBottomWidth, s.baseBottomStyle);
      ctx.restore();
      if (!g.live) {   // the base level itself, dotted
        ctx.strokeStyle = 'rgba(120,123,134,.6)'; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.moveTo(pts[0][0], Math.round(yb) + 0.5); ctx.lineTo(pts[pts.length - 1][0], Math.round(yb) + 0.5); ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }
  // One entry point for every type.
  function chartTypePaint(ctx, type, items, g, s) {
    s = s || L.CHART_LOOK_DEFAULTS.symbol;
    if (!items.length) return;
    switch (chartTypeClean(type)) {
      case 'bars': return paintBars(ctx, items, g, s);
      case 'hollow': return paintHollow(ctx, items, g, s);
      case 'volcandle': {
        const mv = g.maxVol > 0 ? g.maxVol : 1;
        return paintCandles(ctx, items, g, s, s.prevClose, (it) => Math.max(1, g.bW * (0.2 + 0.8 * Math.min(1, (Number(it.b.v) || 0) / mv))));
      }
      case 'heikin': return paintCandles(ctx, items, g, candleStyle(s, 'ha'), s.haPrevClose);
      case 'columns': return paintColumns(ctx, items, g, s);
      case 'hilo': return paintHilo(ctx, items, g, s);
      case 'candle': return paintCandles(ctx, items, g, s, s.prevClose);
      default: return paintJoined(ctx, type, items, g, s);
    }
  }

  const API = { CHART_TYPES, CHART_TYPE_FAV_KEY, chartTypeClean, chartTypeName, chartTypeJoined, chartTypeIcon,
    chartTypeFavs, chartTypeToggleFav, chartHeikinBars, chartTypePaint };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const n in API) root[n] = API[n]; }
})(typeof window !== 'undefined' ? window : null);
