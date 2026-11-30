// terminal/indicators/catalog.js — the indicators, each one TradingView's built-in
// script: the same inputs (labels, defaults, order, groups), plots, levels and fills
// (titles, default colours) and the same maths (math.js = Pine's ta.*).
//
// A definition:
//   id, name, short, pane (true = its own pane under the chart), format ('price' = the
//   chart's decimals | 'volume' | a fixed precision), keywords (search),
//   inputs:  [{ id, label, type: int|float|source|select|bool, def, min, max, options, status, inline }
//             | { group: 'TITLE' }]   status: false = not in the status line (Pine's display.data_window)
//   plots:   [{ id, title, color, colors?: [{ title, color }], width, type, style, visible, when(I), offset(I), status }]
//   bands:   [{ id, title, value, color, width, style }]           — Pine's hline
//   fills:   [{ id, title, a, b, color, color2?, gradient?, when(I) }]  a / b: 'p:<plot>' | 'b:<band>' | 'v:<number>'
//   compute(X, I) → { <plotId>: Float64Array, colors?: { <plotId>: Uint8Array }, pivots? }
// X: { B (bars as columns), tf, tfMs, shift (session start offset, ms) }.
//
// Loaded by trading.html as <script src="/terminal/indicators/catalog.js"> (globals) and
// by tests as require('../terminal/indicators/catalog.js').
(function (root) {
  const load = (p) => (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(p) : root;
  const M = load('./math.js');
  const NA = NaN, ok = Number.isFinite;
  const arr = (n) => new Float64Array(n).fill(NA);

  // Pine v5 colour constants (color.blue …) and TradingView's own plot colours.
  const C = {
    blue: '#2196F3', red: '#FF5252', green: '#4CAF50', yellow: '#FFEB3B', olive: '#808000', teal: '#00897B',
    gray: '#787B86', tvBlue: '#2962FF', tvOrange: '#FF6D00', purple: '#7E57C2',
  };
  const SRC = { type: 'source' };
  const len = (def, label, extra) => Object.assign({ id: 'length', label: label || 'Length', type: 'int', def, min: 1, max: 5000 }, extra || {});
  const offset = { id: 'offset', label: 'Offset', type: 'int', def: 0, min: -500, max: 500, status: false };
  const MA_OPTS = M.IND_MA_TYPES;
  const SMOOTH_OPTS = ['None', 'SMA', 'SMA + Bollinger Bands', 'EMA', 'SMMA (RMA)', 'WMA', 'VWMA'];
  const notNone = (I) => I.maType !== 'None';
  const isBB = (I) => I.maType === 'SMA + Bollinger Bands';
  // TradingView's "Smoothing" group (SMA, EMA, RSI, OBV): an MA of the line, optionally with bands.
  function smoothingInputs(def, lenDef, group) {
    return [
      { group: group || 'SMOOTHING' },
      { id: 'maType', label: 'Type', type: 'select', def, options: SMOOTH_OPTS, status: false },
      { id: 'maLength', label: 'Length', type: 'int', def: lenDef || 14, min: 1, max: 5000, status: false },
      { id: 'bbMult', label: 'BB StdDev', type: 'float', def: 2, min: 0.001, max: 50, step: 0.5, status: false, when: isBB },
    ];
  }
  function smoothingPlots(maTitle) {
    return [
      { id: 'sma', title: maTitle, color: C.yellow, when: notNone },
      { id: 'bbu', title: 'Upper Bollinger Band', color: C.green, when: isBB },
      { id: 'bbl', title: 'Lower Bollinger Band', color: C.green, when: isBB },
    ];
  }
  const smoothingFill = { id: 'bbfill', title: 'Bollinger Bands Background Fill', a: 'p:bbu', b: 'p:bbl', color: '#4CAF501A', when: isBB };
  function smoothing(x, I, v) {
    const n = x.length;
    if (I.maType === 'None') return { sma: arr(n), bbu: arr(n), bbl: arr(n) };
    const m = I.maType === 'SMA + Bollinger Bands' ? M.indSma(x, I.maLength) : M.indMa(x, I.maLength, I.maType, v);
    if (I.maType !== 'SMA + Bollinger Bands') return { sma: m, bbu: arr(n), bbl: arr(n) };
    const sd = M.indStdev(x, I.maLength), u = arr(n), l = arr(n);
    for (let i = 0; i < n; i++) if (ok(m[i]) && ok(sd[i])) { u[i] = m[i] + sd[i] * I.bbMult; l[i] = m[i] - sd[i] * I.bbMult; }
    return { sma: m, bbu: u, bbl: l };
  }
  const band = (id, title, value, extra) => Object.assign({ id, title, value, color: C.gray, width: 1, style: 'dashed' }, extra || {});
  const midBand = (title, value) => band('mid', title, value, { color: '#787B8680', style: 'dot' });
  const OSC_BG = '#2196F31A';   // color.rgb(33, 150, 243, 90)
  const PURPLE_BG = '#7E57C21A'; // color.rgb(126, 87, 194, 90)

  // ── session periods (VWAP anchors, pivots) ─────────────────────────────
  // A bar's period: its trading day / week / month / quarter / year. `shift` moves the
  // session start to midnight (forex days start 21:00 UTC = +3h; coins at 00:00 UTC).
  // Arithmetic for days and weeks (no Date per bar — VWAP and pivots ask for every bar);
  // months / quarters / years read the calendar once per day.
  const DAY = 86400000;
  const _ymd = new Map();
  function indPeriodKey(t, period, shift) {
    const day = Math.floor((t + (shift || 0)) / DAY);
    if (period === 'W') return day - ((day + 3) % 7);   // 1970-01-01 (day 0) was a Thursday: Monday-based weeks
    if (period !== 'M' && period !== 'Q' && period !== 'Y') return day;
    let ym = _ymd.get(day);
    if (ym === undefined) {
      if (_ymd.size > 20000) _ymd.clear();
      const d = new Date(day * DAY);
      ym = d.getUTCFullYear() * 100 + d.getUTCMonth();
      _ymd.set(day, ym);
    }
    const y = Math.floor(ym / 100), m = ym % 100;
    return period === 'M' ? ym : period === 'Q' ? y * 10 + Math.floor(m / 3) : y;
  }

  // ── pivots ─────────────────────────────────────────────────────────────
  const PIVOT_TYPES = ['Traditional', 'Fibonacci', 'Woodie', 'Classic', 'DM', 'Camarilla'];
  const PIVOT_LEVELS = ['P', 'R1', 'S1', 'R2', 'S2', 'R3', 'S3', 'R4', 'S4', 'R5', 'S5'];
  // { P, R1, S1, … } from the previous period's o h l c (+ this period's open for Woodie).
  function indPivotLevels(type, p, curOpen) {
    const H = p.h, L = p.l, Cl = p.c, O = p.o, R = H - L;
    const PP = (H + L + Cl) / 3;
    switch (type) {
      case 'Fibonacci':
        return { P: PP, R1: PP + 0.382 * R, S1: PP - 0.382 * R, R2: PP + 0.618 * R, S2: PP - 0.618 * R, R3: PP + R, S3: PP - R };
      case 'Woodie': {
        const P = (H + L + 2 * curOpen) / 4, R3 = H + 2 * (P - L), S3 = L - 2 * (H - P);
        return { P, R1: 2 * P - L, S1: 2 * P - H, R2: P + R, S2: P - R, R3, S3, R4: R3 + R, S4: S3 - R };
      }
      case 'Classic':
        return { P: PP, R1: 2 * PP - L, S1: 2 * PP - H, R2: PP + R, S2: PP - R, R3: PP + 2 * R, S3: PP - 2 * R, R4: PP + 3 * R, S4: PP - 3 * R };
      case 'DM': {
        const X = Cl === O ? H + L + 2 * Cl : Cl > O ? 2 * H + L + Cl : 2 * L + H + Cl;
        return { P: X / 4, R1: X / 2 - L, S1: X / 2 - H };
      }
      case 'Camarilla': {
        const k = 1.1 * R, R4 = Cl + k / 2, R3 = Cl + k / 4, S4 = Cl - k / 2, S3 = Cl - k / 4;
        return { P: PP, R1: Cl + k / 12, S1: Cl - k / 12, R2: Cl + k / 6, S2: Cl - k / 6, R3, S3, R4, S4,
          R5: R4 + 1.168 * (R4 - R3), S5: S4 - 1.168 * (S3 - S4) };
      }
      default:   // Traditional
        return { P: PP, R1: PP * 2 - L, S1: PP * 2 - H, R2: PP + R, S2: PP - R,
          R3: PP * 2 + (H - 2 * L), S3: PP * 2 - (2 * H - L), R4: PP * 3 + (H - 3 * L), S4: PP * 3 - (3 * H - L),
          R5: PP * 4 + (H - 4 * L), S5: PP * 4 - (4 * H - L) };
    }
  }
  // Auto: ≤ 15 minutes → daily pivots, under a day → weekly, a day → monthly, above → yearly.
  function indPivotPeriod(choice, tfMs) {
    const map = { Daily: 'D', Weekly: 'W', Monthly: 'M', Quarterly: 'Q', Yearly: 'Y' };
    if (map[choice]) return map[choice];
    if (tfMs <= 15 * 60000) return 'D';
    if (tfMs < DAY) return 'W';
    if (tfMs < 7 * DAY) return 'M';
    return 'Y';
  }

  // ── the definitions ────────────────────────────────────────────────────
  const DEFS = [
    // ── on the price chart ──
    // Volume (TradingView's built-in): columns at the bottom of the price chart, BEHIND the candles,
    // on their own scale (the tallest visible bar = `ownScale` of the price area's height). It
    // replaced the chart's built-in volume bars (2026-10-13) — same colours, so it looks as before.
    {
      id: 'volume', name: 'Volume', short: 'Volume', keywords: ['volume', 'vol'],
      format: 'volume', behind: true, ownScale: 0.2,
      inputs: [
        { id: 'maLength', label: 'MA Length', type: 'int', def: 20, min: 1, max: 5000, status: false },
        { id: 'prevClose', label: 'Color based on previous close', type: 'bool', def: false, status: false },
      ],
      plots: [
        { id: 'vol', title: 'Volume', type: 'columns', color: '#00C89640',
          colors: [{ title: 'Growing', color: '#00C89640' }, { title: 'Falling', color: '#F0454A40' }] },
        { id: 'ma', title: 'Volume MA', color: C.blue, visible: false },
      ],
      compute(X, I) {
        const B = X.B, n = B.n, vol = arr(n), col = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
          if (B.v[i] > 0) vol[i] = B.v[i];   // a bar with no volume draws nothing (as the old bars)
          const up = I.prevClose && i > 0 ? B.c[i] >= B.c[i - 1] : B.c[i] >= B.o[i];
          col[i] = up ? 0 : 1;
        }
        return { vol, ma: M.indSma(B.v, I.maLength), colors: { vol: col } };
      },
    },
    {
      id: 'sma', name: 'Moving Average Simple', short: 'SMA', keywords: ['ma', 'moving average', 'simple'],
      format: 'price',
      inputs: [len(9), Object.assign({ id: 'source', label: 'Source', def: 'close' }, SRC), offset].concat(smoothingInputs('None')),
      plots: [{ id: 'ma', title: 'MA', color: C.blue, offset: (I) => I.offset }].concat(smoothingPlots('SMA-based MA')),
      fills: [smoothingFill],
      compute(X, I) { const m = M.indSma(M.indSource(X.B, I.source), I.length); return Object.assign({ ma: m }, smoothing(m, I, X.B.v)); },
    },
    {
      id: 'ema', name: 'Moving Average Exponential', short: 'EMA', keywords: ['ma', 'moving average', 'exponential'],
      format: 'price',
      inputs: [len(9), Object.assign({ id: 'source', label: 'Source', def: 'close' }, SRC), offset].concat(smoothingInputs('None')),
      plots: [{ id: 'ma', title: 'EMA', color: C.blue, offset: (I) => I.offset }].concat(smoothingPlots('EMA-based MA')),
      fills: [smoothingFill],
      compute(X, I) { const m = M.indEma(M.indSource(X.B, I.source), I.length); return Object.assign({ ma: m }, smoothing(m, I, X.B.v)); },
    },
    {
      id: 'wma', name: 'Moving Average Weighted', short: 'WMA', keywords: ['ma', 'moving average', 'weighted'],
      format: 'price',
      inputs: [len(9), Object.assign({ id: 'source', label: 'Source', def: 'close' }, SRC), offset],
      plots: [{ id: 'ma', title: 'WMA', color: C.blue, offset: (I) => I.offset }],
      compute(X, I) { return { ma: M.indWma(M.indSource(X.B, I.source), I.length) }; },
    },
    {
      id: 'hma', name: 'Hull Moving Average', short: 'HMA', keywords: ['ma', 'moving average', 'hull'],
      format: 'price',
      inputs: [len(9), Object.assign({ id: 'source', label: 'Source', def: 'close' }, SRC)],
      plots: [{ id: 'hma', title: 'HMA', color: C.blue }],
      compute(X, I) { return { hma: M.indHma(M.indSource(X.B, I.source), I.length) }; },
    },
    {
      id: 'vwap', name: 'Volume Weighted Average Price', short: 'VWAP', keywords: ['vwap', 'volume weighted'],
      format: 'price',
      inputs: [
        { group: 'VWAP SETTINGS' },
        { id: 'hideDWM', label: 'Hide VWAP on 1D or Above', type: 'bool', def: false, status: false },
        { id: 'anchor', label: 'Anchor Period', type: 'select', def: 'Session', options: ['Session', 'Week', 'Month', 'Quarter', 'Year'] },
        Object.assign({ id: 'source', label: 'Source', def: 'hlc3', status: false }, SRC),
        { id: 'offset', label: 'Offset', type: 'int', def: 0, min: 0, max: 500, status: false },
        { group: 'BANDS SETTINGS' },
        { id: 'calcMode', label: 'Bands Calculation Mode', type: 'select', def: 'Standard Deviation', options: ['Standard Deviation', 'Percentage'], status: false },
        { id: 'showBand1', label: 'Bands Multiplier #1', type: 'bool', def: true, status: false, inline: 'mult1' },
        { id: 'mult1', type: 'float', def: 1, min: 0, max: 100, step: 0.5, status: false },
        { id: 'showBand2', label: 'Bands Multiplier #2', type: 'bool', def: false, status: false, inline: 'mult2' },
        { id: 'mult2', type: 'float', def: 2, min: 0, max: 100, step: 0.5, status: false },
        { id: 'showBand3', label: 'Bands Multiplier #3', type: 'bool', def: false, status: false, inline: 'mult3' },
        { id: 'mult3', type: 'float', def: 3, min: 0, max: 100, step: 0.5, status: false },
      ],
      plots: [
        { id: 'vwap', title: 'VWAP', color: C.tvBlue, offset: (I) => I.offset },
        { id: 'u1', title: 'Upper Band #1', color: C.green, offset: (I) => I.offset, when: (I) => I.showBand1 },
        { id: 'l1', title: 'Lower Band #1', color: C.green, offset: (I) => I.offset, when: (I) => I.showBand1 },
        { id: 'u2', title: 'Upper Band #2', color: C.olive, offset: (I) => I.offset, when: (I) => I.showBand2 },
        { id: 'l2', title: 'Lower Band #2', color: C.olive, offset: (I) => I.offset, when: (I) => I.showBand2 },
        { id: 'u3', title: 'Upper Band #3', color: C.teal, offset: (I) => I.offset, when: (I) => I.showBand3 },
        { id: 'l3', title: 'Lower Band #3', color: C.teal, offset: (I) => I.offset, when: (I) => I.showBand3 },
      ],
      fills: [
        { id: 'f1', title: 'Bands Fill #1', a: 'p:u1', b: 'p:l1', color: '#4CAF500D', when: (I) => I.showBand1 },
        { id: 'f2', title: 'Bands Fill #2', a: 'p:u2', b: 'p:l2', color: '#8080000D', when: (I) => I.showBand2 },
        { id: 'f3', title: 'Bands Fill #3', a: 'p:u3', b: 'p:l3', color: '#00897B0D', when: (I) => I.showBand3 },
      ],
      compute(X, I) {
        const B = X.B, n = B.n, src = M.indSource(B, I.source);
        const out = { vwap: arr(n), u1: arr(n), l1: arr(n), u2: arr(n), l2: arr(n), u3: arr(n), l3: arr(n) };
        if (I.hideDWM && X.tfMs >= DAY) return out;
        const per = { Session: 'D', Week: 'W', Month: 'M', Quarter: 'Q', Year: 'Y' }[I.anchor] || 'D';
        let key = null, sv = 0, sw = 0, s2 = 0;
        for (let i = 0; i < n; i++) {
          const k = indPeriodKey(B.t[i], per, X.shift);
          if (k !== key) { key = k; sv = 0; sw = 0; s2 = 0; }
          const v = B.v[i], s = src[i];
          sv += s * v; sw += v; s2 += s * s * v;
          if (!(sw > 0)) continue;
          const vw = sv / sw, sd = Math.sqrt(Math.max(0, s2 / sw - vw * vw));
          const basis = I.calcMode === 'Percentage' ? vw * 0.01 : sd;
          out.vwap[i] = vw;
          out.u1[i] = vw + basis * I.mult1; out.l1[i] = vw - basis * I.mult1;
          out.u2[i] = vw + basis * I.mult2; out.l2[i] = vw - basis * I.mult2;
          out.u3[i] = vw + basis * I.mult3; out.l3[i] = vw - basis * I.mult3;
        }
        return out;
      },
    },
    {
      id: 'bb', name: 'Bollinger Bands', short: 'BB', keywords: ['bollinger', 'bands'],
      format: 'price',
      inputs: [
        len(20),
        { id: 'maType', label: 'Basis MA Type', type: 'select', def: 'SMA', options: MA_OPTS },
        Object.assign({ id: 'source', label: 'Source', def: 'close' }, SRC),
        { id: 'mult', label: 'StdDev', type: 'float', def: 2, min: 0.001, max: 50, step: 0.1 },
        offset,
      ],
      plots: [
        { id: 'basis', title: 'Basis', color: C.tvBlue, offset: (I) => I.offset },
        { id: 'upper', title: 'Upper', color: '#F23645', offset: (I) => I.offset },
        { id: 'lower', title: 'Lower', color: '#089981', offset: (I) => I.offset },
      ],
      fills: [{ id: 'bg', title: 'Background', a: 'p:upper', b: 'p:lower', color: '#2196F30D' }],
      compute(X, I) {
        const src = M.indSource(X.B, I.source), basis = M.indMa(src, I.length, I.maType, X.B.v), sd = M.indStdev(src, I.length);
        const n = src.length, upper = arr(n), lower = arr(n);
        for (let i = 0; i < n; i++) if (ok(basis[i]) && ok(sd[i])) { upper[i] = basis[i] + I.mult * sd[i]; lower[i] = basis[i] - I.mult * sd[i]; }
        return { basis, upper, lower };
      },
    },
    {
      id: 'kc', name: 'Keltner Channels', short: 'KC', keywords: ['keltner', 'channel'],
      format: 'price',
      inputs: [
        len(20),
        { id: 'mult', label: 'Multiplier', type: 'float', def: 2, min: 0.001, max: 100, step: 0.1 },
        Object.assign({ id: 'source', label: 'Source', def: 'close' }, SRC),
        { id: 'useEma', label: 'Use Exponential MA', type: 'bool', def: true, status: false },
        { id: 'bandsStyle', label: 'Bands Style', type: 'select', def: 'Average True Range', options: ['Average True Range', 'True Range', 'Range'], status: false },
        { id: 'atrLength', label: 'ATR Length', type: 'int', def: 10, min: 1, max: 5000, status: false },
      ],
      plots: [
        { id: 'upper', title: 'Upper', color: C.tvBlue },
        { id: 'basis', title: 'Basis', color: C.tvBlue },
        { id: 'lower', title: 'Lower', color: C.tvBlue },
      ],
      fills: [{ id: 'bg', title: 'Background', a: 'p:upper', b: 'p:lower', color: '#2196F30D' }],
      compute(X, I) {
        const B = X.B, src = M.indSource(B, I.source), n = B.n;
        const basis = I.useEma ? M.indEma(src, I.length) : M.indSma(src, I.length);
        let range;
        if (I.bandsStyle === 'True Range') range = M.indTr(B, true);
        else if (I.bandsStyle === 'Range') { const hl = new Float64Array(n); for (let i = 0; i < n; i++) hl[i] = B.h[i] - B.l[i]; range = M.indRma(hl, I.length); }
        else range = M.indAtr(B, I.atrLength);
        const upper = arr(n), lower = arr(n);
        for (let i = 0; i < n; i++) if (ok(basis[i]) && ok(range[i])) { upper[i] = basis[i] + range[i] * I.mult; lower[i] = basis[i] - range[i] * I.mult; }
        return { upper, basis, lower };
      },
    },
    {
      id: 'dc', name: 'Donchian Channels', short: 'DC', keywords: ['donchian', 'channel'],
      format: 'price',
      inputs: [len(20), { id: 'offset', label: 'Offset', type: 'int', def: 0, min: -500, max: 500 }],
      plots: [
        { id: 'basis', title: 'Basis', color: C.tvOrange, offset: (I) => I.offset },
        { id: 'upper', title: 'Upper', color: C.tvBlue, offset: (I) => I.offset },
        { id: 'lower', title: 'Lower', color: C.tvBlue, offset: (I) => I.offset },
      ],
      fills: [{ id: 'bg', title: 'Background', a: 'p:upper', b: 'p:lower', color: '#2196F30D' }],
      compute(X, I) {
        const upper = M.indHighest(X.B.h, I.length), lower = M.indLowest(X.B.l, I.length), n = X.B.n, basis = arr(n);
        for (let i = 0; i < n; i++) if (ok(upper[i]) && ok(lower[i])) basis[i] = (upper[i] + lower[i]) / 2;
        return { basis, upper, lower };
      },
    },
    {
      id: 'ichimoku', name: 'Ichimoku Cloud', short: 'Ichimoku', keywords: ['ichimoku', 'cloud', 'kumo'],
      format: 'price',
      inputs: [
        { id: 'conv', label: 'Conversion Line Length', type: 'int', def: 9, min: 1, max: 5000 },
        { id: 'base', label: 'Base Line Length', type: 'int', def: 26, min: 1, max: 5000 },
        { id: 'spanB', label: 'Leading Span B Length', type: 'int', def: 52, min: 1, max: 5000 },
        { id: 'disp', label: 'Lagging Span', type: 'int', def: 26, min: 1, max: 500 },
      ],
      plots: [
        { id: 'conv', title: 'Conversion Line', color: C.tvBlue },
        { id: 'base', title: 'Base Line', color: '#B71C1C' },
        { id: 'lag', title: 'Lagging Span', color: '#43A047', offset: (I) => -I.disp + 1 },
        { id: 'leadA', title: 'Leading Span A', color: '#A5D6A7', offset: (I) => I.disp - 1 },
        { id: 'leadB', title: 'Leading Span B', color: '#EF9A9A', offset: (I) => I.disp - 1 },
      ],
      fills: [{ id: 'cloud', title: 'Plots Background', a: 'p:leadA', b: 'p:leadB', color: '#43A0471A', color2: '#F443361A' }],
      compute(X, I) {
        const B = X.B, n = B.n;
        const don = (l) => { const hi = M.indHighest(B.h, l), lo = M.indLowest(B.l, l), o = arr(n); for (let i = 0; i < n; i++) if (ok(hi[i]) && ok(lo[i])) o[i] = (hi[i] + lo[i]) / 2; return o; };
        const conv = don(I.conv), base = don(I.base), leadB = don(I.spanB), leadA = arr(n);
        for (let i = 0; i < n; i++) if (ok(conv[i]) && ok(base[i])) leadA[i] = (conv[i] + base[i]) / 2;
        return { conv, base, lag: Float64Array.from(B.c), leadA, leadB };
      },
    },
    {
      id: 'sar', name: 'Parabolic SAR', short: 'SAR', keywords: ['parabolic', 'sar', 'stop and reverse'],
      format: 'price',
      inputs: [
        { id: 'start', label: 'Start', type: 'float', def: 0.02, min: 0, max: 10, step: 0.01 },
        { id: 'inc', label: 'Increment', type: 'float', def: 0.02, min: 0, max: 10, step: 0.01 },
        { id: 'max', label: 'Max Value', type: 'float', def: 0.2, min: 0, max: 10, step: 0.01 },
      ],
      plots: [{ id: 'sar', title: 'ParabolicSAR', color: C.tvBlue, type: 'cross' }],
      compute(X, I) { return { sar: M.indSar(X.B, I.start, I.inc, I.max) }; },
    },
    {
      id: 'supertrend', name: 'Supertrend', short: 'Supertrend', keywords: ['supertrend', 'trend'],
      format: 'price',
      inputs: [
        { id: 'atrLength', label: 'ATR Length', type: 'int', def: 10, min: 1, max: 5000 },
        { id: 'factor', label: 'Factor', type: 'float', def: 3, min: 0.01, max: 100, step: 0.01 },
      ],
      plots: [
        { id: 'mid', title: 'Body Middle', color: C.gray, visible: false, status: false },
        { id: 'up', title: 'Up Trend', color: C.green, type: 'linebr' },
        { id: 'down', title: 'Down Trend', color: C.red, type: 'linebr' },
      ],
      fills: [
        { id: 'upbg', title: 'Uptrend background', a: 'p:mid', b: 'p:up', color: '#4CAF501A' },
        { id: 'dnbg', title: 'Downtrend background', a: 'p:mid', b: 'p:down', color: '#FF52521A' },
      ],
      compute(X, I) {
        const B = X.B, n = B.n, s = M.indSupertrend(B, I.factor, I.atrLength), mid = arr(n), up = arr(n), down = arr(n);
        for (let i = 1; i < n; i++) {
          mid[i] = (B.o[i] + B.c[i]) / 2;
          if (!ok(s.st[i])) continue;
          if (s.dir[i] < 0) up[i] = s.st[i]; else down[i] = s.st[i];
        }
        return { mid, up, down };
      },
    },
    {
      id: 'pivots', name: 'Pivot Points Standard', short: 'Pivots', keywords: ['pivot', 'pivots', 'support', 'resistance'],
      format: 'price', kind: 'pivots',
      inputs: [
        { id: 'type', label: 'Type', type: 'select', def: 'Traditional', options: PIVOT_TYPES },
        { id: 'tf', label: 'Pivots Timeframe', type: 'select', def: 'Auto', options: ['Auto', 'Daily', 'Weekly', 'Monthly', 'Quarterly', 'Yearly'] },
        { id: 'back', label: 'Number of Pivots Back', type: 'int', def: 15, min: 1, max: 5000, status: false },
      ],
      // One style row per level pair, as TradingView: P, S1/R1 … S5/R5.
      plots: [
        { id: 'P', title: 'P', color: '#FB8C00' },
        { id: 'L1', title: 'S1/R1', color: '#FB8C00' },
        { id: 'L2', title: 'S2/R2', color: '#FB8C00' },
        { id: 'L3', title: 'S3/R3', color: '#FB8C00' },
        { id: 'L4', title: 'S4/R4', color: '#FB8C00' },
        { id: 'L5', title: 'S5/R5', color: '#FB8C00' },
      ],
      options: [
        { id: 'showLabels', label: 'Show labels', type: 'bool', def: true },
        { id: 'showPrices', label: 'Show prices', type: 'bool', def: true },
        { id: 'labelsPos', label: 'Labels position', type: 'select', def: 'Left', options: ['Left', 'Right'] },
      ],
      compute(X, I) {
        const B = X.B, n = B.n, per = indPivotPeriod(I.tf, X.tfMs), periods = [];
        let cur = null;
        for (let i = 0; i < n; i++) {
          const k = indPeriodKey(B.t[i], per, X.shift);
          if (!cur || cur.k !== k) { cur = { k, s: i, e: i, o: B.o[i], h: B.h[i], l: B.l[i], c: B.c[i] }; periods.push(cur); }
          else { cur.e = i; if (B.h[i] > cur.h) cur.h = B.h[i]; if (B.l[i] < cur.l) cur.l = B.l[i]; cur.c = B.c[i]; }
        }
        const out = [];
        // The latest period runs on to its end: as many bars as a full period usually holds.
        let full = 0, cnt = 0;
        for (let p = 1; p < periods.length - 1; p++) { full += periods[p].e - periods[p].s + 1; cnt++; }
        const typical = cnt ? Math.round(full / cnt) : 0;
        for (let p = Math.max(1, periods.length - I.back); p < periods.length; p++) {
          const pr = periods[p - 1], cu = periods[p];
          const last = p === periods.length - 1;
          out.push({ from: cu.s, to: last ? Math.max(cu.e, cu.s + typical - 1) : cu.e, levels: indPivotLevels(I.type, pr, cu.o) });
        }
        return { pivots: out };
      },
    },

    // ── in their own pane ──
    {
      id: 'rsi', name: 'Relative Strength Index', short: 'RSI', pane: true, keywords: ['rsi', 'relative strength', 'oscillator'],
      format: 2,
      inputs: [
        { group: 'RSI SETTINGS' },
        len(14, 'RSI Length'),
        Object.assign({ id: 'source', label: 'Source', def: 'close' }, SRC),
      ].concat(smoothingInputs('SMA', 14, 'SMOOTHING')),
      plots: [{ id: 'rsi', title: 'RSI', color: C.purple }].concat(smoothingPlots('RSI-based MA')),
      bands: [band('upper', 'RSI Upper Band', 70), midBand('RSI Middle Band', 50), band('lower', 'RSI Lower Band', 30)],
      fills: [
        { id: 'bg', title: 'RSI Background Fill', a: 'b:upper', b: 'b:lower', color: PURPLE_BG },
        { id: 'ob', title: 'Overbought Gradient Fill', a: 'p:rsi', b: 'v:50', gradient: { top: 100, bottom: 70, topColor: '#4CAF50', bottomColor: '#4CAF5000' } },
        { id: 'os', title: 'Oversold Gradient Fill', a: 'p:rsi', b: 'v:50', gradient: { top: 30, bottom: 0, topColor: '#FF525200', bottomColor: '#FF5252' } },
        smoothingFill,
      ],
      compute(X, I) { const r = M.indRsi(M.indSource(X.B, I.source), I.length); return Object.assign({ rsi: r }, smoothing(r, I, X.B.v)); },
    },
    {
      id: 'macd', name: 'Moving Average Convergence Divergence', short: 'MACD', pane: true, keywords: ['macd', 'convergence', 'divergence'],
      format: 'price',
      inputs: [
        { id: 'fast', label: 'Fast Length', type: 'int', def: 12, min: 1, max: 5000 },
        { id: 'slow', label: 'Slow Length', type: 'int', def: 26, min: 1, max: 5000 },
        Object.assign({ id: 'source', label: 'Source', def: 'close' }, SRC),
        { id: 'signal', label: 'Signal Smoothing', type: 'int', def: 9, min: 1, max: 50, status: false },
        { id: 'oscType', label: 'Oscillator MA Type', type: 'select', def: 'EMA', options: ['SMA', 'EMA'], status: false },
        { id: 'sigType', label: 'Signal Line MA Type', type: 'select', def: 'EMA', options: ['SMA', 'EMA'], status: false },
      ],
      plots: [
        { id: 'hist', title: 'Histogram', type: 'columns', color: '#26A69A',
          colors: [{ title: 'Grow above', color: '#26A69A' }, { title: 'Fall above', color: '#B2DFDB' }, { title: 'Grow below', color: '#FFCDD2' }, { title: 'Fall below', color: '#FF5252' }] },
        { id: 'macd', title: 'MACD', color: C.tvBlue },
        { id: 'signal', title: 'Signal', color: C.tvOrange },
      ],
      bands: [band('zero', 'Zero Line', 0, { color: '#787B8680', style: 'solid' })],
      compute(X, I) {
        const src = M.indSource(X.B, I.source), f = I.oscType === 'SMA' ? M.indSma : M.indEma;
        const a = f(src, I.fast), b = f(src, I.slow), n = src.length, macd = arr(n);
        for (let i = 0; i < n; i++) if (ok(a[i]) && ok(b[i])) macd[i] = a[i] - b[i];
        const signal = (I.sigType === 'SMA' ? M.indSma : M.indEma)(macd, I.signal), hist = arr(n), col = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
          if (!ok(macd[i]) || !ok(signal[i])) continue;
          hist[i] = macd[i] - signal[i];
          const grows = i > 0 && ok(hist[i - 1]) && hist[i - 1] < hist[i];
          col[i] = hist[i] >= 0 ? (grows ? 0 : 1) : (grows ? 2 : 3);
        }
        return { hist, macd, signal, colors: { hist: col } };
      },
    },
    {
      id: 'stoch', name: 'Stochastic', short: 'Stoch', pane: true, keywords: ['stochastic', 'stoch', 'oscillator'],
      format: 2,
      inputs: [
        { id: 'periodK', label: '%K Length', type: 'int', def: 14, min: 1, max: 5000 },
        { id: 'smoothK', label: '%K Smoothing', type: 'int', def: 1, min: 1, max: 5000 },
        { id: 'periodD', label: '%D Smoothing', type: 'int', def: 3, min: 1, max: 5000 },
      ],
      plots: [{ id: 'k', title: '%K', color: C.tvBlue }, { id: 'd', title: '%D', color: C.tvOrange }],
      bands: [band('upper', 'Upper Band', 80), midBand('Middle Band', 50), band('lower', 'Lower Band', 20)],
      fills: [{ id: 'bg', title: 'Background', a: 'b:upper', b: 'b:lower', color: OSC_BG }],
      compute(X, I) {
        const B = X.B, k = M.indSma(M.indStoch(B.c, B.h, B.l, I.periodK), I.smoothK);
        return { k, d: M.indSma(k, I.periodD) };
      },
    },
    {
      id: 'stochrsi', name: 'Stochastic RSI', short: 'Stoch RSI', pane: true, keywords: ['stochastic', 'rsi', 'stoch rsi'],
      format: 2,
      inputs: [
        { id: 'smoothK', label: 'K', type: 'int', def: 3, min: 1, max: 5000 },
        { id: 'smoothD', label: 'D', type: 'int', def: 3, min: 1, max: 5000 },
        { id: 'lengthRSI', label: 'RSI Length', type: 'int', def: 14, min: 1, max: 5000 },
        { id: 'lengthStoch', label: 'Stochastic Length', type: 'int', def: 14, min: 1, max: 5000 },
        Object.assign({ id: 'source', label: 'RSI Source', def: 'close' }, SRC),
      ],
      plots: [{ id: 'k', title: 'K', color: C.tvBlue }, { id: 'd', title: 'D', color: C.tvOrange }],
      bands: [band('upper', 'Upper Band', 80), midBand('Middle Band', 50), band('lower', 'Lower Band', 20)],
      fills: [{ id: 'bg', title: 'Background', a: 'b:upper', b: 'b:lower', color: OSC_BG }],
      compute(X, I) {
        const r = M.indRsi(M.indSource(X.B, I.source), I.lengthRSI), k = M.indSma(M.indStoch(r, r, r, I.lengthStoch), I.smoothK);
        return { k, d: M.indSma(k, I.smoothD) };
      },
    },
    {
      id: 'atr', name: 'Average True Range', short: 'ATR', pane: true, keywords: ['atr', 'average true range', 'volatility'],
      format: 'price',
      inputs: [len(14), { id: 'smoothing', label: 'Smoothing', type: 'select', def: 'RMA', options: ['RMA', 'SMA', 'EMA', 'WMA'] }],
      plots: [{ id: 'atr', title: 'ATR', color: '#B71C1C' }],
      compute(X, I) { return { atr: M.indMa(M.indTr(X.B, true), I.length, I.smoothing === 'RMA' ? 'SMMA (RMA)' : I.smoothing) }; },
    },
    {
      id: 'adx', name: 'Average Directional Index', short: 'ADX', pane: true, keywords: ['adx', 'directional', 'trend strength'],
      format: 2,
      inputs: [
        { id: 'adxLen', label: 'ADX Smoothing', type: 'int', def: 14, min: 1, max: 5000 },
        { id: 'diLen', label: 'DI Length', type: 'int', def: 14, min: 1, max: 5000 },
      ],
      plots: [{ id: 'adx', title: 'ADX', color: C.red }],
      compute(X, I) { return { adx: dmi(X.B, I.diLen, I.adxLen).adx }; },
    },
    {
      id: 'dmi', name: 'Directional Movement Index', short: 'DMI', pane: true, keywords: ['dmi', 'directional movement', 'adx', 'di'],
      format: 4,
      inputs: [
        { id: 'adxLen', label: 'ADX Smoothing', type: 'int', def: 14, min: 1, max: 50 },
        { id: 'diLen', label: 'DI Length', type: 'int', def: 14, min: 1, max: 5000 },
      ],
      plots: [{ id: 'adx', title: 'ADX', color: '#F50057' }, { id: 'plus', title: '+DI', color: C.tvBlue }, { id: 'minus', title: '-DI', color: C.tvOrange }],
      compute(X, I) { return dmi(X.B, I.diLen, I.adxLen); },
    },
    {
      id: 'cci', name: 'Commodity Channel Index', short: 'CCI', pane: true, keywords: ['cci', 'commodity channel'],
      format: 2,
      inputs: [
        len(20),
        Object.assign({ id: 'source', label: 'Source', def: 'hlc3' }, SRC),
        { group: 'SMOOTHING' },
        { id: 'maType', label: 'Method', type: 'select', def: 'SMA', options: MA_OPTS, status: false },
        { id: 'maLength', label: 'Length', type: 'int', def: 5, min: 1, max: 5000, status: false },
      ],
      plots: [{ id: 'cci', title: 'CCI', color: C.tvBlue }, { id: 'ma', title: 'Smoothing Line', color: '#F37F20', visible: false }],
      bands: [band('upper', 'Upper Band', 100), band('mid', 'Middle Band', 0, { color: '#787B8680', style: 'solid' }), band('lower', 'Lower Band', -100)],
      fills: [{ id: 'bg', title: 'Background', a: 'b:upper', b: 'b:lower', color: OSC_BG }],
      compute(X, I) {
        const src = M.indSource(X.B, I.source), m = M.indSma(src, I.length), d = M.indDev(src, I.length), n = src.length, cci = arr(n);
        for (let i = 0; i < n; i++) if (ok(m[i]) && ok(d[i]) && d[i] !== 0) cci[i] = (src[i] - m[i]) / (0.015 * d[i]);
        return { cci, ma: M.indMa(cci, I.maLength, I.maType, X.B.v) };
      },
    },
    {
      id: 'willr', name: 'Williams Percent Range', short: 'Williams %R', pane: true, keywords: ['williams', '%r', 'percent range'],
      format: 2,
      inputs: [len(14), Object.assign({ id: 'source', label: 'Source', def: 'close' }, SRC)],
      plots: [{ id: 'r', title: '%R', color: C.purple }],
      bands: [band('upper', 'Upper Band', -20), band('mid', 'Middle Level', -50, { style: 'dot' }), band('lower', 'Lower Band', -80)],
      fills: [
        { id: 'bg', title: 'Background', a: 'b:upper', b: 'b:lower', color: PURPLE_BG },
        { id: 'ob', title: 'Overbought Gradient Fill', a: 'p:r', b: 'v:-50', gradient: { top: 0, bottom: -20, topColor: '#4CAF50', bottomColor: '#4CAF5000' } },
        { id: 'os', title: 'Oversold Gradient Fill', a: 'p:r', b: 'v:-50', gradient: { top: -80, bottom: -100, topColor: '#FF525200', bottomColor: '#FF5252' } },
      ],
      compute(X, I) {
        const B = X.B, hi = M.indHighest(B.h, I.length), lo = M.indLowest(B.l, I.length), src = M.indSource(B, I.source), n = B.n, r = arr(n);
        for (let i = 0; i < n; i++) { const d = hi[i] - lo[i]; if (ok(d) && d !== 0) r[i] = 100 * (src[i] - hi[i]) / d; }
        return { r };
      },
    },
    {
      id: 'mom', name: 'Momentum', short: 'Mom', pane: true, keywords: ['momentum', 'mom'],
      format: 'price',
      inputs: [len(10), Object.assign({ id: 'source', label: 'Source', def: 'close' }, SRC)],
      plots: [{ id: 'mom', title: 'MOM', color: C.tvBlue }],
      compute(X, I) { return { mom: M.indChange(M.indSource(X.B, I.source), Math.max(1, I.length | 0)) }; },
    },
    {
      id: 'roc', name: 'Rate Of Change', short: 'ROC', pane: true, keywords: ['roc', 'rate of change'],
      format: 2,
      inputs: [len(9), Object.assign({ id: 'source', label: 'Source', def: 'close' }, SRC)],
      plots: [{ id: 'roc', title: 'ROC', color: C.tvBlue }],
      bands: [band('zero', 'Zero Line', 0, { style: 'solid' })],
      compute(X, I) {
        const src = M.indSource(X.B, I.source), L = Math.max(1, I.length | 0), n = src.length, roc = arr(n);
        for (let i = L; i < n; i++) if (src[i - L]) roc[i] = 100 * (src[i] - src[i - L]) / src[i - L];
        return { roc };
      },
    },
    {
      id: 'ao', name: 'Awesome Oscillator', short: 'AO', pane: true, keywords: ['awesome', 'oscillator', 'ao'],
      format: 'price',
      inputs: [],
      plots: [{ id: 'ao', title: 'Plot', type: 'columns', color: '#009688', colors: [{ title: 'Growing', color: '#009688' }, { title: 'Falling', color: '#F44336' }] }],
      compute(X) {
        const hl2 = M.indSource(X.B, 'hl2'), a = M.indSma(hl2, 5), b = M.indSma(hl2, 34), n = hl2.length, ao = arr(n), col = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
          if (!ok(a[i]) || !ok(b[i])) continue;
          ao[i] = a[i] - b[i];
          // Pine: diff <= 0 ? red : green — the first bar's diff is na, and na <= 0 is false → green.
          col[i] = (i > 0 && ok(ao[i - 1]) && ao[i] - ao[i - 1] <= 0) ? 1 : 0;
        }
        return { ao, colors: { ao: col } };
      },
    },
    {
      id: 'obv', name: 'On Balance Volume', short: 'OBV', pane: true, keywords: ['obv', 'on balance volume', 'volume'],
      format: 'volume',
      inputs: smoothingInputs('None', 14, 'SMOOTHING'),
      plots: [{ id: 'obv', title: 'OnBalanceVolume', color: C.tvBlue }].concat(smoothingPlots('OBV-based MA')),
      fills: [smoothingFill],
      compute(X, I) {
        const B = X.B, n = B.n, step = arr(n);
        for (let i = 1; i < n; i++) step[i] = Math.sign(B.c[i] - B.c[i - 1]) * B.v[i];
        const obv = M.indCum(step);
        return Object.assign({ obv }, smoothing(obv, I, B.v));
      },
    },
    {
      id: 'mfi', name: 'Money Flow Index', short: 'MFI', pane: true, keywords: ['mfi', 'money flow'],
      format: 2,
      inputs: [len(14, 'Length', { max: 2000 })],
      plots: [{ id: 'mf', title: 'MF', color: C.purple }],
      bands: [band('upper', 'Overbought', 80), midBand('Middle Band', 50), band('lower', 'Oversold', 20)],
      fills: [{ id: 'bg', title: 'Background', a: 'b:upper', b: 'b:lower', color: PURPLE_BG }],
      compute(X, I) {
        const B = X.B, n = B.n, src = M.indSource(B, 'hlc3'), up = new Float64Array(n), dn = new Float64Array(n);
        for (let i = 0; i < n; i++) {
          const ch = i > 0 ? src[i] - src[i - 1] : NA;
          up[i] = B.v[i] * (ch <= 0 ? 0 : src[i]);
          dn[i] = B.v[i] * (ch >= 0 ? 0 : src[i]);
        }
        const U = M.indSum(up, I.length), D = M.indSum(dn, I.length), mf = arr(n);
        for (let i = 0; i < n; i++) if (ok(U[i]) && ok(D[i])) mf[i] = D[i] === 0 ? 100 : 100 - 100 / (1 + U[i] / D[i]);
        return { mf };
      },
    },
  ];

  // DMI / ADX — TradingView's built-in script.
  function dmi(B, diLen, adxLen) {
    const n = B.n, up = M.indChange(B.h), down = M.indChange(B.l), pdm = new Float64Array(n).fill(NA), mdm = new Float64Array(n).fill(NA);
    for (let i = 1; i < n; i++) {
      const u = up[i], d = -down[i];
      pdm[i] = (u > d && u > 0) ? u : 0;
      mdm[i] = (d > u && d > 0) ? d : 0;
    }
    const trur = M.indRma(M.indTr(B, false), diLen), p = M.indRma(pdm, diLen), m = M.indRma(mdm, diLen);
    const plus = arr(n), minus = arr(n), dx = arr(n);
    let lp = NA, lm = NA;   // fixnan: carry the last good value over a 0 / 0
    for (let i = 0; i < n; i++) {
      if (ok(trur[i]) && trur[i] !== 0) { if (ok(p[i])) lp = 100 * p[i] / trur[i]; if (ok(m[i])) lm = 100 * m[i] / trur[i]; }
      if (!ok(trur[i])) continue;
      plus[i] = lp; minus[i] = lm;
      const s = lp + lm;
      if (ok(s)) dx[i] = Math.abs(lp - lm) / (s === 0 ? 1 : s);
    }
    const a = M.indRma(dx, adxLen), adx = arr(n);
    for (let i = 0; i < n; i++) if (ok(a[i])) adx[i] = 100 * a[i];
    return { adx, plus, minus };
  }

  const IND_CATALOG = {};
  for (const d of DEFS) {
    d.inputs = d.inputs || []; d.plots = d.plots || []; d.bands = d.bands || []; d.fills = d.fills || []; d.options = d.options || [];
    d.pane = !!d.pane;
    IND_CATALOG[d.id] = d;
  }
  // A–Z by name, as TradingView's list.
  const IND_LIST = DEFS.slice().sort((a, b) => a.name.localeCompare(b.name));
  // TradingView's Source choices (the menu shows the words; the status line the ids).
  const IND_SOURCE_LABELS = [['open', 'Open'], ['high', 'High'], ['low', 'Low'], ['close', 'Close'], ['hl2', '(H + L)/2'],
    ['hlc3', '(H + L + C)/3'], ['ohlc4', '(O + H + L + C)/4'], ['hlcc4', '(H + L + C + C)/4']];

  const API = { IND_CATALOG, IND_LIST, IND_SOURCE_LABELS, IND_PIVOT_LEVELS: PIVOT_LEVELS, indPeriodKey, indPivotLevels, indPivotPeriod };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const k in API) root[k] = API[k]; }
})(typeof window !== 'undefined' ? window : null);
