// trading-views/ind-model.test.js — terminal/indicators/model.js: a study on a chart, cleaned,
// copied, migrated from the old five switches; panes (layout, divider, move, collapse, delete);
// visibility by timeframe; status-line text; formatting; the compute cache; Save as default;
// favourites; search.
const assert = require('assert');
const D = require('../src/indicators/model.js');
const K = require('../src/indicators/catalog.js');

const mem = () => { const m = {}; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };

// ── factory = TradingView's defaults ──
{
  const s = D.indStudyFactory('rsi');
  assert.deepStrictEqual(s.inputs, { length: 14, source: 'close', maType: 'SMA', maLength: 14, bbMult: 2 });
  assert.strictEqual(s.plots[0].color, '#7E57C2'); assert.strictEqual(s.plots.length, 4);
  assert.deepStrictEqual(s.bands.map((b) => b.value), [70, 50, 30]);
  assert.strictEqual(s.pane, '', 'a pane indicator gets its pane when added');
  assert.strictEqual(D.indStudyFactory('sma').pane, 'main');
  assert.deepStrictEqual(D.indStudyFactory('macd').plots[0].colors, ['#26A69A', '#B2DFDB', '#FFCDD2', '#FF5252']);
  assert.strictEqual(D.indStudyFactory('cci').plots[1].visible, false, 'CCI smoothing line off, as TradingView');
  assert.deepStrictEqual(D.indStudyFactory('pivots').options, { showLabels: true, showPrices: true, labelsPos: 'Left' });
  assert.strictEqual(D.indStudyFactory('nope'), null);
}

// ── clean: field by field ──
{
  const raw = { uid: 's9', id: 'rsi', pane: 'p2', inputs: { length: 14.7, source: 'bogus', maType: 'EMA', junk: 1 },
    plots: [{ visible: false, color: '#123456', width: 9, style: 'dot', type: 'area' }, 'x'],
    bands: [{ value: 80, color: 'red' }], fills: [{ visible: false, color: '#11223344' }],
    hidden: 'yes', precision: 3, vis: { minutes: { on: false, from: 70, to: 5 } } };
  const s = D.indStudyClean(raw);
  assert.strictEqual(s.inputs.length, 15, 'int rounded'); assert.strictEqual(s.inputs.source, 'close', 'bad source → default');
  assert.strictEqual(s.inputs.maType, 'EMA'); assert.ok(!('junk' in s.inputs));
  assert.deepStrictEqual(s.plots[0], { visible: false, color: '#123456', colors: null, width: 1, style: 'dot', type: 'area' });
  assert.strictEqual(s.plots[1].color, '#FFEB3B', 'a garbage plot → its factory style');
  assert.strictEqual(s.bands[0].value, 80); assert.strictEqual(s.bands[0].color, '#787B86', 'not a #hex → default');
  assert.strictEqual(s.fills[0].color, '#11223344'); assert.strictEqual(s.fills[0].visible, false);
  assert.strictEqual(s.hidden, false); assert.strictEqual(s.precision, 3);
  assert.deepStrictEqual(s.vis.minutes, { on: false, from: 5, to: 59 }, 'clamped and ordered');
  assert.strictEqual(s.pane, 'p2');
  assert.strictEqual(D.indStudyClean({ id: 'sma', pane: 'p1' }).pane, 'main', 'an overlay is always on the price chart');
  assert.strictEqual(D.indStudyClean({ id: 'zzz' }), null); assert.strictEqual(D.indStudyClean(null), null);
}

