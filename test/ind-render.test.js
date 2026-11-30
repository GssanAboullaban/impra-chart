// trading-views/ind-render.test.js — terminal/indicators/render.js on a recording canvas: plot
// types, fills, levels, pivots, legend rows and pane buttons.
const assert = require('assert');
const R = require('../src/indicators/render.js');
const D = require('../src/indicators/model.js');

function fakeCtx() {
  const log = [];
  const ctx = {
    log, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left', textBaseline: '', lineCap: '', lineJoin: '',
    _dash: [],
    setLineDash(d) { this._dash = d; log.push(['dash', d.slice()]); },
    measureText(t) { return { width: String(t).length * 6 }; },
    createLinearGradient(x0, y0, x1, y1) { const g = { stops: [], addColorStop(o, c) { this.stops.push([o, c]); } }; log.push(['gradient', y0, y1, g]); return g; },
  };
  for (const m of ['beginPath', 'moveTo', 'lineTo', 'stroke', 'fill', 'fillRect', 'rect', 'arc', 'fillText', 'save', 'restore', 'clip', 'closePath', 'quadraticCurveTo', 'roundRect']) {
    ctx[m] = function () { log.push([m, ...arguments, m === 'stroke' ? this.strokeStyle : m === 'fill' || m === 'fillRect' || m === 'fillText' ? this.fillStyle : undefined]); };
  }
  return ctx;
}
const count = (log, op) => log.filter((e) => e[0] === op).length;
const G = { xOf: (j) => j * 10, yOf: (v) => 100 - v, j0: 0, j1: 9, left: 0, right: 100, top: 0, bottom: 200, barW: 10 };
const F = (a) => Float64Array.from(a);

// ── line: bridges an na gap; line with breaks: breaks there ──
{
  // a zigzag: no point lies on its neighbours' line, so none is simplified away
  const s = D.indStudyFactory('wma'), res = { ma: F([1, 5, 2, NaN, 6, 1, 7, 2, 8, 3]) };
  let c = fakeCtx(); R.indPaintStudy(c, G, s, res);
  assert.strictEqual(count(c.log, 'moveTo'), 1, 'line: one path across the gap');
  assert.strictEqual(count(c.log, 'lineTo'), 8);
  assert.strictEqual(c.log.find((e) => e[0] === 'stroke')[1], '#2196F3');
  s.plots[0].type = 'linebr';
  c = fakeCtx(); R.indPaintStudy(c, G, s, res);
  assert.strictEqual(count(c.log, 'moveTo'), 2, 'line with breaks: two pieces');
  s.plots[0].type = 'step';
  c = fakeCtx(); R.indPaintStudy(c, G, s, res);
  assert.strictEqual(count(c.log, 'lineTo'), 16, 'step: across then down, per bar');
  s.plots[0].type = 'area';
  c = fakeCtx(); R.indPaintStudy(c, G, s, res);
  assert.ok(count(c.log, 'fill') >= 1 && count(c.log, 'stroke') >= 1, 'area: fill + line');
  s.plots[0].type = 'cross';
  c = fakeCtx(); R.indPaintStudy(c, G, s, res);
  assert.strictEqual(count(c.log, 'stroke'), 9, 'cross: one per bar with a value');
  s.plots[0].type = 'circles';
  c = fakeCtx(); R.indPaintStudy(c, G, s, res);
  assert.strictEqual(count(c.log, 'arc'), 9);
  s.plots[0].visible = false;
  c = fakeCtx(); R.indPaintStudy(c, G, s, res);
  assert.strictEqual(c.log.length, 0, 'plot unticked → nothing');
  s.plots[0].visible = true; s.hidden = true;
  c = fakeCtx(); R.indPaintStudy(c, G, s, res);
  assert.strictEqual(c.log.length, 0, 'hidden (eye) → nothing');
}

