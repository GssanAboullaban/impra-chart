// trading-views/chart-trading-model.test.js — the Trading tab's model and pure helpers
// (terminal/chart/trading.js).
const assert = require('assert');
const T = require('../src/chart/trading.js');

// ── defaults = today, except TradingView's executions + bracket money ──
assert.deepStrictEqual(JSON.parse(JSON.stringify(T.CHART_TRADING_DEFAULTS)), {
  buySell: true, instant: false, sound: false, notify: 'all',
  positions: true, positionsPL: true, plFormat: 'pipsMoney',
  orders: true, bracketFormat: 'pipsMoney',
  executions: true, execLabels: false, extendLines: true, align: 'left',   // history = lines; boxes on hover
});
assert.deepStrictEqual(T.CHART_PL_FORMATS.map((f) => f[0]), ['pipsMoney', 'money', 'pips', 'percent']);

// ── clean: field by field, unknown dropped, instant never read from storage ──
{
  const c = T.chartTradingClean({ buySell: false, notify: 'rejections', plFormat: 'percent', align: 'right', sound: 'yes', instant: true, junk: 1 });
  assert.strictEqual(c.buySell, false); assert.strictEqual(c.notify, 'rejections');
  assert.strictEqual(c.plFormat, 'percent'); assert.strictEqual(c.align, 'right');
  assert.strictEqual(c.sound, false, 'not a boolean → default');
  assert.strictEqual(c.instant, false, 'instant lives in nx.orderPanel.oneClick, never here');
  assert.ok(!('junk' in c));
  assert.deepStrictEqual(T.chartTradingClean(null), JSON.parse(JSON.stringify(T.CHART_TRADING_DEFAULTS)));
  assert.strictEqual(T.chartTradingClean({ align: 'middle' }).align, 'left');
  assert.notStrictEqual(T.chartTradingClean(null), T.chartTradingClean(null), 'a fresh object every time');
}

// ── load / save (a fake storage), save strips instant ──
{
  const mem = {};
  const st = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  assert.deepStrictEqual(T.chartTradingLoad(st), T.chartTradingClean(null), 'nothing saved → defaults');
  const t = T.chartTradingClean({ orders: false, align: 'center' });
  t.instant = true;
  assert.strictEqual(T.chartTradingSave(st, t), true);
  const saved = JSON.parse(mem[T.CHART_TRADING_KEY]);
  assert.ok(!('instant' in saved), 'instant is not saved here');
  assert.strictEqual(saved.orders, false);
  const back = T.chartTradingLoad(st);
  assert.strictEqual(back.orders, false); assert.strictEqual(back.align, 'center'); assert.strictEqual(back.instant, false);
  mem[T.CHART_TRADING_KEY] = '{not json';
  assert.deepStrictEqual(T.chartTradingLoad(st), T.chartTradingClean(null), 'broken JSON → defaults');
  const boom = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
  assert.deepStrictEqual(T.chartTradingLoad(boom), T.chartTradingClean(null));
  assert.strictEqual(T.chartTradingSave(boom, t), false, 'storage refuses → false, no throw');
}

// ── P&L text: today's "Pips and money" exactly, and the three TradingView formats ──
{
  const v = { pips: 12.34, usd: 12.3, pct: 0.114 };
  assert.strictEqual(T.chartPlText('pipsMoney', v), 'Pips: 12.3 │ +$12.30');
  assert.strictEqual(T.chartPlText('money', v), '+$12.30');
  assert.strictEqual(T.chartPlText('pips', v), 'Pips: 12.3');
  assert.strictEqual(T.chartPlText('percent', v), '+0.11%');
  const n = { pips: -7.06, usd: -7.5, pct: -0.25 };
  assert.strictEqual(T.chartPlText('pipsMoney', n), 'Pips: -7.1 │ -$7.50');
  assert.strictEqual(T.chartPlText('percent', n), '-0.25%');
  assert.strictEqual(T.chartPlText('nonsense', v), 'Pips: 12.3 │ +$12.30', 'unknown → today');
  assert.strictEqual(T.chartPlText('pipsMoney', { pips: NaN, usd: NaN, pct: NaN }), 'Pips: — │ —', 'no price yet → dashes, never NaN');
  assert.strictEqual(T.chartPlText('percent', { pct: undefined }), '—');
}

// ── alignment geometry: one anchor, every label on it ──
{
  const pL = 8, plotR = 700;
  assert.strictEqual(T.chartTradeAnchorX('left', pL, plotR), 8, 'left = the plot edge (today)');
  assert.strictEqual(T.chartTradeAnchorX('right', pL, plotR), 700 - T.CHART_TRADE_TAIL);
  assert.strictEqual(T.chartTradeAnchorX('center', pL, plotR), 354);
  assert.strictEqual(T.chartTradeAnchorX('bogus', 7.6, plotR), 8, 'unknown → left, rounded like today');
  assert.strictEqual(T.chartTradePillX('left', 8, 120), 8);
  assert.strictEqual(T.chartTradePillX('right', 674, 120), 554, 'right edges line up on the anchor');
  assert.strictEqual(T.chartTradePillX('center', 354, 121), 294, 'centres line up');
  // Right alignment: the pill + the ✕ (4px gap + 18px) never cross the price scale.
  const a = T.chartTradeAnchorX('right', pL, plotR), w = 230, px = T.chartTradePillX('right', a, w);
  assert.ok(px + w + 4 + 18 <= plotR, 'pill + ✕ stay inside the plot');
}

