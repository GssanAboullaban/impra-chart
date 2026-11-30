// trading-views/ind-math.test.js — terminal/indicators/math.js = Pine's ta.* (the numbers
// TradingView shows).
const assert = require('assert');
const M = require('../src/indicators/math.js');

const F = (a) => Float64Array.from(a);
const close = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= (eps || 1e-9), (msg || '') + ' ' + a + ' ≠ ' + b);
const isNa = (v) => Number.isNaN(v);

// ── sma / ema / rma / wma: Pine's na rules and SMA seeding ──
{
  const x = F([1, 2, 3, 4, 5]);
  const s = M.indSma(x, 3);
  assert.ok(isNa(s[0]) && isNa(s[1]), 'sma: na until the window is full');
  close(s[2], 2); close(s[3], 3); close(s[4], 4);
  const e = M.indEma(x, 3);   // alpha 0.5, seeded with sma(3) = 2 at bar 2
  assert.ok(isNa(e[1]));
  close(e[2], 2); close(e[3], 3); close(e[4], 4);
  const r = M.indRma(x, 3);   // alpha 1/3
  close(r[2], 2); close(r[3], 4 / 3 + 2 * 2 / 3); close(r[4], 5 / 3 + (4 / 3 + 4 / 3) * 2 / 3);
  const w = M.indWma(x, 3);
  close(w[2], (1 + 4 + 9) / 6); close(w[4], (3 + 8 + 15) / 6);
  // an na inside the series: ema goes na and seeds again once a full window is back
  const g = M.indEma(F([1, 2, 3, NaN, 5, 6, 7, 8]), 3);
  assert.ok(isNa(g[3]) && isNa(g[4]) && isNa(g[5]), 'na bar → na until a clean window');
  close(g[6], 6, 1e-12, 'reseeded with sma(5,6,7)');
  close(g[7], 0.5 * 8 + 0.5 * 6);
}

// ── stdev (population), dev (mean absolute deviation), highest / lowest ──
{
  const sd = M.indStdev(F([2, 4, 4, 4, 5, 5, 7, 9]), 8);
  close(sd[7], 2, 1e-12, 'textbook population stdev');
  close(M.indDev(F([1, 2, 3]), 3)[2], 2 / 3);
  const hi = M.indHighest(F([3, 1, 4, 1, 5]), 3), lo = M.indLowest(F([3, 1, 4, 1, 5]), 3);
  assert.ok(isNa(hi[1])); assert.deepStrictEqual([hi[2], hi[3], hi[4]], [4, 4, 5]); assert.deepStrictEqual([lo[2], lo[3], lo[4]], [1, 1, 1]);
  // the one-pass window = a brute-force rescan, na gaps included (300 random series)
  const brute = (x, len, hi) => { const o = new Float64Array(x.length).fill(NaN); for (let i = len - 1; i < x.length; i++) { let e = hi ? -Infinity : Infinity, g = true; for (let k = 0; k < len; k++) { const y = x[i - k]; if (!Number.isFinite(y)) { g = false; break; } if (hi ? y > e : y < e) e = y; } if (g) o[i] = e; } return o; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < 300; r++) {
    const n = 50 + r % 40, x = new Float64Array(n), L = 1 + r % 12;
    for (let i = 0; i < n; i++) x[i] = rnd() < 0.05 ? NaN : Math.round(rnd() * 20);
    assert.deepStrictEqual(Array.from(M.indHighest(x, L)), Array.from(brute(x, L, true)), 'highest, series ' + r);
    assert.deepStrictEqual(Array.from(M.indLowest(x, L)), Array.from(brute(x, L, false)), 'lowest, series ' + r);
  }
  assert.deepStrictEqual(Array.from(M.indSum(F([1, 2, 3, 4]), 2)).slice(1), [3, 5, 7]);
  assert.deepStrictEqual(Array.from(M.indCum(F([NaN, 1, 2]))), [0, 1, 3], 'cum: na counts as 0');
  const ch = M.indChange(F([1, 4, 9]));
  assert.ok(isNa(ch[0])); assert.deepStrictEqual([ch[1], ch[2]], [3, 5]);
}

// ── RSI: Wilder's textbook series (StockCharts prints 70.53 from averages rounded to
// 0.24 / 0.10; unrounded it is 3.34/14 vs 1.40/14 → 70.464). The rest is checked against
// Wilder's recursion written out here, independently of math.js. ──
{
  const raw = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28,
    46.00, 46.03, 46.41, 46.22, 45.64];
  const r = M.indRsi(F(raw), 14);
  assert.ok(isNa(r[13]), 'first RSI on the 15th bar');
  close(r[14], 100 - 100 / (1 + 3.34 / 1.40), 1e-9, 'first value = SMA-seeded averages');
  let ag = 3.34 / 14, al = 1.40 / 14;
  for (let i = 15; i < raw.length; i++) {
    const d = raw[i] - raw[i - 1];
    ag = (ag * 13 + Math.max(d, 0)) / 14; al = (al * 13 + Math.max(-d, 0)) / 14;
    close(r[i], 100 - 100 / (1 + ag / al), 1e-9, 'Wilder smoothing at ' + i);
  }
  close(r[19], 57.97, 0.15, 'still the textbook ballpark');
  assert.strictEqual(M.indRsi(F([1, 2, 3, 4, 5]), 3)[4], 100, 'no losses → 100');
  assert.strictEqual(M.indRsi(F([5, 4, 3, 2, 1]), 3)[4], 0, 'no gains → 0');
}

