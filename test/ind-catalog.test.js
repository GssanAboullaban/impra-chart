// trading-views/ind-catalog.test.js — the 26 TradingView built-ins (terminal/indicators/catalog.js):
// every definition is complete and consistent, and each computes the right numbers.
const assert = require('assert');
const M = require('../src/indicators/math.js');
const K = require('../src/indicators/catalog.js');

const close = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= (eps || 1e-9), (msg || '') + ' ' + a + ' ≠ ' + b);
const ok = Number.isFinite;
const defaults = (d) => { const I = {}; for (const i of d.inputs) if (i.id) I[i.id] = i.def; return I; };

// ── the list ──
const ids = Object.keys(K.IND_CATALOG);
assert.strictEqual(ids.length, 27, '27 indicators (26 + Volume, 2026-10-13)');
const overlays = ['volume', 'sma', 'ema', 'wma', 'hma', 'vwap', 'bb', 'kc', 'dc', 'ichimoku', 'sar', 'supertrend', 'pivots'];
const panes = ['rsi', 'macd', 'stoch', 'stochrsi', 'atr', 'adx', 'dmi', 'cci', 'willr', 'mom', 'roc', 'ao', 'obv', 'mfi'];
assert.deepStrictEqual(ids.filter((i) => !K.IND_CATALOG[i].pane).sort(), overlays.slice().sort());
assert.deepStrictEqual(ids.filter((i) => K.IND_CATALOG[i].pane).sort(), panes.slice().sort());
assert.deepStrictEqual(K.IND_LIST.map((d) => d.name), K.IND_LIST.map((d) => d.name).slice().sort((a, b) => a.localeCompare(b)), 'A–Z');
assert.strictEqual(K.IND_CATALOG.rsi.name, 'Relative Strength Index'); assert.strictEqual(K.IND_CATALOG.rsi.short, 'RSI');

// ── every definition is complete ──
const COLOR = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
for (const d of K.IND_LIST) {
  const w = d.id + ': ';
  assert.ok(d.name && d.short && typeof d.compute === 'function', w + 'name / short / compute');
  assert.ok(d.format === 'price' || d.format === 'volume' || Number.isInteger(d.format), w + 'format');
  const inIds = d.inputs.filter((i) => i.id).map((i) => i.id);
  assert.strictEqual(new Set(inIds).size, inIds.length, w + 'input ids unique');
  for (const i of d.inputs) {
    if (i.group) continue;
    assert.ok(['int', 'float', 'source', 'select', 'bool'].includes(i.type), w + i.id + ' type');
    assert.ok(i.def !== undefined, w + i.id + ' default');
    if (i.type === 'select') assert.ok(i.options.includes(i.def), w + i.id + ' default is an option');
    if (i.type === 'source') assert.ok(M.IND_SOURCES.includes(i.def), w + i.id + ' source');
    if (i.inline) assert.ok(inIds.includes(i.inline), w + i.id + ' inline number exists');
    if (!i.label) assert.ok(d.inputs.some((o) => o.inline === i.id), w + i.id + ' an unlabelled input sits inline');
  }
  const pIds = d.plots.map((p) => p.id), bIds = d.bands.map((b) => b.id);
  assert.strictEqual(new Set(pIds).size, pIds.length, w + 'plot ids unique');
  for (const p of d.plots) {
    assert.ok(p.title && COLOR.test(p.color), w + p.id + ' title + colour');
    if (p.colors) for (const c of p.colors) assert.ok(c.title && COLOR.test(c.color), w + p.id + ' colours');
  }
  for (const b of d.bands) assert.ok(b.title && Number.isFinite(b.value) && COLOR.test(b.color), w + b.id);
  const ref = (r) => { const [k, v] = r.split(':'); return k === 'p' ? pIds.includes(v) : k === 'b' ? bIds.includes(v) : k === 'v' && Number.isFinite(+v); };
  for (const f of d.fills) {
    assert.ok(f.title && ref(f.a) && ref(f.b), w + f.id + ' fill ends exist');
    assert.ok(f.gradient || COLOR.test(f.color), w + f.id + ' colour');
  }
}

