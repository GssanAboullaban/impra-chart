// trading-views/chart-look-symbol.test.js — the Symbol tab's model (terminal/chart/look.js):
// defaults = today's candles / line / area, cleaning, previous-close colouring,
// price sources, the candle painter, precision and timezone formatting.
const assert = require('assert');
const L = require('../src/chart/look.js');

assert.deepStrictEqual(JSON.parse(JSON.stringify(L.CHART_LOOK_DEFAULTS.symbol)), {
  prevClose: false,
  bodyShow: true, bodyUp: '#00c896', bodyDown: '#f0454a',
  borderShow: true, borderUp: '#00c896', borderDown: '#f0454a',
  wickShow: true, wickUp: '#00c896', wickDown: '#f0454a',
  lineSource: 'close', lineColor: '#00c896', lineWidth: 2, lineStyle: 'solid',
  areaSource: 'close', areaColor: '#00c896', areaWidth: 2, areaStyle: 'solid', areaTop: '#00c8962e', areaBottom: '#00c89600',
  // the other chart types (terminal/chart/types.js, 2026-10-13) — today's candle colours throughout
  barsPrevClose: false, barsUp: '#00c896', barsDown: '#f0454a', barsHlc: false, barsThin: true,
  hollowBodyShow: true, hollowBodyUp: '#00c896', hollowBodyDown: '#f0454a',
  hollowBorderShow: true, hollowBorderUp: '#00c896', hollowBorderDown: '#f0454a',
  hollowWickShow: true, hollowWickUp: '#00c896', hollowWickDown: '#f0454a',
  haPrevClose: false, haBodyShow: true, haBodyUp: '#00c896', haBodyDown: '#f0454a',
  haBorderShow: true, haBorderUp: '#00c896', haBorderDown: '#f0454a',
  haWickShow: true, haWickUp: '#00c896', haWickDown: '#f0454a',
  hlcHighColor: '#00c896', hlcHighWidth: 1, hlcHighStyle: 'solid', hlcLowColor: '#f0454a', hlcLowWidth: 1, hlcLowStyle: 'solid',
  hlcCloseColor: '#c9d1e0', hlcCloseWidth: 2, hlcCloseStyle: 'solid', hlcFillTop: '#00c8962e', hlcFillBottom: '#f0454a2e',
  baseSource: 'close', baseLevel: 50,
  baseTopColor: '#00c896', baseTopWidth: 2, baseTopStyle: 'solid', baseTopFill1: '#00c89647', baseTopFill2: '#00c8960d',
  baseBottomColor: '#f0454a', baseBottomWidth: 2, baseBottomStyle: 'solid', baseBottomFill1: '#f0454a0d', baseBottomFill2: '#f0454a47',
  colSource: 'close', colPrevClose: true, colUp: '#00c896b3', colDown: '#f0454ab3',
  hiloBodyShow: true, hiloBody: '#2962ff', hiloBorderShow: true, hiloBorder: '#2962ff', hiloLabelsShow: true, hiloLabels: '#2962ff',
  timezone: '',
});
// the new fields clean like the old ones
{
  const n = L.chartLookClean({ symbol: { baseLevel: 150, barsThin: 'x', hiloBody: '#123456', colSource: 'hl2', hlcCloseWidth: 9 } }).symbol;
  assert.strictEqual(n.baseLevel, 100, 'Base level is a share of the view, 0–100%');
  assert.strictEqual(n.barsThin, true); assert.strictEqual(n.hiloBody, '#123456'); assert.strictEqual(n.colSource, 'hl2');
  assert.strictEqual(n.hlcCloseWidth, 2);
}
// a part-1 look (no symbol section) and garbage → defaults; valid values kept
{
  const c = L.chartLookClean({ grid: { mode: 'none' } });
  assert.deepStrictEqual(c.symbol, JSON.parse(JSON.stringify(L.CHART_LOOK_DEFAULTS.symbol)));
  const g = L.chartLookClean({ symbol: { prevClose: 'yes', bodyShow: false, bodyUp: '#ffffff', lineSource: 'hlc3', lineWidth: 7,
    precision: 3, timezone: 'Mars/Base', areaTop: '#11223344' } });
  assert.ok(!('precision' in g.symbol), 'Precision is gone: a saved one is dropped, prices always show in full');
  assert.strictEqual(g.symbol.prevClose, false, 'not a boolean → default');
  assert.strictEqual(g.symbol.bodyShow, false);
  assert.strictEqual(g.symbol.bodyUp, '#ffffff');
  assert.strictEqual(g.symbol.lineSource, 'hlc3');
  assert.strictEqual(g.symbol.lineWidth, 2, 'width outside 1–4 → default');
  assert.strictEqual(g.symbol.timezone, '', 'unknown zone → the device');
  assert.strictEqual(g.symbol.areaTop, '#11223344');
  assert.strictEqual(L.chartLookClean({ symbol: { timezone: 'Asia/Tokyo' } }).symbol.timezone, 'Asia/Tokyo');
}
// cache key: appearance only
{
  const a = L.chartLookClean({}), b = L.chartLookClean({ symbol: { precision: 2, timezone: 'Etc/UTC' } }), c = L.chartLookClean({ symbol: { bodyUp: '#123456' } });
  assert.strictEqual(L.chartSymbolKey(a), L.chartSymbolKey(b), 'precision / timezone do not touch the candle image');
  assert.notStrictEqual(L.chartSymbolKey(a), L.chartSymbolKey(c));
}
// up / down
assert.strictEqual(L.chartIsUp({ o: 2, c: 1 }, { c: 0.5 }, true), true, 'previous close: 1 ≥ 0.5');
assert.strictEqual(L.chartIsUp({ o: 2, c: 1 }, { c: 0.5 }, false), false, 'open/close: 1 < 2');
assert.strictEqual(L.chartIsUp({ o: 1, c: 2 }, undefined, true), true, 'no previous bar → open/close');
// price sources
{
  const b = { o: 1, h: 4, l: 0, c: 2 };
  const want = { open: 1, high: 4, low: 0, close: 2, hl2: 2, hlc3: 2, ohlc4: 1.75, hlcc4: 2 };
  for (const [k, v] of Object.entries(want)) assert.strictEqual(L.chartSourceOf(b, k), v, k);
  assert.strictEqual(L.chartSourceOf(b, 'nope'), 2, 'unknown → close');
  assert.deepStrictEqual(L.CHART_PRICE_SOURCES.map((s) => s[1]), ['Open', 'High', 'Low', 'Close', '(H + L)/2', '(H + L + C)/3', '(O + H + L + C)/4', '(H + L + C + C)/4']);
}
// the candle painter
{
  const calls = [];
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (...a) => calls.push([k, ...a])), set: (o, k, v) => { o[k] = v; calls.push(['set', k, v]); return true; } });
  const s = L.chartLookClean({ symbol: { bodyUp: '#111111', borderUp: '#222222', wickUp: '#333333' } }).symbol;
  L.chartPaintCandle(ctx, 50, 8, 40, 20, 80, 30, true, s);
  const sets = calls.filter((c) => c[0] === 'set').map((c) => c[1] + '=' + c[2]);
  assert.ok(sets.includes('strokeStyle=#333333') && sets.includes('fillStyle=#111111') && sets.includes('strokeStyle=#222222'), sets.join());
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[1] === 46 && c[2] === 30 && c[3] === 8 && c[4] === 10), 'body box');
  assert.ok(calls.some((c) => c[0] === 'strokeRect' && c[1] === 46.5 && c[2] === 30.5 && c[3] === 7 && c[4] === 9), 'border inside the body');
  calls.length = 0;
  L.chartPaintCandle(ctx, 50, 8, 40, 20, 80, 30, false, Object.assign({}, s, { bodyShow: false, borderShow: true, wickShow: true }));
  assert.ok(!calls.some((c) => c[0] === 'fillRect'), 'hollow: no body fill');
  assert.strictEqual(calls.filter((c) => c[0] === 'moveTo').length, 2, 'hollow: the wick stops at the body (two segments)');
  calls.length = 0;
  L.chartPaintCandle(ctx, 50, 8, 40, 20, 80, 30, true, Object.assign({}, s, { wickShow: false, borderShow: false }));
  assert.ok(!calls.some((c) => c[0] === 'moveTo' || c[0] === 'strokeRect'), 'no wick, no border');
}
// no precision setting: every coin and pair shows its own full price, nobody can change it
assert.strictEqual(L.chartFmtPrice, undefined, 'no precision formatter');
assert.strictEqual(L.CHART_PRECISIONS, undefined, 'no precision list');
// time labels
{
  const t = Date.UTC(2026, 9, 11, 13, 5);
  assert.strictEqual(L.chartTimeLabel(t, '1H', 'Etc/UTC'), '13:05');
  assert.strictEqual(L.chartTimeLabel(t, '1H', 'Asia/Tokyo'), '22:05');
  assert.strictEqual(L.chartTimeLabel(Date.UTC(2026, 9, 11, 0, 0), '1H', 'Etc/UTC'), '00:00', 'midnight is 00, not 24');
  assert.strictEqual(L.chartTimeLabel(t, '1D', 'Etc/UTC'), '10/11');
  const d = new Date(t);
  assert.strictEqual(L.chartTimeLabel(t, '1H', ''), String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), 'device zone = today');
  assert.strictEqual(L.chartTimeLabel(t, '1H', 'Mars/Base'), L.chartTimeLabel(t, '1H', ''), 'unknown zone → device, no throw');
}
// timezone list
{
  const o = L.chartTzOptions(new Date(Date.UTC(2026, 0, 15)));
  assert.strictEqual(o[0][0], '', 'the device zone first');
  assert.ok(/^\(UTC([+-]\d{1,2}(:\d\d)?)?\) /.test(o[0][1]), 'labelled like the rest: ' + o[0][1]);
  assert.deepStrictEqual(o[1], ['Etc/UTC', 'UTC']);
  const dev = Intl.DateTimeFormat().resolvedOptions().timeZone;
  assert.ok(!o.slice(1).some((x) => x[0] === dev), 'the device zone is not listed twice');
  assert.ok(o.some((x) => x[0] === 'Asia/Tokyo' && x[1] === '(UTC+9) Tokyo'));
  // New York with its January offset. On a machine that is itself in New York, the city is the
  // device zone listed first (and never twice), so look there instead.
  if (dev === 'America/New_York') assert.ok(/^\(UTC-5\) /.test(o[0][1]), 'January offset: ' + o[0][1]);
  else assert.ok(o.some((x) => x[0] === 'America/New_York' && x[1] === '(UTC-5) New York'), 'January offset');
  const offs = o.slice(2).map((x) => x[1]);
  assert.ok(offs.length > 50, 'TradingView\'s city list');
  for (const id of L.CHART_TZ_IDS) assert.doesNotThrow(() => new Intl.DateTimeFormat('en-US', { timeZone: id }), id);
}
// line / area dashes = the drawing tools' (not the crosshair's finer dash)
assert.deepStrictEqual([L.chartLineDash('solid'), L.chartLineDash('dashed'), L.chartLineDash('dot')], [[], [8, 5], [2, 4]]);
console.log('chart-look-symbol: ok');
