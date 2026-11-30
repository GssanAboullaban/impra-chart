// trading-views/chart-types.test.js — terminal/chart/types.js: TradingView's 13 chart types (order,
// groups, names), cleaning, ★ favourites, Heikin Ashi bars, and each painter on a recording canvas.
const assert = require('assert');
const T = require('../src/chart/types.js');
const L = require('../src/chart/look.js');

// ── the list ──
assert.deepStrictEqual(T.CHART_TYPES.map((t) => t.name), ['Bars', 'Candles', 'Hollow candles', 'Volume candles', 'Line', 'Line with markers',
  'Step line', 'Area', 'HLC area', 'Baseline', 'Columns', 'High-low', 'Heikin Ashi'], 'TradingView\'s order');
assert.deepStrictEqual([...new Set(T.CHART_TYPES.map((t) => t.group))], [0, 1, 2, 3, 4], 'five groups');
assert.strictEqual(T.chartTypeClean('renko'), 'candle', 'a type we do not draw → Candles');
assert.strictEqual(T.chartTypeClean('line'), 'line'); assert.strictEqual(T.chartTypeClean(undefined), 'candle');
assert.strictEqual(T.chartTypeName('hlcarea'), 'HLC area'); assert.strictEqual(T.chartTypeName('nope'), 'Candles');
assert.ok(T.chartTypeJoined('baseline') && !T.chartTypeJoined('columns') && !T.chartTypeJoined('heikin'));
for (const t of T.CHART_TYPES) assert.ok(/^<svg[^>]+viewBox="0 0 24 24"/.test(T.chartTypeIcon(t.id)), t.id + ' icon');

// ── ★ favourites (this browser), kept in the menu's order ──
{
  const mem = {}, st = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  assert.deepStrictEqual(T.chartTypeFavs(st), []);
  assert.deepStrictEqual(T.chartTypeToggleFav(st, 'heikin'), ['heikin']);
  assert.deepStrictEqual(T.chartTypeToggleFav(st, 'bars'), ['bars', 'heikin'], 'menu order, not click order');
  assert.deepStrictEqual(T.chartTypeToggleFav(st, 'heikin'), ['bars']);
  mem[T.CHART_TYPE_FAV_KEY] = '["renko","bars"]'; assert.deepStrictEqual(T.chartTypeFavs(st), ['bars'], 'unknown dropped');
  mem[T.CHART_TYPE_FAV_KEY] = '{oops'; assert.deepStrictEqual(T.chartTypeFavs(st), []);
}

// ── Heikin Ashi ──
const bars = [];
for (let i = 0; i < 40; i++) { const o = 100 + Math.sin(i / 3) * 5, c = o + Math.cos(i / 2) * 2; bars.push({ t: i * 60000, o, c, h: Math.max(o, c) + 1, l: Math.min(o, c) - 1, v: 10 + (i % 7) * 5 }); }
{
  const ha = T.chartHeikinBars(bars);
  assert.strictEqual(ha.length, 40);
  assert.ok(Math.abs(ha[0].o - (bars[0].o + bars[0].c) / 2) < 1e-12, 'first open = (O + C) / 2');
  for (let i = 1; i < 40; i++) {
    const b = bars[i], hc = (b.o + b.h + b.l + b.c) / 4, ho = (ha[i - 1].o + ha[i - 1].c) / 2;
    assert.ok(Math.abs(ha[i].c - hc) < 1e-12 && Math.abs(ha[i].o - ho) < 1e-12, 'close and open at ' + i);
    assert.strictEqual(ha[i].h, Math.max(b.h, ho, hc)); assert.strictEqual(ha[i].l, Math.min(b.l, ho, hc));
  }
  assert.strictEqual(T.chartHeikinBars(bars), ha, 'cached');
  // the live bar moves → only the tail is redone, and it equals a full recompute
  bars[39].c += 2; bars[39].h = Math.max(bars[39].h, bars[39].c);
  const ha2 = T.chartHeikinBars(bars), fresh = T.chartHeikinBars(bars.slice());
  assert.notStrictEqual(ha2, ha);
  assert.deepStrictEqual(ha2, fresh, 'the incremental update = a full one');
  bars.push({ t: 40 * 60000, o: 101, h: 103, l: 99, c: 102, v: 9 });
  assert.deepStrictEqual(T.chartHeikinBars(bars), T.chartHeikinBars(bars.slice()), 'a new bar');
}