// ── chart clean: panes for pane studies, empty panes dropped, uids unique ──
{
  const c = D.indChartClean({ mainF: 'x', ipanes: [{ uid: 'p1', f: 2 }, { uid: 'p1' }, { uid: 'p9' }],
    studies: [{ id: 'rsi', uid: 's1', pane: 'p1' }, { id: 'macd', uid: 's1', pane: 'gone' }, { id: 'sma', uid: 's2' }, { id: '???' }] });
  assert.strictEqual(c.mainF, 3);
  assert.deepStrictEqual(c.studies.map((s) => s.id), ['volume', 'rsi', 'macd', 'sma'], 'a save from before v2 gains Volume, first');
  assert.strictEqual(new Set(c.studies.map((s) => s.uid)).size, 4, 'uids made unique');
  const macd = c.studies[2];
  assert.ok(macd.pane !== 'gone' && c.ipanes.some((p) => p.uid === macd.pane), 'a missing pane is recreated');
  assert.deepStrictEqual(c.ipanes.map((p) => p.uid), ['p1', macd.pane], 'p9 (empty) dropped, duplicate p1 dropped');
  assert.strictEqual(c.ipanes[0].f, 2);
  assert.deepStrictEqual(D.indChartClean(null).studies.map((s) => s.id), ['volume'], 'no saved chart → a new one: Volume on');
  // v 2: Volume once — a chart where it was removed stays without it, and so does its copy
  const noVol = D.indChartClean({ v: 2, studies: [{ id: 'rsi', uid: 's1', pane: 'p1' }], ipanes: [{ uid: 'p1' }] });
  assert.deepStrictEqual(noVol.studies.map((s) => s.id), ['rsi'], 'removed Volume stays removed');
  assert.deepStrictEqual(D.indChartCopy(noVol).studies.map((s) => s.id), ['rsi'], '…in a copy too');
  assert.strictEqual(D.indChartClean({ studies: [{ id: 'volume', uid: 's4' }] }).studies.length, 1, 'never twice');
  assert.strictEqual(D.indChartDefault().v, 2); assert.strictEqual(D.indChartEmpty().v, 2);
}

// ── the old five switches carry over ──
{
  const c = D.indMigrateLegacy({ ma20: true, ema9: true, ema21: true, bb: true, vwap: true });
  assert.deepStrictEqual(c.studies.map((s) => s.id + ':' + (s.inputs.length || '')), ['volume:', 'sma:20', 'ema:9', 'ema:21', 'bb:20', 'vwap:'], 'they had the volume bars too');
  assert.ok(c.studies.every((s) => s.pane === 'main')); assert.strictEqual(c.ipanes.length, 0);
  assert.deepStrictEqual(D.indMigrateLegacy({ ema9: false }).studies.map((s) => s.id), ['volume']);
  assert.deepStrictEqual(D.indMigrateLegacy(null).studies.map((s) => s.id), ['volume']);
}

// ── add / remove / panes ──
{
  const c = D.indChartEmpty();
  const a = D.indAddStudy(c, 'ema'), b = D.indAddStudy(c, 'ema'), r = D.indAddStudy(c, 'rsi'), m = D.indAddStudy(c, 'macd');
  assert.notStrictEqual(a.uid, b.uid, 'the same indicator twice');
  assert.strictEqual(a.pane, 'main');
  assert.deepStrictEqual(c.ipanes.map((p) => p.uid), [r.pane, m.pane], 'each oscillator its own pane, at the bottom');
  assert.ok(D.indMovePane(c, m.pane, -1)); assert.deepStrictEqual(c.ipanes.map((p) => p.uid), [m.pane, r.pane]);
  assert.ok(!D.indMovePane(c, m.pane, -1), 'the top pane cannot move above the price chart');
  D.indTogglePane(c, r.pane); assert.strictEqual(c.ipanes[1].collapsed, true);
  D.indRemoveStudy(c, r.uid); assert.ok(!c.ipanes.some((p) => p.uid === r.pane), 'the last study gone → its pane goes');
  D.indRemovePane(c, m.pane); assert.deepStrictEqual(c.studies.map((s) => s.uid), [a.uid, b.uid]);
  const copy = D.indChartCopy(c);
  copy.studies[0].inputs.length = 99;
  assert.strictEqual(c.studies[0].inputs.length, 9, 'a copy never shares objects');
  D.indRemoveAll(c); assert.deepStrictEqual([c.studies, c.ipanes], [[], []]);
}