// ── MACD: four-colour columns, batched one path per colour; levels; lines ──
{
  const s = D.indStudyFactory('macd');
  const res = { hist: F([1, 2, 1, -1, -2, -1, 0, 0, 0, 0]), macd: F(new Array(10).fill(0.5)), signal: F(new Array(10).fill(0.2)),
    colors: { hist: Uint8Array.from([0, 0, 1, 3, 3, 2, 0, 0, 0, 0]) } };
  const c = fakeCtx(); R.indPaintStudy(c, G, s, res);
  const cols = c.log.filter((e) => e[0] === 'fillRect');
  assert.strictEqual(cols.length, 10, 'a column per bar (fillRect: the fast path)');
  assert.ok(cols.every((e) => [e[1], e[2], e[3], e[4]].every(Number.isInteger)), 'on whole pixels');
  assert.deepStrictEqual([...new Set(cols.map((e) => e[5]))].sort(), ['#26A69A', '#B2DFDB', '#FF5252', '#FFCDD2'].sort(), 'its four colours');
  const at = (j) => cols.find((e) => e[1] === Math.round(j * 10 - 3.5));   // bar j's column (7px wide, centred on x = 10j)
  assert.strictEqual(at(0)[5], '#26A69A', 'grow above'); assert.strictEqual(at(2)[5], '#B2DFDB', 'fall above');
  assert.strictEqual(at(3)[5], '#FF5252', 'fall below'); assert.strictEqual(at(5)[5], '#FFCDD2', 'grow below');
  assert.ok(c.log.some((e) => e[0] === 'stroke' && e[1] === '#787B8680'), 'zero line');
}

// ── RSI: background between levels, gradient fills clipped, dashed levels ──
{
  const s = D.indStudyFactory('rsi');
  const res = { rsi: F([50, 60, 75, 80, 72, 60, 40, 25, 20, 35]), sma: F(new Array(10).fill(55)), bbu: F(new Array(10).fill(NaN)), bbl: F(new Array(10).fill(NaN)) };
  const c = fakeCtx(); R.indPaintStudy(c, G, s, res);
  const bg = c.log.find((e) => e[0] === 'fillRect');
  assert.deepStrictEqual(bg.slice(1, 5), [0, 30, 100, 40], 'background between 70 and 30');
  assert.strictEqual(bg[5], '#7E57C21A');
  assert.strictEqual(count(c.log, 'gradient'), 2, 'overbought + oversold gradients');
  assert.strictEqual(count(c.log, 'clip'), 2);
  assert.ok(c.log.some((e) => e[0] === 'dash' && e[1].length === 2), 'dashed levels');
  s.fills[1].visible = false; s.fills[2].visible = false;
  const c2 = fakeCtx(); R.indPaintStudy(c2, G, s, res);
  assert.strictEqual(count(c2.log, 'gradient'), 0, 'unticked fills are not drawn');
  s.bands[0].visible = false;
  const c3 = fakeCtx(); R.indPaintStudy(c3, G, s, res);
  assert.strictEqual(count(c3.log, 'fillRect'), 0, 'a fill to a hidden level goes with it');
}

// ── Ichimoku: two-colour cloud, no seam between colours ──
{
  const s = D.indStudyFactory('ichimoku'); s.inputs.disp = 1;   // offset 0: easy indices
  const res = { conv: F(new Array(10).fill(NaN)), base: F(new Array(10).fill(NaN)), lag: F(new Array(10).fill(NaN)),
    leadA: F([5, 6, 7, 8, 9, 8, 7, 6, 5, 4]), leadB: F([7, 7, 7, 7, 7, 7, 7, 7, 7, 7]) };
  const c = fakeCtx(); R.indPaintStudy(c, G, s, res);
  const fills = c.log.filter((e) => e[0] === 'fill').map((e) => e[1]);
  assert.ok(fills.includes('#43A0471A') && fills.includes('#F443361A'), 'green above, red below');
  assert.ok(fills.filter((f) => f === '#F443361A').length === 2, 'red, green, red: three runs');
}

