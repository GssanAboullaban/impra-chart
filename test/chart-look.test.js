// trading-views/chart-look.test.js — the chart look model (terminal/chart/look.js):
// defaults are today's hard-coded look, a broken saved look is cleaned field by
// field, margins follow TradingView's meaning, templates save/list/delete.
// Spec §2–§5. Run: node trading-views/chart-look.test.js
const assert = require('assert');
const L = require('../src/chart/look.js');

// defaults = today's literals (other tabs' sections: chart-look-symbol / chart-look-scales tests)
const { symbol: _sym, labels: _lab, time: _time, status: _st, ...canvasDefaults } = JSON.parse(JSON.stringify(L.CHART_LOOK_DEFAULTS));
assert.deepStrictEqual(canvasDefaults, {
  background: { type: 'solid', color: '#080b10', color2: '#161b27' },
  grid: { mode: 'both', vColor: '#1e253766', hColor: '#1e2537a6' },
  crosshair: { color: '#8c9bb94d', width: 1, style: 'dashed' },
  watermark: { show: 'hidden', color: '#8c9bb926' },
  scales: { textColor: '#5c6880', fontSize: 10, lineColor: '#1e253700' },
  margins: { top: 5, bottom: 5, right: 15 },
});
assert.ok(Object.isFrozen(L.CHART_LOOK_DEFAULTS.grid), 'defaults cannot be edited by accident');

// clean: garbage, partial, out of range, unknown keys
assert.deepStrictEqual(L.chartLookClean(null), JSON.parse(JSON.stringify(L.CHART_LOOK_DEFAULTS)));
assert.deepStrictEqual(L.chartLookClean('x'), L.chartLookClean(undefined));
{
  const c = L.chartLookClean({
    background: { type: 'gradient', color: '#ffffff', color2: 'red' },
    grid: { mode: 'diagonal', vColor: '#12345678' },
    crosshair: { width: 9, style: 'dot' },
    scales: { fontSize: 13, textColor: 5 },
    margins: { top: 90, bottom: '7', right: 15.6 },
    extra: { evil: true },
  });
  assert.strictEqual(c.background.type, 'gradient');
  assert.strictEqual(c.background.color, '#ffffff');
  assert.strictEqual(c.background.color2, '#161b27', 'a non-hex colour falls back');
  assert.strictEqual(c.grid.mode, 'both', 'an unknown mode falls back');
  assert.strictEqual(c.grid.vColor, '#12345678', '#rrggbbaa is kept');
  assert.strictEqual(c.crosshair.width, 1, 'width outside 1–4 falls back');
  assert.strictEqual(c.crosshair.style, 'dot');
  assert.strictEqual(c.scales.fontSize, 13);
  assert.strictEqual(c.scales.textColor, '#5c6880');
  assert.strictEqual(c.margins.top, 40, 'clamped to 40');
  assert.strictEqual(c.margins.bottom, 5, 'a string is not a number');
  assert.strictEqual(c.margins.right, 16, 'right is whole bars');
  assert.ok(!('extra' in c), 'unknown keys dropped');
}
{
  const a = L.chartLookClean({}); a.grid.mode = 'none';
  assert.strictEqual(L.CHART_LOOK_DEFAULTS.grid.mode, 'both', 'clean returns a fresh object');
  const b = L.chartLookClone(a); b.grid.mode = 'vert';
  assert.strictEqual(a.grid.mode, 'none', 'clone is deep');
}