// ── layout: TradingView's weights (price 3, pane 1) ──
{
  const c = D.indChartEmpty();
  assert.deepStrictEqual(D.indPaneLayout(c, 18, 418), { mainH: 400, panes: [] });
  const r = D.indAddStudy(c, 'rsi');
  let L = D.indPaneLayout(c, 18, 418);
  assert.strictEqual(L.mainH, 300); assert.deepStrictEqual(L.panes, [{ uid: r.pane, top: 318, h: 100, collapsed: false }], 'one pane = 25%');
  const m = D.indAddStudy(c, 'macd');
  L = D.indPaneLayout(c, 18, 418);
  assert.strictEqual(L.mainH, 240); assert.deepStrictEqual(L.panes.map((p) => p.h), [80, 80]);
  assert.strictEqual(L.panes[1].top, 18 + 240 + 80);
  assert.strictEqual(D.indStackHeight(c, 18, 418), 160);
  D.indTogglePane(c, r.pane);
  L = D.indPaneLayout(c, 18, 418);
  assert.strictEqual(L.panes[0].h, D.IND_COLLAPSED_H, 'collapsed = a legend row');
  assert.strictEqual(L.mainH + L.panes[0].h + L.panes[1].h, 400, 'heights always add up');
  // a tiny chart: the price chart keeps its minimum
  const t = D.indChartEmpty(); for (let i = 0; i < 6; i++) D.indAddStudy(t, 'rsi');
  const T = D.indPaneLayout(t, 0, 200);
  assert.ok(T.mainH >= Math.min(D.IND_MIN_MAIN, 200) - 1, 'price chart ≥ its minimum (' + T.mainH + ')');
  assert.strictEqual(T.mainH + T.panes.reduce((a, p) => a + p.h, 0), 200);
}

// ── the divider: both sides trade height, weights follow ──
{
  const c = D.indChartEmpty(); const r = D.indAddStudy(c, 'rsi');
  const L = D.indPaneLayout(c, 0, 400), snap = D.indDividerSnap(c, L);
  D.indDividerDrag(c, snap, 0, -100);   // drag up 100px: the pane grows to 200
  let L2 = D.indPaneLayout(c, 0, 400);
  assert.strictEqual(L2.mainH, 200); assert.strictEqual(L2.panes[0].h, 200);
  D.indDividerDrag(c, snap, 0, -10000);   // can't squash the price chart
  L2 = D.indPaneLayout(c, 0, 400);
  assert.strictEqual(L2.mainH, D.IND_MIN_MAIN);
  D.indDividerDrag(c, snap, 0, 10000);    // nor the pane
  assert.strictEqual(D.indPaneLayout(c, 0, 400).panes[0].h, D.IND_MIN_PANE);
  // between two panes: the price chart does not move
  const m = D.indAddStudy(c, 'macd'); c.mainF = 3; c.ipanes.forEach((p) => { p.f = 1; });
  const L3 = D.indPaneLayout(c, 0, 500), s3 = D.indDividerSnap(c, L3);
  D.indDividerDrag(c, s3, 1, 30);
  const L4 = D.indPaneLayout(c, 0, 500);
  assert.strictEqual(L4.mainH, L3.mainH); assert.strictEqual(L4.panes[0].h, L3.panes[0].h + 30); assert.strictEqual(L4.panes[1].h, L3.panes[1].h - 30);
  assert.ok(r && m);
  // every pane gone → the sizes start over (a new pane = 25% again)
  D.indRemoveAll(c);
  assert.strictEqual(c.mainF, 3);
  const c2 = D.indChartEmpty(), rr = D.indAddStudy(c2, 'rsi'); c2.mainF = 1.5;
  D.indRemoveStudy(c2, rr.uid); assert.strictEqual(c2.mainF, 3, 'the last pane study removed');
  const rr2 = D.indAddStudy(c2, 'rsi'); D.indAddStudy(c2, 'ema'); c2.mainF = 1.5;
  D.indRemovePane(c2, rr2.pane); assert.strictEqual(c2.mainF, 3, 'the last pane deleted (an overlay stays)');
}

