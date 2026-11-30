// trading-views/chart-look-scales.test.js — the Scales and lines tab's model.
const assert = require('assert');
const L = require('../src/chart/look.js');
assert.deepStrictEqual(JSON.parse(JSON.stringify(L.CHART_LOOK_DEFAULTS.labels)), {
  currencyUnit: 'hidden', noOverlap: false, plusButton: true, countdown: true,
  symbol: 'valueLine', highLow: 'hidden', highLowColor: '#9598a1',
  bidAsk: 'valueLine', bidColor: '#00c896', askColor: '#f0454a', indicators: 'value',   // TradingView's default (2026-10-13)
});
assert.deepStrictEqual(JSON.parse(JSON.stringify(L.CHART_LOOK_DEFAULTS.time)), { dayOfWeek: false, dateFormat: 'auto', hours: '24', pinLeft: false });
{
  const c = L.chartLookClean({ labels: { symbol: 'value', highLow: 'nope', countdown: 0, bidColor: '#123456' }, time: { hours: '12', dateFormat: 'yyyy-MM-dd' } });
  assert.strictEqual(c.labels.symbol, 'value'); assert.strictEqual(c.labels.highLow, 'hidden'); assert.strictEqual(c.labels.countdown, true);
  assert.strictEqual(c.labels.bidColor, '#123456'); assert.strictEqual(c.time.hours, '12'); assert.strictEqual(c.time.dateFormat, 'yyyy-MM-dd');
  assert.deepStrictEqual(L.chartLookClean({ grid: { mode: 'none' } }).labels, JSON.parse(JSON.stringify(L.CHART_LOOK_DEFAULTS.labels)), 'older looks → defaults');
}
// time labels
{
  const t = Date.UTC(1997, 8, 29, 13, 5), U = 'Etc/UTC';
  assert.strictEqual(L.chartTimeLabel(t, '1H', U), '13:05', 'part 2 behaviour unchanged');
  assert.strictEqual(L.chartTimeLabel(t, '1D', U), '9/29');
  assert.strictEqual(L.chartTimeLabel(t, '1H', U, { hours: '12' }), '1:05 PM');
  assert.strictEqual(L.chartTimeLabel(Date.UTC(1997, 8, 29, 0, 5), '1H', U, { hours: '12' }), '12:05 AM');
  assert.strictEqual(L.chartTimeLabel(Date.UTC(1997, 8, 29, 12, 0), '1H', U, { hours: '12' }), '12:00 PM');
  assert.strictEqual(L.chartTimeLabel(t, '1H', U, { dayOfWeek: true }), 'Mon 13:05');
  const want = { 'auto': '9/29', "dd MMM 'yy": "29 Sep '97", 'MMM dd, yyyy': 'Sep 29, 1997', 'yyyy-MM-dd': '1997-09-29',
    'dd.MM.yyyy': '29.09.1997', 'dd/MM/yyyy': '29/09/1997', 'MM/dd/yyyy': '09/29/1997' };
  for (const [f, s] of Object.entries(want)) assert.strictEqual(L.chartTimeLabel(t, '1D', U, { dateFormat: f }), s, f);
  assert.deepStrictEqual(L.CHART_DATE_FORMATS.map((x) => x[1]), Object.values(want), 'the dropdown shows the sample date');
  assert.strictEqual(L.chartTimeLabel(t, '1W', U, { dateFormat: 'yyyy-MM-dd', dayOfWeek: true }), 'Mon 1997-09-29');
  assert.strictEqual(L.chartTimeLabel(t, '1H', U, { dateFormat: 'yyyy-MM-dd', crosshair: true }), '1997-09-29 13:05', 'crosshair shows the date once a format is chosen');
  assert.strictEqual(L.chartTimeLabel(t, '1H', U, { crosshair: true }), '13:05', 'today\'s crosshair: time only');
  assert.strictEqual(L.chartTimeLabel(t, '1H', 'Asia/Tokyo', { hours: '12', dayOfWeek: true }), 'Mon 10:05 PM');
}
// tag layout
{
  const out = L.chartTagLayout([{ y: 100, h: 18 }, { y: 104, h: 16 }, { y: 50, h: 18 }], 20, 300, 1);
  const ys = out.map((t) => t.ly);
  assert.strictEqual(ys[2], 50, 'a free tag keeps its place');
  assert.ok(ys[1] - ys[0] >= (18 + 16) / 2 + 1, 'no overlap: ' + ys);
  assert.ok(ys[0] <= 100 && ys[1] >= 104, 'pushed apart around their own prices');
  const edge = L.chartTagLayout([{ y: 295, h: 18 }, { y: 296, h: 18 }], 20, 300, 1).map((t) => t.ly);
  assert.ok(Math.max(...edge) + 9 <= 300 && edge[1] - edge[0] >= 19, 'stays inside the plot: ' + edge);
}
assert.strictEqual(L.chartWithAlpha('#00c896', 0.5), 'rgba(0,200,150,0.5)');
assert.strictEqual(L.chartWithAlpha('#00c89680', 0.5), 'rgba(0,200,150,0.251)');
assert.strictEqual(L.chartQuoteCcy('EUR/USD'), 'USD'); assert.strictEqual(L.chartQuoteCcy('BTC/USDT'), 'USDT'); assert.strictEqual(L.chartQuoteCcy('XAUUSD'), '');
console.log('chart-look-scales: ok');
