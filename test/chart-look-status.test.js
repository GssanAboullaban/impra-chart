// trading-views/chart-look-status.test.js — the Status line tab's model (terminal/chart/look.js).
const assert = require('assert');
const L = require('../src/chart/look.js');
assert.deepStrictEqual(JSON.parse(JSON.stringify(L.CHART_LOOK_DEFAULTS.status)), {
  logo: true, title: true, titleMode: 'ticker', values: true, barChange: true, dayChange: false, volume: false,
  indTitles: true, indInputs: true, indValues: true, background: true, bgColor: '#080b10b3',
});
{
  const c = L.chartLookClean({ status: { logo: false, titleMode: 'description', volume: 'yes', bgColor: 'red' } });
  assert.strictEqual(c.status.logo, false); assert.strictEqual(c.status.titleMode, 'description');
  assert.strictEqual(c.status.volume, false, 'not a boolean → default'); assert.strictEqual(c.status.bgColor, '#080b10b3');
  assert.deepStrictEqual(L.chartLookClean({}).status, JSON.parse(JSON.stringify(L.CHART_LOOK_DEFAULTS.status)), 'older looks → defaults');
  assert.strictEqual(L.chartLookClean({ status: { titleMode: 'tickerDesc' } }).status.titleMode, 'tickerDesc');
}
// day key in a zone
assert.strictEqual(L.chartDayKey(Date.UTC(2026, 9, 11, 23, 30), 'Etc/UTC'), '2026-10-11');
assert.strictEqual(L.chartDayKey(Date.UTC(2026, 9, 11, 23, 30), 'Asia/Tokyo'), '2026-10-12');
// volume
assert.deepStrictEqual([999, 1234, 4500000, 7890000000, 0].map(L.chartFmtVol), ['999', '1.23K', '4.5M', '7.89B', '0']);
// previous day's close
{
  const H = 3600e3, d0 = Date.UTC(2026, 9, 10, 20);
  const bars = [{ t: d0, c: 1 }, { t: d0 + 2 * H, c: 2 }, { t: d0 + 4 * H, c: 3 }, { t: d0 + 5 * H, c: 4 }];   // 20:00, 22:00 (day 10), 00:00, 01:00 (day 11)
  assert.strictEqual(L.chartPrevDayClose(bars, 'Etc/UTC'), 2, 'the last bar of the previous day');
  assert.strictEqual(L.chartPrevDayClose(bars.slice(2), 'Etc/UTC'), null, 'no previous day loaded → null');
  assert.strictEqual(L.chartPrevDayClose([], 'Etc/UTC'), null);
}
console.log('chart-look-status: ok');