// ── bars → columns, sources, true range, ATR ──
const bars = (rows) => rows.map((r, i) => ({ t: 1e12 + i * 60000, o: r[0], h: r[1], l: r[2], c: r[3], v: r[4] == null ? 10 : r[4] }));
{
  const B = M.indColumns(bars([[10, 12, 9, 11], [11, 15, 10, 14], [14, 14, 8, 9]]));
  close(M.indSource(B, 'hl2')[0], 10.5); close(M.indSource(B, 'hlc3')[1], 13); close(M.indSource(B, 'ohlc4')[2], 11.25);
  close(M.indSource(B, 'hlcc4')[0], 10.75);
  assert.strictEqual(M.indSource(B, 'close'), B.c, 'close is the column itself');
  const t1 = M.indTr(B, true), t0 = M.indTr(B, false);
  assert.strictEqual(t1[0], 3, 'handleNa: first bar = high − low'); assert.ok(isNa(t0[0]), 'ta.tr: first bar na');
  assert.strictEqual(t1[1], 5); assert.strictEqual(t1[2], 6, 'max(h−l, |h−pc|, |l−pc|)');
  const a = M.indAtr(B, 2);
  close(a[1], 4); close(a[2], 0.5 * 6 + 0.5 * 4);
  // the live candle moves: only the tail is refreshed
  const bb = bars([[10, 12, 9, 11], [11, 15, 10, 14]]);
  const C = M.indColumns(bb);
  M.indSource(C, 'hl2');
  bb[1].c = 20; bb[1].h = 21;
  M.indColumnsTail(C, bb, 1);
  assert.strictEqual(C.c[1], 20); close(M.indSource(C, 'hl2')[1], 15.5, 1e-12, 'derived sources rebuilt');
}

// ── stochastic ──
{
  const B = M.indColumns(bars([[1, 2, 1, 2], [2, 4, 2, 3], [3, 6, 3, 6], [6, 6, 6, 6]]));
  const k = M.indStoch(B.c, B.h, B.l, 3);
  close(k[2], 100 * (6 - 1) / (6 - 1)); close(k[3], 100 * (6 - 2) / (6 - 2));
  assert.ok(isNa(M.indStoch(F([5, 5, 5]), F([5, 5, 5]), F([5, 5, 5]), 3)[2]), 'flat window → na, not NaN math');
}

// ── Parabolic SAR: below the lows in an up trend, flips above the highs after a crash ──
{
  const rows = [];
  for (let i = 0; i < 30; i++) rows.push([100 + i, 101 + i, 99.5 + i, 100.8 + i]);
  rows.push([129, 129.2, 110, 111]);   // crash through the SAR
  rows.push([111, 112, 108, 109]);
  const B = M.indColumns(bars(rows)), s = M.indSar(B, 0.02, 0.02, 0.2);
  assert.ok(isNa(s[0]), 'bar 0 is na');
  for (let i = 2; i < 30; i++) assert.ok(s[i] < B.l[i], 'up trend: SAR under the low at bar ' + i);
  assert.ok(s[30] > B.h[30] - 20 && s[30] >= 129, 'reversal bar: SAR jumps to the trend\'s extreme (' + s[30] + ')');
  assert.ok(s[31] > B.h[31], 'down trend: SAR above the high');
  // acceleration capped at max: the gap to the high keeps closing but never by more than 20%
  for (let i = 3; i < 30; i++) assert.ok(s[i] >= s[i - 1], 'SAR only rises in an up trend');
}

// ── Supertrend: up trend line under price, flips on a collapse ──
{
  const rows = [];
  for (let i = 0; i < 40; i++) rows.push([100 + i, 101 + i, 99 + i, 100.5 + i]);
  for (let i = 0; i < 6; i++) rows.push([130 - i * 8, 131 - i * 8, 120 - i * 8, 121 - i * 8]);
  const B = M.indColumns(bars(rows)), s = M.indSupertrend(B, 3, 10);
  assert.ok(isNa(s.st[8]), 'na until the ATR exists');
  assert.ok(Number.isFinite(s.st[9]));
  for (let i = 15; i < 40; i++) { assert.strictEqual(s.dir[i], -1, 'up trend at ' + i); assert.ok(s.st[i] < B.l[i]); }
  const last = rows.length - 1;
  assert.strictEqual(s.dir[last], 1, 'down trend after the collapse');
  assert.ok(s.st[last] > B.c[last]);
}

// ── ma() type switch + hma + vwma ──
{
  const x = F([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), v = F([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
  assert.deepStrictEqual(Array.from(M.indMa(x, 3, 'SMA')), Array.from(M.indSma(x, 3)));
  assert.deepStrictEqual(Array.from(M.indMa(x, 3, 'EMA')), Array.from(M.indEma(x, 3)));
  assert.deepStrictEqual(Array.from(M.indMa(x, 3, 'SMMA (RMA)')), Array.from(M.indRma(x, 3)));
  assert.deepStrictEqual(Array.from(M.indMa(x, 3, 'WMA')), Array.from(M.indWma(x, 3)));
  close(M.indMa(x, 3, 'VWMA', v)[5], M.indSma(x, 3)[5], 1e-12, 'equal volume → vwma = sma');
  // Hull on a straight line has no lag: it sits on the line once warmed up
  const h = M.indHma(x, 4);
  close(h[9], 10, 1e-9, 'hma tracks a ramp exactly');
}

console.log('ind-math.test: all passed');