// margins — TradingView's meaning: % of the plot height left empty
{
  const r = L.chartPriceRange(100, 190, { top: 10, bottom: 0 });
  // span = 90 / 0.9 = 100 → top pad 10, bottom pad 0
  assert.ok(Math.abs(r.maxP - 200) < 1e-9 && Math.abs(r.minP - 100) < 1e-9, JSON.stringify(r));
  const d = L.chartPriceRange(1, 1, undefined);          // flat range → 1, defaults 5/5
  assert.ok(d.maxP > 1 && d.minP < 1);
  const x = L.chartPriceRange(0, 10, { top: 40, bottom: 40 });   // 80% → span capped
  assert.ok(Number.isFinite(x.maxP) && x.maxP > 10 && x.minP < 0);
}
assert.strictEqual(L.chartLookRight(undefined), 15);
assert.strictEqual(L.chartLookRight({ margins: { right: 0 } }), 0);
assert.strictEqual(L.chartLookRight({ margins: { right: 7.4 } }), 7);
assert.deepStrictEqual(L.chartDash('solid'), []);
assert.deepStrictEqual(L.chartDash('dashed'), [3, 4], 'today\'s crosshair dash');
assert.deepStrictEqual(L.chartDash('dot'), [1, 3]);
assert.strictEqual(L.chartColorVisible('#1e253700'), false);
assert.strictEqual(L.chartColorVisible('#1e2537'), true);
assert.strictEqual(L.chartColorVisible('#1e253701'), true);

// background at a height (label boxes on the price scale)
{
  const solid = L.chartLookClean({});
  assert.strictEqual(L.chartBgAt(solid, 50, 100), '#080b10');
  const g = L.chartLookClean({ background: { type: 'gradient', color: '#000000', color2: '#ffffff' } });
  assert.strictEqual(L.chartBgAt(g, 0, 100), 'rgba(0,0,0,1)');
  assert.strictEqual(L.chartBgAt(g, 100, 100), 'rgba(255,255,255,1)');
  assert.strictEqual(L.chartBgAt(g, 50, 100), 'rgba(128,128,128,1)');
}

// painting through a fake context
{
  const calls = [];
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (...a) => { calls.push([k, ...a]); return k === 'createLinearGradient' ? { addColorStop: (...s) => calls.push(['stop', ...s]) } : undefined; }),
    set: (o, k, v) => { o[k] = v; calls.push(['set', k, v]); return true; } });
  L.chartPaintBackground(ctx, 300, 200, L.chartLookClean({}));
  assert.ok(calls.some((c) => c[0] === 'set' && c[1] === 'fillStyle' && c[2] === '#080b10'));
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[3] === 300 && c[4] === 200), 'fills the whole canvas');
  calls.length = 0;
  L.chartPaintBackground(ctx, 300, 200, L.chartLookClean({ background: { type: 'gradient', color: '#111111', color2: '#222222' } }));
  assert.ok(calls.some((c) => c[0] === 'createLinearGradient' && c[2] === 0 && c[4] === 200), 'top → bottom');
  assert.ok(calls.some((c) => c[0] === 'stop' && c[1] === 0 && c[2] === '#111111') && calls.some((c) => c[0] === 'stop' && c[1] === 1 && c[2] === '#222222'));
}

// templates
{
  const mem = {}; const st = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  assert.deepStrictEqual(L.chartTplList(st), []);
  L.chartTplSave(st, '  Dark  ', L.chartLookClean({ grid: { mode: 'none' } }));
  L.chartTplSave(st, 'Light', L.chartLookClean({ background: { color: '#ffffff' } }));
  assert.deepStrictEqual(L.chartTplList(st).map((t) => t.name), ['Light', 'Dark'], 'newest first, trimmed');
  L.chartTplSave(st, 'dark', L.chartLookClean({}));
  assert.deepStrictEqual(L.chartTplList(st).map((t) => t.name), ['dark', 'Light'], 'same name (any case) replaced');
  assert.strictEqual(L.chartTplSave(st, '   ', L.chartLookClean({})), null, 'an empty name is refused');
  L.chartTplDelete(st, 'Light');
  assert.deepStrictEqual(L.chartTplList(st).map((t) => t.name), ['dark']);
  for (let i = 0; i < 60; i++) L.chartTplSave(st, 'T' + i, L.chartLookClean({}));
  assert.strictEqual(L.chartTplList(st).length, 50, 'capped at 50');
  mem[L.CHART_TPL_KEY] = '{bad json';
  assert.deepStrictEqual(L.chartTplList(st), [], 'garbage reads as empty');
  assert.strictEqual(L.CHART_TPL_KEY, 'nx.chart.tpl');
}
assert.deepStrictEqual(L.CHART_SCALE_SIZES, [10, 11, 12, 13, 14]);
console.log('chart-look: ok');