// ── pivots: lines + "P (price)" labels, levels by row ──
{
  const s = D.indStudyFactory('pivots');
  const res = { pivots: [{ from: 2, to: 8, levels: { P: 50, R1: 60, S1: 40, R2: 70, S2: 30 } }] };
  let c = fakeCtx(); R.indPaintStudy(c, G, s, res, (v) => v.toFixed(2));
  const texts = c.log.filter((e) => e[0] === 'fillText').map((e) => e[1]);
  assert.deepStrictEqual(texts, ['P (50.00)', 'R1 (60.00)', 'S1 (40.00)', 'R2 (70.00)', 'S2 (30.00)']);
  s.options.showPrices = false; s.plots[2].visible = false;
  c = fakeCtx(); R.indPaintStudy(c, G, s, res, (v) => v.toFixed(2));
  assert.deepStrictEqual(c.log.filter((e) => e[0] === 'fillText').map((e) => e[1]), ['P', 'R1', 'S1'], 'S2/R2 row off; labels only');
  s.options.showLabels = false;
  c = fakeCtx(); R.indPaintStudy(c, G, s, res, String);
  assert.strictEqual(count(c.log, 'fillText'), 0);
  assert.strictEqual(count(c.log, 'stroke'), 3);
}

// ── legend row: buttons only on hover; hidden → crossed eye, no values ──
{
  let c = fakeCtx();
  const row = { title: 'RSI 14 close', values: [{ text: '55.12', color: '#7E57C2' }], buttons: true };
  let r = R.indPaintLegendRow(c, 10, 30, row, { hover: { x: 500, y: 500 } });
  assert.strictEqual(r.hovered, false); assert.deepStrictEqual(r.hits, []);
  assert.deepStrictEqual(c.log.filter((e) => e[0] === 'fillText').map((e) => e[1]), ['RSI 14 close', '55.12']);
  c = fakeCtx();
  r = R.indPaintLegendRow(c, 10, 30, row, { hover: { x: 20, y: 35 } });
  assert.strictEqual(r.hovered, true);
  assert.deepStrictEqual(r.hits.map((h) => h.act), ['eye', 'gear', 'trash', 'more']);
  assert.ok(r.hits[0].x > 10 + 12 * 6, 'buttons right after the title, before the values (TradingView)');
  const vx = c.log.find((e) => e[0] === 'fillText' && e[1] === '55.12')[2];
  assert.ok(vx > r.hits[3].x, 'values after the buttons');
  c = fakeCtx();
  r = R.indPaintLegendRow(c, 10, 30, Object.assign({}, row, { hidden: true }), { hover: { x: 20, y: 35 } });
  assert.deepStrictEqual(c.log.filter((e) => e[0] === 'fillText').map((e) => e[1]), ['RSI 14 close'], 'hidden: no values');
  c = fakeCtx();
  r = R.indPaintLegendRow(c, 10, 30, Object.assign({}, row, { buttons: false }), { hover: { x: 20, y: 35 } });
  assert.strictEqual(r.hovered, false, 'a background chart takes no clicks');
  c = fakeCtx();
  R.indPaintLegendRow(c, 10, 30, row, { hover: null, bg: '#080b10b3' });
  assert.ok(c.log.some((e) => e[0] === 'roundRect'), 'Status line → Background');
}

// ── pane buttons ──
{
  const c = fakeCtx();
  let h = R.indPaintPaneButtons(c, { right: 500, y: 100, canUp: false, canDown: true, collapsed: false });
  assert.deepStrictEqual(h.map((b) => b.act), ['down', 'collapse', 'delete']);
  assert.ok(h[h.length - 1].x + 22 <= 500, 'inside the plot');
  h = R.indPaintPaneButtons(fakeCtx(), { right: 500, y: 100, canUp: true, canDown: false, collapsed: true });
  assert.deepStrictEqual(h.map((b) => b.tip), ['Move pane up', 'Expand pane', 'Delete pane']);
}