// ── synthetic bars: a sine wave on a trend, forex sessions (21:00 UTC), 600 × 15m ──
const T0 = Date.UTC(2026, 9, 5, 0, 0);
const rows = [];
for (let i = 0; i < 600; i++) {
  const mid = 1.1 + i * 0.00005 + Math.sin(i / 9) * 0.002, c = mid + Math.cos(i / 4) * 0.0004;
  rows.push({ t: T0 + i * 900000, o: mid, h: Math.max(mid, c) + 0.0003, l: Math.min(mid, c) - 0.0003, c, v: 50 + (i % 17) });
}
const X = { B: M.indColumns(rows), tf: '15m', tfMs: 900000, shift: 3 * 3600000 };

// every plot of every indicator: a full-length series, finite at the end
for (const d of K.IND_LIST) {
  const r = d.compute(X, defaults(d));
  if (d.kind === 'pivots') { assert.ok(Array.isArray(r.pivots) && r.pivots.length, 'pivots: periods'); continue; }
  for (const p of d.plots) {
    const s = r[p.id];
    assert.ok(s instanceof Float64Array && s.length === 600, d.id + '.' + p.id + ' length');
    const shown = !p.when || p.when(defaults(d));
    if (shown && !['up', 'down'].includes(p.id)) assert.ok(ok(s[599]), d.id + '.' + p.id + ' has a last value');
  }
  for (const id of Object.keys(r.colors || {})) assert.ok(d.plots.find((p) => p.id === id).colors, d.id + ' colours belong to a multi-colour plot');
}