// ── visibility by timeframe ──
{
  const s = D.indStudyFactory('ema');
  assert.ok(D.indVisibleOnTf(s, '1m') && D.indVisibleOnTf(s, '1W'));
  s.vis.minutes = { on: true, from: 5, to: 59 }; s.vis.days.on = false;
  assert.ok(!D.indVisibleOnTf(s, '1m')); assert.ok(D.indVisibleOnTf(s, '15m')); assert.ok(!D.indVisibleOnTf(s, '1D'));
  assert.ok(D.indVisibleOnTf(s, '4H'));
  assert.deepStrictEqual(D.indTfGroup('4H'), { group: 'hours', n: 4 }); assert.strictEqual(D.indTfGroup('x'), null);
}

// ── status line + formatting ──
{
  const s = D.indStudyFactory('bb');
  assert.strictEqual(D.indStatusTitle(s, true), 'BB 20 SMA close 2', 'TradingView: "BB 20 SMA close 2"');
  assert.strictEqual(D.indStatusTitle(s, false), 'BB');
  s.statusInputs = false; assert.strictEqual(D.indStatusTitle(s, true), 'BB', 'Inputs in status line off');
  assert.strictEqual(D.indStatusTitle(D.indStudyFactory('rsi'), true), 'RSI 14 close');
  assert.strictEqual(D.indStatusTitle(D.indStudyFactory('macd'), true), 'MACD 12 26 close');
  assert.strictEqual(D.indStatusTitle(D.indStudyFactory('vwap'), true), 'VWAP Session');
  assert.strictEqual(D.indStatusTitle(D.indStudyFactory('ao'), true), 'AO');
  const r = D.indStudyFactory('rsi'), px = (v) => v.toFixed(5);
  assert.strictEqual(D.indFmt(r, 55.123456, px), '55.12', 'RSI: 2 decimals');
  assert.strictEqual(D.indFmt(D.indStudyFactory('macd'), 0.000123, px), '0.00012', 'MACD: the price decimals');
  assert.strictEqual(D.indFmt(D.indStudyFactory('obv'), 1234567, px), '1.23M');
  assert.strictEqual(D.indFmt(r, NaN, px), '∅', 'na → ∅ (TradingView)');
  r.precision = 0; assert.strictEqual(D.indFmt(r, 55.6, px), '56', 'Precision override');
}

// ── values at a bar: offsets + colours ──
{
  const s = D.indStudyFactory('ichimoku'), res = { leadA: Float64Array.from([1, 2, 3, 4]), conv: Float64Array.from([5, 6, 7, 8]) };
  assert.strictEqual(D.indPlotOffset(s, 3), 25);
  assert.strictEqual(D.indValueAt(s, res, 3, 27), 3, 'drawn 25 bars ahead: bar 27 shows value 2');
  assert.ok(Number.isNaN(D.indValueAt(s, res, 3, 3)));
  assert.strictEqual(D.indValueAt(s, res, 0, 1), 6);
  const m = D.indStudyFactory('macd'), mres = { hist: Float64Array.from([1, -1]), colors: { hist: Uint8Array.from([0, 3]) } };
  assert.strictEqual(D.indColorAt(m, mres, 0, 1), '#FF5252'); assert.strictEqual(D.indColorAt(m, mres, 1, 1), '#2962FF');
  // plot on/off: tick AND the indicator's own condition
  const e = D.indStudyFactory('ema');
  assert.ok(D.indPlotOn(e, 0)); assert.ok(!D.indPlotOn(e, 1), 'smoothing None → not drawn');
  e.inputs.maType = 'EMA'; assert.ok(D.indPlotOn(e, 1)); e.plots[1].visible = false; assert.ok(!D.indPlotOn(e, 1));
  assert.ok(!D.indFillOn(e, 0)); e.inputs.maType = 'SMA + Bollinger Bands'; assert.ok(D.indFillOn(e, 0));
}