// ── line simplification: same picture, fewer segments ──
{
  const ramp = []; for (let i = 0; i < 100; i++) ramp.push({ x: i * 3, y: 50 + i * 0.5 });
  assert.strictEqual(R.indSimplify(ramp, 0.35).length, 2, 'a straight run → its two ends');
  const wave = []; for (let i = 0; i < 400; i++) wave.push({ x: i * 1.7, y: 100 + Math.sin(i / 25) * 60 });
  const w2 = R.indSimplify(wave, 0.35);
  assert.ok(w2.length < wave.length / 2, 'a smooth curve keeps a fraction (' + w2.length + ' of 400)');
  assert.strictEqual(w2[0], wave[0]); assert.strictEqual(w2[w2.length - 1], wave[399]);
  // every dropped point is within 0.35 px of the kept polyline (the distance a stroke is drawn across)
  const segDist = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy; let t = L2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y); };
  for (let i = 0; i < wave.length; i++) {
    let d = Infinity;
    for (let k = 0; k + 1 < w2.length; k++) d = Math.min(d, segDist(wave[i], w2[k], w2[k + 1]));
    assert.ok(d <= 0.351, 'point ' + i + ' stays on the line (' + d.toFixed(3) + ' px)');
  }
  const zig = [{ x: 0, y: 0 }, { x: 1, y: 5 }, { x: 2, y: 0 }];
  assert.strictEqual(R.indSimplify(zig, 0.35).length, 3, 'a real corner is kept');
}

// ── Volume: its own scale at the bottom of the price area ──
{
  const v = D.indStudyFactory('volume'), res = { vol: F([10, 40, NaN, 20]), ma: F([NaN, 25, 30, 30]), colors: { vol: Uint8Array.from([0, 1, 0, 0]) } };
  const G4 = Object.assign({}, G, { j0: 0, j1: 3, top: 0, bottom: 200 });
  const g = R.indOwnScaleG(G4, v, res, 0, 3);
  assert.strictEqual(g.yOf(0), 200, '0 at the bottom'); assert.strictEqual(g.yOf(40), 160, 'the tallest visible bar at a fifth of the height');
  v.plots[1].visible = true;
  assert.strictEqual(R.indOwnScaleG(G4, v, res, 0, 3).yOf(40), 160, 'the MA counts too (it is lower here)');
  assert.strictEqual(R.indOwnScaleG(G4, D.indStudyFactory('ema'), {}, 0, 3), null, 'a price indicator: the price scale');
  v.plots[1].visible = false;
  const c = fakeCtx(); R.indPaintStudy(c, g, v, res);
  const cols = c.log.filter((e) => e[0] === 'fillRect');
  assert.strictEqual(cols.length, 3, 'a column per bar with volume');
  assert.deepStrictEqual([...new Set(cols.map((e) => e[5]))].sort(), ['#00C89640', '#F0454A40'], 'up / down colours');
  assert.ok(cols.every((e) => e[2] + e[4] === 200), 'standing on the bottom');
}

// ── legend values are solid even for a see-through plot ──
{
  const c = fakeCtx();
  R.indPaintLegendRow(c, 10, 30, { title: 'Volume', values: [{ text: '1.2K', color: '#00C89640' }], buttons: false }, {});
  assert.strictEqual(c.log.find((e) => e[0] === 'fillText' && e[1] === '1.2K')[4], '#00C896');
}

// ── ticks + colours ──
{
  assert.deepStrictEqual(R.indNiceTicks(0, 100, 160), [0, 20, 40, 60, 80, 100]);
  assert.deepStrictEqual(R.indNiceTicks(24, 78, 100), [25, 50, 75], "the step with the most labels that fit");
  assert.deepStrictEqual(R.indNiceTicks(-0.0012, 0.0013, 80), [-0.001, 0, 0.001]);
  assert.deepStrictEqual(R.indNiceTicks(5, 5, 100), []);
  assert.strictEqual(R.indAlpha('#FF0000', 0.5), 'rgba(255,0,0,0.5)');
  assert.strictEqual(R.indAlpha('#FF000080', 0.5), 'rgba(255,0,0,0.251)');
  assert.deepStrictEqual(R.IND_DASH('solid'), []);
}

console.log('ind-render.test: all passed');