// ── maths through the catalog ──
const ramp = []; for (let i = 0; i < 200; i++) ramp.push({ t: T0 + i * 60000, o: i, h: i + 0.5, l: i - 0.5, c: i, v: 1 });
const XR = { B: M.indColumns(ramp), tf: '1m', tfMs: 60000, shift: 0 };
{
  // MACD on a straight line: EMA lags (len − 1)/2, so MACD → (26 − 12)/2 = 7, signal → 7, histogram → 0
  const r = K.IND_CATALOG.macd.compute(XR, defaults(K.IND_CATALOG.macd));
  close(r.macd[199], 7, 1e-6); close(r.signal[199], 7, 1e-6); close(r.hist[199], 0, 1e-6);
  assert.ok(!ok(r.macd[24]) && ok(r.macd[25]), 'MACD starts with the slow EMA');
  assert.ok(!ok(r.signal[32]) && ok(r.signal[33]), 'signal = EMA(9) of MACD, seeded on its first 9 values');
  // SMA through the catalog = math.js; its smoothing off by default
  const s = K.IND_CATALOG.sma.compute(XR, defaults(K.IND_CATALOG.sma));
  close(s.ma[100], 96); assert.ok(!ok(s.sma[100]), 'Smoothing: None → no line');
  const s2 = K.IND_CATALOG.sma.compute(XR, Object.assign(defaults(K.IND_CATALOG.sma), { maType: 'SMA + Bollinger Bands' }));
  assert.ok(ok(s2.sma[100]) && s2.bbu[100] > s2.sma[100] && s2.bbl[100] < s2.sma[100], 'SMA + Bollinger Bands');
  // RSI: smoothing on (SMA 14) by default, as TradingView
  const rs = K.IND_CATALOG.rsi.compute(XR, defaults(K.IND_CATALOG.rsi));
  assert.strictEqual(rs.rsi[150], 100, 'a ramp only gains'); assert.strictEqual(rs.sma[150], 100);
  // BB on a flat series: the bands close on the basis
  const flat = ramp.map((b) => Object.assign({}, b, { o: 5, h: 5, l: 5, c: 5 }));
  const bb = K.IND_CATALOG.bb.compute({ B: M.indColumns(flat), tfMs: 60000 }, defaults(K.IND_CATALOG.bb));
  assert.strictEqual(bb.basis[50], 5); assert.strictEqual(bb.upper[50], 5); assert.strictEqual(bb.lower[50], 5);
  // Donchian / Ichimoku: mid of the highest high and lowest low
  const dc = K.IND_CATALOG.dc.compute(XR, defaults(K.IND_CATALOG.dc));
  close(dc.upper[100], 100.5); close(dc.lower[100], 80.5); close(dc.basis[100], 90.5);
  const ich = K.IND_CATALOG.ichimoku.compute(XR, defaults(K.IND_CATALOG.ichimoku));
  close(ich.conv[100], (100.5 + 91.5) / 2); close(ich.leadA[100], (ich.conv[100] + ich.base[100]) / 2);
  const P = K.IND_CATALOG.ichimoku.plots, I = defaults(K.IND_CATALOG.ichimoku);
  assert.strictEqual(P.find((p) => p.id === 'leadA').offset(I), 25, 'leading spans drawn 25 bars ahead');
  assert.strictEqual(P.find((p) => p.id === 'lag').offset(I), -25, 'lagging span 25 bars back');
  // DMI on a steady climb: +DI over −DI, ADX strong
  const dm = K.IND_CATALOG.dmi.compute(XR, defaults(K.IND_CATALOG.dmi));
  assert.ok(dm.plus[150] > dm.minus[150] && dm.adx[150] > 50, 'trend: +DI > −DI, ADX high');
  assert.deepStrictEqual(Array.from(K.IND_CATALOG.adx.compute(XR, defaults(K.IND_CATALOG.adx)).adx), Array.from(dm.adx), 'ADX = DMI\'s ADX');
  // Momentum / ROC
  close(K.IND_CATALOG.mom.compute(XR, defaults(K.IND_CATALOG.mom)).mom[50], 10);
  close(K.IND_CATALOG.roc.compute(XR, defaults(K.IND_CATALOG.roc)).roc[50], 100 * 9 / 41);
  // OBV: each up close adds the bar's volume
  close(K.IND_CATALOG.obv.compute(XR, defaults(K.IND_CATALOG.obv)).obv[10], 10);
  // MFI: only money flowing in → 100
  assert.strictEqual(K.IND_CATALOG.mfi.compute(XR, defaults(K.IND_CATALOG.mfi)).mf[100], 100);
  // Williams %R on a ramp: the close sits 0.5 under the highest high of 14 bars
  close(K.IND_CATALOG.willr.compute(XR, defaults(K.IND_CATALOG.willr)).r[100], 100 * (100 - 100.5) / (100.5 - 86.5));
  // AO colour: green while rising, the first bar green (Pine: na <= 0 is false)
  const ao = K.IND_CATALOG.ao.compute(XR, {});
  assert.strictEqual(ao.colors.ao[33], 0, 'first bar green');
  assert.strictEqual(ao.colors.ao[100], 1, 'a ramp\'s AO is flat: diff 0 <= 0 → red, as Pine');
  const aw = K.IND_CATALOG.ao.compute(X, {});
  for (let i = 40; i < 600; i++) assert.strictEqual(aw.colors.ao[i], aw.ao[i] - aw.ao[i - 1] <= 0 ? 1 : 0, 'AO colour at ' + i);
  // MACD colours: above zero and growing → index 0 ("Grow above")
  const wave = K.IND_CATALOG.macd.compute(X, defaults(K.IND_CATALOG.macd));
  const seen = new Set(); for (let i = 40; i < 600; i++) seen.add(wave.colors.hist[i]);
  assert.deepStrictEqual([...seen].sort(), [0, 1, 2, 3], 'all four histogram colours on a wave');
  for (let i = 40; i < 600; i++) {
    const h = wave.hist[i], g = wave.hist[i - 1] < h, c = wave.colors.hist[i];
    assert.strictEqual(c, h >= 0 ? (g ? 0 : 1) : (g ? 2 : 3), 'MACD colour at ' + i);
  }
}