// ── painters on a recording canvas ──
function fakeCtx() {
  const log = [];
  const ctx = { log, fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', lineJoin: '', font: '', textAlign: '',
    setLineDash(d) { log.push(['dash', d.slice()]); },
    createLinearGradient() { const g = { stops: [], addColorStop(o, c) { this.stops.push([o, c]); } }; log.push(['gradient', g]); return g; } };
  for (const m of ['beginPath', 'moveTo', 'lineTo', 'stroke', 'fill', 'fillRect', 'strokeRect', 'rect', 'arc', 'fillText', 'save', 'restore', 'clip', 'closePath'])
    ctx[m] = function () { log.push([m, ...arguments, m === 'stroke' || m === 'strokeRect' ? this.strokeStyle : (m === 'fill' || m === 'fillRect' || m === 'fillText') ? this.fillStyle : undefined]); };
  return ctx;
}
const count = (c, op) => c.log.filter((e) => e[0] === op).length;
const S = L.CHART_LOOK_DEFAULTS.symbol;
const B = [{ o: 10, h: 12, l: 9, c: 11, v: 5 }, { o: 11, h: 13, l: 10, c: 10.5, v: 50 }, { o: 10.5, h: 11, l: 8, c: 9, v: 20 }];
const items = B.map((b, i) => ({ x: 10 + i * 10, b, pb: B[i - 1] }));
const G = { toY: (p) => 200 - p * 10, bW: 6, barW: 10, top: 0, bottom: 200, maxVol: 50, base: 10.5, fmt: (v) => v.toFixed(1) };
{
  // Bars: open tick (left), close tick (right) — HLC bars drops the open
  let c = fakeCtx(); T.chartTypePaint(c, 'bars', items, G, S);
  assert.strictEqual(count(c, 'moveTo'), 9, 'three moves per bar: H–L, open, close');
  c = fakeCtx(); T.chartTypePaint(c, 'bars', items, G, Object.assign({}, S, { barsHlc: true }));
  assert.strictEqual(count(c, 'moveTo'), 6, 'HLC bars: no open tick');
  // Candles = the candle painter (wick strokes + body fills)
  c = fakeCtx(); T.chartTypePaint(c, 'candle', items, G, S);
  assert.strictEqual(count(c, 'fillRect'), 3);
  // Volume candles: wider with more volume
  c = fakeCtx(); T.chartTypePaint(c, 'volcandle', items, G, S);
  const w = c.log.filter((e) => e[0] === 'fillRect').map((e) => e[3]);
  assert.ok(w.length === 3 && Math.max(...w) === 6 && Math.min(...w) < 3, 'widths follow volume (' + w.join(',') + ')');
  // Hollow: a rising candle (close > open) is only outlined
  c = fakeCtx(); T.chartTypePaint(c, 'hollow', items, G, S);
  assert.strictEqual(count(c, 'fillRect'), 2, 'bars 2 and 3 fall: filled; bar 1 rises: hollow');
  assert.strictEqual(count(c, 'strokeRect'), 3);
  // Columns: up to the price, from the bottom
  c = fakeCtx(); T.chartTypePaint(c, 'columns', items, G, S);
  const cols = c.log.filter((e) => e[0] === 'fillRect');
  assert.ok(cols.length === 3 && cols.every((e) => e[2] + e[4] === 200), 'standing on the bottom');
  // High-low: labels only when the bars are wide enough to hold them
  c = fakeCtx(); T.chartTypePaint(c, 'hilo', items, G, S);
  assert.strictEqual(count(c, 'fillText'), 0, 'narrow bars: no labels');
  c = fakeCtx(); T.chartTypePaint(c, 'hilo', items, Object.assign({}, G, { barW: 50 }), S);
  assert.deepStrictEqual(c.log.filter((e) => e[0] === 'fillText').map((e) => e[1]), ['12.0', '9.0', '13.0', '10.0', '11.0', '8.0']);
  // Heikin Ashi uses its own colours
  c = fakeCtx(); T.chartTypePaint(c, 'heikin', items, G, Object.assign({}, S, { haBodyUp: '#123456', haBodyDown: '#123456' }));
  assert.ok(c.log.filter((e) => e[0] === 'fillRect').every((e) => e[5] === '#123456'));
  // Line / with markers / step
  c = fakeCtx(); T.chartTypePaint(c, 'line', items, G, S); assert.strictEqual(count(c, 'lineTo'), 2);
  c = fakeCtx(); T.chartTypePaint(c, 'step', items, G, S); assert.strictEqual(count(c, 'lineTo'), 4, 'across, then up / down');
  c = fakeCtx(); T.chartTypePaint(c, 'linemarkers', items, G, S); assert.strictEqual(count(c, 'arc'), 3);
  c = fakeCtx(); T.chartTypePaint(c, 'linemarkers', items.slice(1), Object.assign({ live: true }, G), S); assert.strictEqual(count(c, 'arc'), 1, 'live: the newest marker only');
  // Area: gradient fill + line; HLC area: two fills, three lines; Baseline: two clipped halves + its level
  c = fakeCtx(); T.chartTypePaint(c, 'area', items, G, S); assert.ok(count(c, 'gradient') === 1 && count(c, 'fill') === 1 && count(c, 'stroke') === 1);
  c = fakeCtx(); T.chartTypePaint(c, 'hlcarea', items, G, S); assert.ok(count(c, 'fill') === 2 && count(c, 'stroke') === 3);
  c = fakeCtx(); T.chartTypePaint(c, 'baseline', items, G, S);
  assert.ok(count(c, 'clip') === 2 && count(c, 'gradient') === 2 && count(c, 'stroke') === 3, 'top half, bottom half, the base level');
  c = fakeCtx(); T.chartTypePaint(c, 'baseline', items.slice(1), Object.assign({ live: true }, G), S);
  assert.strictEqual(count(c, 'stroke'), 2, 'live segment: no second base line');
  // nothing to draw → nothing drawn
  c = fakeCtx(); T.chartTypePaint(c, 'candle', [], G, S); assert.strictEqual(c.log.length, 0);
}

console.log('chart-types.test: all passed');