// ── the line either side of a label ──
{
  assert.deepStrictEqual(T.chartTradeLineSegs(true, 8, 700, 8, 120), [[122, 700]], 'left alignment: today exactly');
  assert.deepStrictEqual(T.chartTradeLineSegs(false, 8, 700, 8, 120), [[122, 700]], 'extend means nothing at the left edge');
  assert.deepStrictEqual(T.chartTradeLineSegs(true, 8, 700, 500, 640), [[8, 498], [642, 700]]);
  assert.deepStrictEqual(T.chartTradeLineSegs(false, 8, 700, 500, 640), [[642, 700]], 'not extended: label → price scale only');
  assert.deepStrictEqual(T.chartTradeLineSegs(true, 8, 700, 500, 699), [[8, 498]], 'no zero-length right piece');
}

// ── trade history on the chart: the closed trades that cross what is on screen ──
// (each is drawn exactly like a History row clicked today — entry + exit pills)
{
  const iso = (t) => new Date(t).toISOString();
  const rows = [
    { id: 1, opened_at: iso(100), closed_at: iso(200) },     // over before the view starts
    { id: 4, opened_at: iso(900), closed_at: iso(1200) },    // runs past the right edge
    { id: 2, opened_at: iso(150), closed_at: iso(450) },     // starts before the view, closes inside
    { id: 3, opened_at: 500, closed_at: 600 },               // inside (times as numbers: a live close)
    { id: 5, opened_at: iso(1300), closed_at: iso(1400) },   // after the view
    { id: 6, opened_at: 'garbage', closed_at: iso(500) },    // unreadable → never drawn
    null,
  ];
  assert.deepStrictEqual(T.chartTradesInView(rows, 400, 1000).map((r) => r.id), [2, 3, 4], 'only what crosses the view, oldest close first (newest on top)');
  assert.deepStrictEqual(T.chartTradesInView(rows, 400, Infinity).map((r) => r.id), [2, 3, 4, 5], 'a view up to now takes everything after');
  assert.deepStrictEqual(T.chartTradesInView(rows, 1500, 2000), [], 'nothing on screen → nothing piled at the edges');
  assert.deepStrictEqual(T.chartTradesInView(null, 0, 1), []);
  assert.strictEqual(T.chartTradesInView(rows, 400, 1000)[0], rows[2], 'the rows themselves, untouched');
}

// ── how far the cursor is from a trade's line (hovering a line shows its boxes) ──
{
  assert.strictEqual(T.chartDistToSegment(5, 3, 0, 0, 10, 0), 3, 'above the middle');
  assert.strictEqual(T.chartDistToSegment(-4, 3, 0, 0, 10, 0), 5, 'past an end → to that end');
  assert.strictEqual(T.chartDistToSegment(13, 4, 0, 0, 10, 0), 5);
  assert.ok(Math.abs(T.chartDistToSegment(0, 10, 0, 0, 10, 10) - Math.SQRT2 * 5) < 1e-9, 'a sloped line');
  assert.strictEqual(T.chartDistToSegment(2, 2, 1, 1, 1, 1), Math.SQRT2, 'a line of zero length = a point');
  assert.strictEqual(T.chartDistToSegment(NaN, 0, 0, 0, 1, 1), Infinity, 'no cursor → never hovered');
}

// ── the chime: never throws, throttled, silent without audio ──
{
  assert.strictEqual(T.chartChime({ AudioContext: null, now: 1000 }), false, 'no audio in this browser → nothing, no throw');
  const made = [];
  function FakeAC() {
    this.currentTime = 0; this.state = 'running'; this.destination = {};
    this.createOscillator = () => { const o = { frequency: { setValueAtTime() {} }, connect() { return this; }, start() {}, stop() {}, type: '' }; made.push(o); return o; };
    this.createGain = () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect() { return this; } });
    this.resume = () => Promise.resolve();
  }
  T.chartChimeReset();
  assert.strictEqual(T.chartChime({ AudioContext: FakeAC, now: 5000 }), true);
  const n1 = made.length;
  assert.ok(n1 >= 2, 'two tones');
  assert.strictEqual(T.chartChime({ AudioContext: FakeAC, now: 5100 }), false, 'within 250 ms → one chime only');
  assert.strictEqual(made.length, n1);
  assert.strictEqual(T.chartChime({ AudioContext: FakeAC, now: 5400 }), true);
  function BadAC() { throw new Error('not allowed'); }
  T.chartChimeReset();
  assert.strictEqual(T.chartChime({ AudioContext: BadAC, now: 9000 }), false, 'a refusing browser → false, no throw');
}
console.log('chart-trading-model: ok');