// ── pane range: drawn plots + levels, with air ──
{
  const s = D.indStudyFactory('rsi'); s.uid = 's1';
  const res = { rsi: Float64Array.from([40, 45, 60, 55]), sma: Float64Array.from([50, 50, 50, 50]) };
  const R = D.indPaneRange([s], new Map([['s1', res]]), 0, 3);
  assert.ok(R.lo < 30 && R.hi > 70, 'levels 70 / 30 always in view');
  s.bands.forEach((b) => { b.visible = false; });
  const R2 = D.indPaneRange([s], new Map([['s1', res]]), 0, 3);
  assert.ok(R2.lo < 40 && R2.lo > 35 && R2.hi > 60 && R2.hi < 65, 'without levels: the values + 8%');
  assert.strictEqual(D.indPaneRange([s], new Map(), 0, 3), null);
}

// ── compute cache: same bars → same object; the live candle moves → recomputed ──
{
  const bars = []; for (let i = 0; i < 50; i++) bars.push({ t: 1e12 + i * 60000, o: i, h: i + 1, l: i - 1, c: i, v: 1 });
  const s = D.indStudyFactory('sma'); s.inputs.length = 3;
  const ctx = { tf: '1m', tfMs: 60000, shift: 0 };
  const a = D.indCompute(s, bars, ctx), b = D.indCompute(s, bars, ctx);
  assert.strictEqual(a, b, 'cached');
  assert.strictEqual(a.ma[49], 48);
  bars[49].c = 52;
  const c = D.indCompute(s, bars, ctx);
  assert.notStrictEqual(c, a); assert.strictEqual(c.ma[49], (47 + 48 + 52) / 3, 'the live close is in');
  bars.push({ t: 1e12 + 50 * 60000, o: 50, h: 51, l: 49, c: 50, v: 1 });
  assert.strictEqual(D.indCompute(s, bars, ctx).ma.length, 51, 'a new bar → rebuilt');
  s.inputs.length = 5;
  assert.strictEqual(D.indCompute(s, bars, ctx).ma[50], (47 + 48 + 49 + 52 + 50) / 5 - (47 + 48 + 49 + 52 + 50) / 5 + (bars.slice(46).reduce((x, y) => x + y.c, 0)) / 5, 'inputs changed → recomputed');
  assert.strictEqual(D.indCompute(s, [], ctx), null);
}

// ── Save as default · favourites · search ──
{
  const st = mem();
  const s = D.indStudyFactory('rsi'); s.uid = 's5'; s.pane = 'p3'; s.hidden = true; s.inputs.length = 21; s.plots[0].color = '#000000';
  assert.ok(D.indSaveDefault(st, s));
  const n = D.indStudyNew('rsi', st);
  assert.strictEqual(n.inputs.length, 21); assert.strictEqual(n.plots[0].color, '#000000');
  assert.strictEqual(n.hidden, false, 'never added hidden'); assert.strictEqual(n.uid, '');
  assert.strictEqual(D.indStudyNew('macd', st).inputs.fast, 12, 'other indicators untouched');
  st.m[D.IND_DEFAULTS_KEY] = '{broken';
  assert.strictEqual(D.indStudyNew('rsi', st).inputs.length, 14, 'broken storage → factory');
  assert.deepStrictEqual(D.indFavorites(st), []);
  assert.deepStrictEqual(D.indToggleFavorite(st, 'rsi'), ['rsi']); assert.deepStrictEqual(D.indToggleFavorite(st, 'macd'), ['rsi', 'macd']);
  assert.deepStrictEqual(D.indToggleFavorite(st, 'rsi'), ['macd']); assert.deepStrictEqual(D.indFavorites(st), ['macd']);
  st.m[D.IND_FAV_KEY] = '["macd","gone"]'; assert.deepStrictEqual(D.indFavorites(st), ['macd'], 'unknown ids dropped');
  assert.strictEqual(D.indSearch('').length, 27);
  assert.deepStrictEqual(D.indSearch('rsi').map((d) => d.id).sort(), ['rsi', 'stochrsi']);
  assert.deepStrictEqual(D.indSearch('moving avg').map((d) => d.id), [], 'every word must match');
  assert.ok(D.indSearch('moving average').length >= 4);
  assert.deepStrictEqual(D.indSearch('BOLLINGER').map((d) => d.id), ['bb']);
  assert.ok(K.IND_CATALOG.bb);
}