// ── Volume: the chart's old bars as an indicator — behind the candles, own scale, same colours ──
{
  const v = K.IND_CATALOG.volume;
  assert.ok(v.behind && v.ownScale === 0.2 && !v.pane, 'behind the candles, a fifth of the price area');
  assert.deepStrictEqual(v.plots[0].colors.map((c) => c.color), ['#00C89640', '#F0454A40'], 'the old bars colours (25%)');
  assert.strictEqual(v.plots[1].visible, false, 'Volume MA off, as TradingView');
  const S = [{ t: 1, o: 1, h: 2, l: 0, c: 2, v: 10 }, { t: 2, o: 2, h: 3, l: 1, c: 1.5, v: 0 }, { t: 3, o: 1.5, h: 2, l: 1, c: 1.6, v: 30 }];
  const r = v.compute({ B: M.indColumns(S), tfMs: 60000 }, { maLength: 2, prevClose: false });
  assert.strictEqual(r.vol[0], 10); assert.ok(!ok(r.vol[1]), 'no volume → no column'); assert.strictEqual(r.vol[2], 30);
  assert.deepStrictEqual(Array.from(r.colors.vol), [0, 1, 0], 'up = close ≥ open');
  assert.strictEqual(r.ma[2], 15, 'MA over the raw volumes');
  const pc = v.compute({ B: M.indColumns(S), tfMs: 60000 }, { maLength: 2, prevClose: true });
  assert.deepStrictEqual(Array.from(pc.colors.vol), [0, 1, 0], 'Color based on previous close: 1.6 ≥ 1.5 → up');
  const ix = (id) => K.IND_LIST.findIndex((d) => d.id === id);
  assert.strictEqual(ix('volume') + 1, ix('vwap'), 'A–Z: Volume, then Volume Weighted Average Price');
}

// ── sessions: a forex day starts 21:00 UTC; coins at 00:00 UTC ──
{
  const k = (iso, p, s) => K.indPeriodKey(Date.parse(iso), p, s);
  const FX = 3 * 3600000;
  assert.strictEqual(k('2026-10-06T20:59:00Z', 'D', FX), k('2026-10-06T00:00:00Z', 'D', FX), 'before 21:00 = the same forex day');
  assert.notStrictEqual(k('2026-10-06T21:00:00Z', 'D', FX), k('2026-10-06T20:59:00Z', 'D', FX), '21:00 UTC opens the next one');
  assert.strictEqual(k('2026-10-06T21:00:00Z', 'D', 0), k('2026-10-06T23:59:00Z', 'D', 0), 'coins: the UTC day');
  assert.strictEqual(k('2026-10-04T21:00:00Z', 'W', FX), k('2026-10-09T20:00:00Z', 'W', FX), 'a forex week: Sunday 21:00 → Friday');
  assert.notStrictEqual(k('2026-10-04T20:00:00Z', 'W', FX), k('2026-10-04T21:00:00Z', 'W', FX));
  assert.strictEqual(k('2026-10-31T20:00:00Z', 'M', FX), k('2026-10-01T00:00:00Z', 'M', FX));
  assert.strictEqual(k('2026-11-15T00:00:00Z', 'Q', 0), k('2026-12-31T00:00:00Z', 'Q', 0));
}

