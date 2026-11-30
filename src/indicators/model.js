// terminal/indicators/model.js — an indicator on a chart ("study"), as TradingView keeps it:
// its inputs, the style of each plot / level / fill, status-line and price-scale switches,
// the timeframes it shows on, and the pane it sits in. Plus the pure pieces the chart
// uses: new / clean / copy / migrate, status-line text, value formatting, the pane layout
// (heights, divider drag, move / collapse / delete), visibility by timeframe, the compute
// cache, "Save as default" and favourites (this browser).
//
// A chart (one of trading.html's PANES) carries: studies[] · ipanes[{ uid, f, collapsed }]
// (indicator panes, top → bottom) · mainF (the price chart's weight, 3 = TradingView's).
// study.pane: 'main' (on the price chart) or the uid of its indicator pane.
//
// Loaded by trading.html as <script src="/terminal/indicators/model.js"> (globals) and
// by tests as require('../terminal/indicators/model.js').
(function (root) {
  const load = (p) => (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(p) : root;
  const M = load('./math.js');
  const K = load('./catalog.js');
  const CAT = K.IND_CATALOG;
  const IND_DEFAULTS_KEY = 'nx.ind.defaults';
  const IND_FAV_KEY = 'nx.ind.favorites';
  const IND_MAIN_F = 3;          // price chart weight; a new pane weighs 1 (one pane = 25%)
  const IND_COLLAPSED_H = 22;    // a collapsed pane: its legend row only
  const IND_MIN_PANE = 30, IND_MIN_MAIN = 60;
  const IND_YS_MIN = 0.05, IND_YS_MAX = 50;   // a pane's stretch, the price chart's own limits
  const PLOT_TYPES = [['line', 'Line'], ['linebr', 'Line with breaks'], ['step', 'Step line'], ['histogram', 'Histogram'],
    ['cross', 'Cross'], ['area', 'Area'], ['columns', 'Columns'], ['circles', 'Circles']];
  const PLOT_TYPE_IDS = PLOT_TYPES.map((p) => p[0]);
  const LINE_STYLES = ['solid', 'dashed', 'dot'];
  // Visibility tab: the interval groups our chart has, with TradingView's ranges.
  const IND_VIS = [['minutes', 'Minutes', 1, 59], ['hours', 'Hours', 1, 24], ['days', 'Days', 1, 366], ['weeks', 'Weeks', 1, 52]];
  const COLOR = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const colorOr = (c, d) => (typeof c === 'string' && COLOR.test(c) ? c : d);
  const boolOr = (b, d) => (typeof b === 'boolean' ? b : d);
  const numIn = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

  // ── one input value, cleaned against its definition ──
  function cleanInput(def, v) {
    switch (def.type) {
      case 'int': return typeof v === 'number' && Number.isFinite(v) ? Math.round(numIn(v, def.min != null ? def.min : -1e9, def.max != null ? def.max : 1e9, def.def)) : def.def;
      case 'float': return numIn(v, def.min != null ? def.min : -1e12, def.max != null ? def.max : 1e12, def.def);
      case 'source': return M.IND_SOURCES.includes(v) ? v : def.def;
      case 'select': return def.options.includes(v) ? v : def.def;
      case 'bool': return boolOr(v, def.def);
    }
    return def.def;
  }
  function indInputsClean(def, raw) {
    const out = {};
    for (const i of def.inputs) if (i.id) out[i.id] = cleanInput(i, raw ? raw[i.id] : undefined);
    return out;
  }
  // The study a fresh "add" gives: TradingView's defaults.
  function indStudyFactory(id) {
    const def = CAT[id];
    if (!def) return null;
    return {
      uid: '', id, pane: def.pane ? '' : 'main',
      inputs: indInputsClean(def, null),
      plots: def.plots.map((p) => ({ visible: p.visible !== false, color: p.color, colors: p.colors ? p.colors.map((c) => c.color) : null,
        width: p.width || 1, style: p.style || 'solid', type: p.type || 'line' })),
      bands: def.bands.map((b) => ({ visible: true, value: b.value, color: b.color, width: b.width || 1, style: b.style || 'dashed' })),
      fills: def.fills.map((f) => ({ visible: true, color: f.color || '', color2: f.color2 || '' })),
      options: Object.fromEntries(def.options.map((o) => [o.id, o.def])),
      hidden: false, precision: 'default', scaleLabels: true, statusValues: true, statusInputs: true,
      vis: Object.fromEntries(IND_VIS.map((v) => [v[0], { on: true, from: v[2], to: v[3] }])),
    };
  }
  // A saved study → a valid one (unknown indicator → null). Field by field, as the
  // Chart Settings look is cleaned: a bad field falls back to the factory value.
  function indStudyClean(raw) {
    if (!isObj(raw) || !CAT[raw.id]) return null;
    const def = CAT[raw.id], f = indStudyFactory(raw.id);
    const s = f;
    s.uid = typeof raw.uid === 'string' ? raw.uid.slice(0, 24) : '';
    s.pane = def.pane ? (typeof raw.pane === 'string' && raw.pane !== 'main' ? raw.pane.slice(0, 24) : '') : 'main';
    s.inputs = indInputsClean(def, isObj(raw.inputs) ? raw.inputs : null);
    const rp = Array.isArray(raw.plots) ? raw.plots : [];
    s.plots = f.plots.map((p, i) => {
      const r = isObj(rp[i]) ? rp[i] : {};
      return { visible: boolOr(r.visible, p.visible), color: colorOr(r.color, p.color),
        colors: p.colors ? p.colors.map((c, k) => colorOr(Array.isArray(r.colors) ? r.colors[k] : null, c)) : null,
        width: [1, 2, 3, 4].includes(r.width) ? r.width : p.width, style: LINE_STYLES.includes(r.style) ? r.style : p.style,
        type: PLOT_TYPE_IDS.includes(r.type) ? r.type : p.type };
    });
    const rb = Array.isArray(raw.bands) ? raw.bands : [];
    s.bands = f.bands.map((b, i) => {
      const r = isObj(rb[i]) ? rb[i] : {};
      return { visible: boolOr(r.visible, b.visible), value: numIn(r.value, -1e12, 1e12, b.value), color: colorOr(r.color, b.color),
        width: [1, 2, 3, 4].includes(r.width) ? r.width : b.width, style: LINE_STYLES.includes(r.style) ? r.style : b.style };
    });
    const rf = Array.isArray(raw.fills) ? raw.fills : [];
    s.fills = f.fills.map((x, i) => {
      const r = isObj(rf[i]) ? rf[i] : {};
      return { visible: boolOr(r.visible, x.visible), color: x.color ? colorOr(r.color, x.color) : '', color2: x.color2 ? colorOr(r.color2, x.color2) : '' };
    });
    const ro = isObj(raw.options) ? raw.options : {};
    for (const o of def.options) s.options[o.id] = cleanInput(o, ro[o.id]);
    s.hidden = boolOr(raw.hidden, false);
    s.precision = (raw.precision === 'default' || (Number.isInteger(raw.precision) && raw.precision >= 0 && raw.precision <= 8)) ? raw.precision : 'default';
    s.scaleLabels = boolOr(raw.scaleLabels, true);
    s.statusValues = boolOr(raw.statusValues, true);
    s.statusInputs = boolOr(raw.statusInputs, true);
    const rv = isObj(raw.vis) ? raw.vis : {};
    for (const [k, , lo, hi] of IND_VIS) {
      const r = isObj(rv[k]) ? rv[k] : {};
      const from = Math.round(numIn(r.from, lo, hi, lo)), to = Math.round(numIn(r.to, lo, hi, hi));
      s.vis[k] = { on: boolOr(r.on, true), from: Math.min(from, to), to: Math.max(from, to) };
    }
    return s;
  }

  // ── a chart's indicators ──
  // v 2 = the chart's built-in volume bars became the Volume indicator (2026-10-13). A chart saved
  // before that gets Volume once, so nobody loses the bars they had; after that it is theirs to remove.
  const IND_CHART_V = 2;
  function indChartEmpty() { return { v: IND_CHART_V, studies: [], ipanes: [], mainF: IND_MAIN_F }; }
  // A brand-new chart: Volume on, as TradingView opens one.
  function indChartDefault() {
    const c = indChartEmpty(), s = indStudyFactory('volume');
    s.uid = 's1'; c.studies.push(s);
    return c;
  }
  // Clean a chart's saved indicators: drop unknown ones, give every pane study a pane,
  // drop panes nobody sits in, make uids unique.
  function indChartClean(raw) {
    if (!isObj(raw)) return indChartDefault();
    const out = indChartEmpty();
    out.mainF = numIn(raw.mainF, 0.05, 1000, IND_MAIN_F);
    const panes = Array.isArray(raw.ipanes) ? raw.ipanes : [];
    const seenP = new Set();
    for (const p of panes) {
      if (!isObj(p) || typeof p.uid !== 'string' || !p.uid || seenP.has(p.uid)) continue;
      seenP.add(p.uid);
      out.ipanes.push({ uid: p.uid.slice(0, 24), f: numIn(p.f, 0.05, 1000, 1), collapsed: boolOr(p.collapsed, false),
        ys: numIn(p.ys, IND_YS_MIN, IND_YS_MAX, 1), yp: numIn(p.yp, -1000, 1000, 0) });
    }
    const seenS = new Set();
    for (const r of Array.isArray(raw.studies) ? raw.studies : []) {
      const s = indStudyClean(r);
      if (!s) continue;
      if (!s.uid || seenS.has(s.uid)) s.uid = indNextUid(out, 's');
      seenS.add(s.uid);
      if (s.pane !== 'main' && !out.ipanes.some((p) => p.uid === s.pane)) {
        s.pane = indNextUid(out, 'p');
        out.ipanes.push({ uid: s.pane, f: 1, collapsed: false, ys: 1, yp: 0 });
      }
      out.studies.push(s);
    }
    out.ipanes = out.ipanes.filter((p) => out.studies.some((s) => s.pane === p.uid));
    if (raw.v !== IND_CHART_V && !out.studies.some((s) => s.id === 'volume')) {
      const vs = indStudyFactory('volume');
      vs.uid = indNextUid(out, 's');
      out.studies.unshift(vs);
    }
    return out;
  }
  function indNextUid(chart, prefix) {
    const used = new Set((chart.studies || []).map((s) => s.uid).concat((chart.ipanes || []).map((p) => p.uid)));
    for (let i = 1; ; i++) if (!used.has(prefix + i)) return prefix + i;
  }
  // A new chart copies the selected chart's indicators (deep, never shared).
  function indChartCopy(chart) { return indChartClean(chart ? clone({ v: chart.v, studies: chart.studies, ipanes: chart.ipanes, mainF: chart.mainF }) : null); }
  // The terminal's old five switches → the same lines as TradingView studies.
  function indMigrateLegacy(old) {
    const chart = indChartDefault();   // they had the built-in volume bars: Volume comes along
    if (!isObj(old)) return chart;
    const add = (id, inputs) => { const s = indStudyFactory(id); Object.assign(s.inputs, inputs); s.uid = indNextUid(chart, 's'); chart.studies.push(s); };
    if (old.ma20) add('sma', { length: 20 });
    if (old.ema9) add('ema', { length: 9 });
    if (old.ema21) add('ema', { length: 21 });
    if (old.bb) add('bb', {});
    if (old.vwap) add('vwap', {});
    return chart;
  }
  // Add an indicator: an overlay joins the price chart; an oscillator opens a pane at the bottom.
  function indAddStudy(chart, id, storage) {
    if (!CAT[id]) return null;
    const s = indStudyNew(id, storage);
    s.uid = indNextUid(chart, 's');
    if (CAT[id].pane) {
      s.pane = indNextUid(chart, 'p');
      chart.ipanes.push({ uid: s.pane, f: 1, collapsed: false, ys: 1, yp: 0 });
    } else s.pane = 'main';
    chart.studies.push(s);
    return s;
  }
  function indRemoveStudy(chart, uid) {
    const s = chart.studies.find((x) => x.uid === uid);
    if (!s) return false;
    chart.studies = chart.studies.filter((x) => x !== s);
    if (s.pane !== 'main' && !chart.studies.some((x) => x.pane === s.pane)) chart.ipanes = chart.ipanes.filter((p) => p.uid !== s.pane);
    freshSizes(chart);
    return true;
  }
  function indRemovePane(chart, paneUid) {
    chart.studies = chart.studies.filter((x) => x.pane !== paneUid);
    chart.ipanes = chart.ipanes.filter((p) => p.uid !== paneUid);
    freshSizes(chart);
  }
  function indRemoveAll(chart) { chart.studies = []; chart.ipanes = []; freshSizes(chart); }
  // The last pane gone: the next one opens at TradingView's size again, not at a size
  // dragged for panes that no longer exist.
  function freshSizes(chart) { if (!chart.ipanes.length) chart.mainF = IND_MAIN_F; }
  // Move a pane one place up (-1) or down (+1) among the indicator panes.
  function indMovePane(chart, paneUid, dir) {
    const i = chart.ipanes.findIndex((p) => p.uid === paneUid), j = i + dir;
    if (i < 0 || j < 0 || j >= chart.ipanes.length) return false;
    const a = chart.ipanes;
    [a[i], a[j]] = [a[j], a[i]];
    return true;
  }
  function indTogglePane(chart, paneUid) {
    const p = chart.ipanes.find((x) => x.uid === paneUid);
    if (p) p.collapsed = !p.collapsed;
    return !!p;
  }

  // ── pane layout: the price chart and the indicator panes share [top, bottom] by weight ──
  function indPaneLayout(chart, top, bottom) {
    const total = Math.max(0, bottom - top);
    const ps = (chart && chart.ipanes) || [];
    if (!ps.length) return { mainH: total, panes: [] };
    const mainF = chart.mainF > 0 ? chart.mainF : IND_MAIN_F;
    let fixed = 0, wsum = mainF;
    for (const p of ps) { if (p.collapsed) fixed += IND_COLLAPSED_H; else wsum += p.f > 0 ? p.f : 1; }
    const flex = Math.max(0, total - fixed);
    const hs = ps.map((p) => (p.collapsed ? IND_COLLAPSED_H : Math.max(Math.min(IND_MIN_PANE, flex), Math.round(flex * (p.f > 0 ? p.f : 1) / wsum))));
    let mainH = total - hs.reduce((a, b) => a + b, 0);
    // The price chart keeps a usable height: take what it lacks from the expanded panes.
    // Panes give down to their minimum first; on a very short chart, down to a legend row.
    if (mainH < IND_MIN_MAIN) {
      let need = Math.min(IND_MIN_MAIN, total) - mainH;
      for (const floor of [IND_MIN_PANE, IND_COLLAPSED_H]) {
        for (let k = hs.length - 1; k >= 0 && need > 0; k--) {
          if (ps[k].collapsed) continue;
          const give = Math.min(need, Math.max(0, hs[k] - floor));
          hs[k] -= give; need -= give; mainH += give;
        }
      }
    }
    let y = top + mainH;
    const panes = ps.map((p, k) => { const o = { uid: p.uid, top: y, h: hs[k], collapsed: !!p.collapsed }; y += hs[k]; return o; });
    return { mainH, panes };
  }
  // ── a pane's own scale (TradingView: drag its price scale; double-click = fit again) ──
  // ys: the stretch (1 = the values fill the pane, 2 = twice as tall, 0.5 = half); yp: the slide,
  // as a share of the fitted range (pair-independent: an RSI and a MACD slide alike).
  function indPaneView(range, p) {
    if (!range || !p) return range;
    const ys = p.ys > 0 ? p.ys : 1, yp = Number.isFinite(p.yp) ? p.yp : 0;
    if (ys === 1 && yp === 0) return range;
    const span = range.hi - range.lo, mid = (range.lo + range.hi) / 2 + yp * span, half = span / 2 / ys;
    return { lo: mid - half, hi: mid + half };
  }
  function indPaneIsAuto(p) { return !p || ((p.ys > 0 ? p.ys : 1) === 1 && !p.yp); }
  // Dragging the scale: up stretches, down squashes — as the price chart's scale (exp(dy / 120)).
  function indPaneStretch(p, startYs, dyUp) {
    p.ys = Math.max(IND_YS_MIN, Math.min(IND_YS_MAX, (startYs > 0 ? startYs : 1) * Math.exp(dyUp / 120)));
    return p.ys;
  }
  // Dragging inside a stretched pane: the values follow the finger (drag down = see higher values).
  function indPaneSlide(p, startYp, dyDown, h) {
    const ys = p.ys > 0 ? p.ys : 1;
    p.yp = Math.max(-1000, Math.min(1000, (startYp || 0) + dyDown / Math.max(1, h) / ys));
    return p.yp;
  }
  function indPaneFit(p) { if (p) { p.ys = 1; p.yp = 0; } }

  // The height the panes take under the price chart (the price area ends where they begin).
  function indStackHeight(chart, top, bottom) {
    const L = indPaneLayout(chart, top, bottom);
    return Math.max(0, bottom - top - L.mainH);
  }
  // Drag divider k (the top edge of pane k) by dy from where the drag started (`snap`:
  // { layout, mainF, f[] } taken at mousedown). The two sides trade height; their weights follow.
  function indDividerSnap(chart, layout) { return { layout, mainF: chart.mainF > 0 ? chart.mainF : IND_MAIN_F, f: chart.ipanes.map((p) => (p.f > 0 ? p.f : 1)) }; }
  function indDividerDrag(chart, snap, k, dy) {
    const L = snap.layout, below = chart.ipanes[k];
    if (!below || below.collapsed || !L.panes[k]) return false;
    let ai = -1;   // the expanded pane right above (else the price chart)
    for (let j = k - 1; j >= 0; j--) if (!chart.ipanes[j].collapsed) { ai = j; break; }
    const aboveH = ai < 0 ? L.mainH : L.panes[ai].h, belowH = L.panes[k].h;
    const minA = ai < 0 ? IND_MIN_MAIN : IND_MIN_PANE;
    const d = Math.max(minA - aboveH, Math.min(belowH - IND_MIN_PANE, dy));
    const a2 = aboveH + d, b2 = belowH - d;
    const fa = ai < 0 ? snap.mainF : snap.f[ai], fb = snap.f[k], fsum = fa + fb;
    const na = fsum * a2 / (a2 + b2), nb = fsum - na;
    if (ai < 0) chart.mainF = na; else chart.ipanes[ai].f = na;
    below.f = nb;
    return true;
  }

  // ── timeframes (Visibility tab) ──
  function indTfGroup(tf) {
    const m = /^(\d+)\s*(m|H|D|W)$/.exec(String(tf || ''));
    if (!m) return null;
    return { group: { m: 'minutes', H: 'hours', D: 'days', W: 'weeks' }[m[2]], n: +m[1] };
  }
  function indVisibleOnTf(study, tf) {
    const g = indTfGroup(tf);
    if (!g || !study.vis || !study.vis[g.group]) return true;
    const v = study.vis[g.group];
    return v.on && g.n >= v.from && g.n <= v.to;
  }

  // ── status line + values ──
  // "RSI 14 close": the short name, then the inputs TradingView shows there (not the
  // data-window-only ones, never ticks).
  function indStatusInputs(study) {
    const def = CAT[study.id];
    return def.inputs.filter((i) => i.id && i.type !== 'bool' && i.status !== false).map((i) => String(study.inputs[i.id])).join(' ');
  }
  function indStatusTitle(study, withInputs) {
    const def = CAT[study.id], inp = withInputs && study.statusInputs ? indStatusInputs(study) : '';
    return def.short + (inp ? ' ' + inp : '');
  }
  // Decimals: the Style tab's Precision, else the indicator's own (a fixed number, or the
  // chart's price decimals for 'price').
  function indFmt(study, v, fmtPrice) {
    if (!Number.isFinite(v)) return '∅';
    const def = CAT[study.id];
    if (study.precision !== 'default') return v.toFixed(study.precision);
    if (def.format === 'volume') return fmtVolume(v);
    if (Number.isInteger(def.format)) return v.toFixed(def.format);
    return fmtPrice ? fmtPrice(v) : String(v);
  }
  function fmtVolume(v) {
    const a = Math.abs(v), f = (x, s) => String(+x.toFixed(2)) + s;
    if (a >= 1e9) return f(v / 1e9, 'B');
    if (a >= 1e6) return f(v / 1e6, 'M');
    if (a >= 1e3) return f(v / 1e3, 'K');
    return String(+v.toFixed(2));
  }
  // Is plot / fill k drawn? Its tick in the Style tab AND the indicator's own condition
  // (e.g. the smoothing line only when a smoothing type is chosen).
  function indPlotOn(study, k) {
    const p = CAT[study.id].plots[k];
    return !!study.plots[k].visible && (!p.when || p.when(study.inputs));
  }
  function indFillOn(study, k) {
    const f = CAT[study.id].fills[k];
    return !!study.fills[k].visible && (!f.when || f.when(study.inputs));
  }
  function indPlotOffset(study, k) {
    const p = CAT[study.id].plots[k];
    return p.offset ? (p.offset(study.inputs) | 0) : 0;
  }
  // The value plot k shows AT bar j (its offset shifts where a value is drawn).
  function indValueAt(study, res, k, j) {
    const s = res && res[CAT[study.id].plots[k].id];
    if (!s) return NaN;
    const i = j - indPlotOffset(study, k);
    return i >= 0 && i < s.length ? s[i] : NaN;
  }
  // Its colour at bar j (a multi-colour plot: the colour that bar picked).
  function indColorAt(study, res, k, j) {
    const ps = study.plots[k], id = CAT[study.id].plots[k].id;
    if (ps.colors && res && res.colors && res.colors[id]) {
      const i = j - indPlotOffset(study, k), c = res.colors[id][i];
      return ps.colors[c] || ps.color;
    }
    return ps.colors ? ps.colors[0] : ps.color;
  }
  // The range a pane's scale must show over bars [j0, j1]: its drawn plots and levels.
  function indPaneRange(studies, results, j0, j1) {
    let lo = Infinity, hi = -Infinity;
    for (const s of studies) {
      if (s.hidden) continue;
      const res = results.get(s.uid);
      if (!res) continue;
      const def = CAT[s.id];
      def.plots.forEach((p, k) => {
        if (!indPlotOn(s, k)) return;
        const arr = res[p.id], off = indPlotOffset(s, k);
        if (!arr) return;
        for (let j = Math.max(0, j0); j <= j1; j++) {
          const v = arr[j - off];
          if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
        }
        if (s.plots[k].type === 'columns' || s.plots[k].type === 'histogram' || s.plots[k].type === 'area') { if (0 < lo) lo = 0; if (0 > hi) hi = 0; }
      });
      s.bands.forEach((b) => { if (b.visible) { if (b.value < lo) lo = b.value; if (b.value > hi) hi = b.value; } });
    }
    if (!(hi >= lo)) return null;
    if (hi === lo) { const pad = Math.abs(hi) * 0.01 || 1; return { lo: lo - pad, hi: hi + pad }; }
    const pad = (hi - lo) * 0.08;   // a little air above and below, as TradingView's pane margins
    return { lo: lo - pad, hi: hi + pad };
  }

  // ── compute, cached ─────────────────────────────────────────────────────
  // Columns per bar list: rebuilt when bars are added or replaced, else only the newest
  // bars (the live candle) are refreshed.
  const _cols = new WeakMap();
  const _ids = new WeakMap();
  let _idSeq = 0;
  function barsId(bars) { let id = _ids.get(bars); if (!id) { id = ++_idSeq; _ids.set(bars, id); } return id; }
  function indColumnsFor(bars) {
    const n = bars.length, first = n ? bars[0].t : 0, last = n ? bars[n - 1] : null;
    let c = _cols.get(bars);
    const sig = last ? last.t + '|' + last.o + '|' + last.h + '|' + last.l + '|' + last.c + '|' + last.v : '';
    if (!c || c.n !== n || c.first !== first || (n > 1 && c.prevT !== bars[n - 2].t)) {
      c = { n, first, prevT: n > 1 ? bars[n - 2].t : null, sig, B: M.indColumns(bars), rev: 0 };
      c.rev = ++_idSeq;
      _cols.set(bars, c);
    } else if (c.sig !== sig) {
      M.indColumnsTail(c.B, bars, 3);
      c.sig = sig;
      c.rev = ++_idSeq;
    }
    return c;
  }
  const _res = new WeakMap();
  // ctx: { tf, tfMs, shift }. Returns the indicator's series (null when there are no bars).
  function indCompute(study, bars, ctx) {
    if (!bars || !bars.length || !CAT[study.id]) return null;
    const c = indColumnsFor(bars);
    const key = barsId(bars) + ':' + c.rev + ':' + JSON.stringify(study.inputs) + ':' + ctx.tfMs + ':' + (ctx.shift || 0);
    const hit = _res.get(study);
    if (hit && hit.key === key) return hit.res;
    let res = null;
    try { res = CAT[study.id].compute({ B: c.B, tf: ctx.tf, tfMs: ctx.tfMs, shift: ctx.shift || 0 }, study.inputs); } catch (_) { res = null; }
    _res.set(study, { key, res });
    return res;
  }

  // ── this browser: Save as default, favourites ──
  function readJson(storage, key, d) { try { const v = JSON.parse(storage.getItem(key) || 'null'); return v == null ? d : v; } catch (_) { return d; } }
  function writeJson(storage, key, v) { try { storage.setItem(key, JSON.stringify(v)); return true; } catch (_) { return false; } }
  // A new copy of an indicator opens with the settings saved by "Save as default".
  function indStudyNew(id, storage) {
    const saved = storage ? readJson(storage, IND_DEFAULTS_KEY, {}) : {};
    const s = saved && isObj(saved[id]) ? indStudyClean(Object.assign({}, saved[id], { id })) : null;
    const out = s || indStudyFactory(id);
    out.hidden = false;
    return out;
  }
  function indSaveDefault(storage, study) {
    const all = readJson(storage, IND_DEFAULTS_KEY, {});
    const c = clone(study);
    delete c.uid; delete c.pane; delete c.hidden;
    all[study.id] = c;
    return writeJson(storage, IND_DEFAULTS_KEY, all);
  }
  function indFavorites(storage) {
    const a = storage ? readJson(storage, IND_FAV_KEY, []) : [];
    return Array.isArray(a) ? a.filter((id) => CAT[id]) : [];
  }
  function indToggleFavorite(storage, id) {
    const f = indFavorites(storage);
    const out = f.includes(id) ? f.filter((x) => x !== id) : f.concat([id]);
    writeJson(storage, IND_FAV_KEY, out);
    return out;
  }
  // Search: name, short name or keyword; every word must match somewhere.
  function indSearch(q) {
    const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return K.IND_LIST.slice();
    return K.IND_LIST.filter((d) => {
      const hay = (d.name + ' ' + d.short + ' ' + (d.keywords || []).join(' ')).toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }

  const API = {
    IND_DEFAULTS_KEY, IND_FAV_KEY, IND_MAIN_F, IND_COLLAPSED_H, IND_MIN_PANE, IND_MIN_MAIN, IND_PLOT_TYPES: PLOT_TYPES, IND_VIS,
    IND_CHART_V, indInputsClean, indStudyFactory, indStudyClean, indChartEmpty, indChartDefault, indChartClean, indChartCopy, indNextUid, indMigrateLegacy,
    indAddStudy, indRemoveStudy, indRemovePane, indRemoveAll, indMovePane, indTogglePane,
    indPaneLayout, indStackHeight, indDividerSnap, indDividerDrag, indPaneView, indPaneIsAuto, indPaneStretch, indPaneSlide, indPaneFit,
    indTfGroup, indVisibleOnTf, indStatusInputs, indStatusTitle, indFmt, indPlotOn, indFillOn, indPlotOffset, indValueAt, indColorAt, indPaneRange,
    indColumnsFor, indCompute, indStudyNew, indSaveDefault, indFavorites, indToggleFavorite, indSearch,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const k in API) root[k] = API[k]; }
})(typeof window !== 'undefined' ? window : null);