console.log('ind-model.test: all passed');

// ── a pane's own scale: stretch (drag its scale), slide (drag inside), fit (double-click) ──
{
  const c = D.indChartEmpty(), r = D.indAddStudy(c, 'rsi'), p = c.ipanes[0];
  assert.deepStrictEqual([p.ys, p.yp], [1, 0], 'a new pane fits its values');
  assert.ok(D.indPaneIsAuto(p));
  const R = { lo: 20, hi: 80 };
  assert.strictEqual(D.indPaneView(R, p), R, 'fitted: the range as it is');
  D.indPaneStretch(p, 1, 120 * Math.log(2));   // dragged up → twice as tall
  assert.ok(Math.abs(p.ys - 2) < 1e-9, 'drag up stretches (' + p.ys + ')');
  let V = D.indPaneView(R, p);
  assert.ok(Math.abs(V.lo - 35) < 1e-9 && Math.abs(V.hi - 65) < 1e-9, 'twice as tall = half the range, same middle');
  assert.ok(!D.indPaneIsAuto(p));
  D.indPaneStretch(p, 1, -120 * Math.log(2));
  assert.ok(Math.abs(p.ys - 0.5) < 1e-9, 'drag down squashes');
  D.indPaneStretch(p, 1, 1e6); assert.strictEqual(p.ys, 50, 'limits as the price chart (×50)');
  D.indPaneStretch(p, 1, -1e6); assert.strictEqual(p.ys, 0.05, '…and ×0.05');
  // slide: with ys 2 on a 100px pane, dragging down 50px moves the view up by a quarter of the range
  p.ys = 2; p.yp = 0;
  D.indPaneSlide(p, 0, 50, 100);
  V = D.indPaneView(R, p);
  assert.ok(Math.abs(V.lo - 50) < 1e-9 && Math.abs(V.hi - 80) < 1e-9, 'drag down = see higher values (' + V.lo + '…' + V.hi + ')');
  // saved with the chart, cleaned
  const back = D.indChartClean(JSON.parse(JSON.stringify(c)));
  assert.strictEqual(back.ipanes[0].ys, 2); assert.strictEqual(back.ipanes[0].yp, p.yp);
  assert.deepStrictEqual([D.indChartClean({ ipanes: [{ uid: 'p1', ys: 'x', yp: Infinity }], studies: [{ id: 'rsi', pane: 'p1' }] }).ipanes[0].ys,
    D.indChartClean({ ipanes: [{ uid: 'p1', ys: 999 }], studies: [{ id: 'rsi', pane: 'p1' }] }).ipanes[0].ys], [1, 50], 'bad / huge values cleaned');
  // fit again
  D.indPaneFit(p); assert.ok(D.indPaneIsAuto(p)); assert.strictEqual(D.indPaneView(R, p), R);
  assert.ok(D.indPaneIsAuto(undefined), 'no pane = fitted');
  assert.ok(r);
}
console.log('ind-model.test (pane scale): all passed');