// ── VWAP: restarts at each session; bands = ± stdev ──
{
  const S = [];
  const add = (iso, c, v) => S.push({ t: Date.parse(iso), o: c, h: c, l: c, c, v });
  add('2026-10-06T19:00:00Z', 10, 1); add('2026-10-06T20:00:00Z', 20, 3);   // one day
  add('2026-10-06T21:00:00Z', 50, 2); add('2026-10-06T22:00:00Z', 60, 2);   // the next (21:00 UTC)
  const v = K.IND_CATALOG.vwap.compute({ B: M.indColumns(S), tfMs: 3600000, shift: 3 * 3600000 }, defaults(K.IND_CATALOG.vwap));
  close(v.vwap[1], (10 + 60) / 4); close(v.vwap[2], 50, 1e-12, 'new session: starts over'); close(v.vwap[3], 55);
  close(v.u1[3], 60); close(v.l1[3], 50, 1e-12, '± one stdev (5)');
  const hidden = K.IND_CATALOG.vwap.compute({ B: M.indColumns(S), tfMs: 86400000, shift: 0 }, Object.assign(defaults(K.IND_CATALOG.vwap), { hideDWM: true }));
  assert.ok(!ok(hidden.vwap[3]), 'Hide VWAP on 1D or Above');
  const pct = K.IND_CATALOG.vwap.compute({ B: M.indColumns(S), tfMs: 3600000, shift: 3 * 3600000 }, Object.assign(defaults(K.IND_CATALOG.vwap), { calcMode: 'Percentage' }));
  close(pct.u1[3], 55 * 1.01, 1e-12, 'Percentage: multiplier 1 = 1%');
}

// ── pivots: the previous day's high / low / close ──
{
  const S = [];
  const add = (iso, o, h, l, c) => S.push({ t: Date.parse(iso), o, h, l, c, v: 1 });
  add('2026-10-05T22:00:00Z', 100, 110, 95, 105); add('2026-10-06T10:00:00Z', 105, 108, 90, 102);   // day 1: H 110 L 90 C 102
  add('2026-10-06T22:00:00Z', 101, 103, 99, 100); add('2026-10-07T05:00:00Z', 100, 104, 98, 103);   // day 2
  const d = K.IND_CATALOG.pivots, r = d.compute({ B: M.indColumns(S), tfMs: 900000, shift: 3 * 3600000 }, defaults(d));
  assert.strictEqual(r.pivots.length, 1, 'the first day has no previous day');
  const p = r.pivots[0], PP = (110 + 90 + 102) / 3;
  assert.strictEqual(p.from, 2);
  close(p.levels.P, PP); close(p.levels.R1, 2 * PP - 90); close(p.levels.S1, 2 * PP - 110);
  close(p.levels.R2, PP + 20); close(p.levels.S5, PP * 4 - (4 * 110 - 90));
  const fib = K.indPivotLevels('Fibonacci', { o: 100, h: 110, l: 90, c: 102 }, 101);
  close(fib.R1, PP + 0.382 * 20); assert.ok(!('R4' in fib), 'Fibonacci stops at R3');
  const cam = K.indPivotLevels('Camarilla', { o: 100, h: 110, l: 90, c: 102 }, 101);
  close(cam.R4, 102 + 1.1 * 20 / 2); close(cam.R5, cam.R4 + 1.168 * (cam.R4 - cam.R3));
  const wd = K.indPivotLevels('Woodie', { o: 100, h: 110, l: 90, c: 102 }, 101);
  close(wd.P, (110 + 90 + 2 * 101) / 4, 1e-12, 'Woodie uses this period\'s open');
  const dm = K.indPivotLevels('DM', { o: 100, h: 110, l: 90, c: 102 }, 101);
  close(dm.P, (2 * 110 + 90 + 102) / 4, 1e-12, 'DM: close above open');
  assert.strictEqual(K.indPivotPeriod('Auto', 900000), 'D'); assert.strictEqual(K.indPivotPeriod('Auto', 3600000), 'W');
  assert.strictEqual(K.indPivotPeriod('Auto', 86400000), 'M'); assert.strictEqual(K.indPivotPeriod('Auto', 604800000), 'Y');
  assert.strictEqual(K.indPivotPeriod('Weekly', 60000), 'W');
}

console.log('ind-catalog.test: all passed');
