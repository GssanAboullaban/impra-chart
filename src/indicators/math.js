// terminal/indicators/math.js — TradingView's Pine `ta.*` functions over whole bar
// series, so every indicator is the same number TradingView shows. A series is a
// Float64Array the length of the bars; NaN is Pine's `na`.
//
// Pine rules kept on purpose (they decide the first values a chart shows):
//  · sma / wma / stdev / highest / lowest / sum: na until `len` valid values are in the window
//  · ema / rma: seeded with the SMA of the first full window, then recursive; an na input
//    makes that bar na and the next valid window seeds again (Pine's `na(sum[1]) ? sma : …`)
//  · stdev is the population one (Pine's default `biased = true`)
//
// Loaded by trading.html as <script src="/terminal/indicators/math.js"> (globals) and
// by tests as require('../terminal/indicators/math.js').
(function (root) {
  const NA = NaN;
  const ok = Number.isFinite;
  const arr = (n) => new Float64Array(n).fill(NA);

  // ── bars → columns ─────────────────────────────────────────────────────
  // One column object per bar list: o h l c v t + the derived sources.
  function indColumns(bars) {
    const n = bars.length, o = new Float64Array(n), h = new Float64Array(n), l = new Float64Array(n),
      c = new Float64Array(n), v = new Float64Array(n), t = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const b = bars[i];
      o[i] = b.o; h[i] = b.h; l[i] = b.l; c[i] = b.c; v[i] = Number(b.v) || 0; t[i] = b.t;
    }
    return { n, o, h, l, c, v, t };
  }
  // Update the last `k` bars of a column object in place (the live candle moves).
  function indColumnsTail(B, bars, k) {
    for (let i = Math.max(0, B.n - k); i < B.n; i++) {
      const b = bars[i];
      B.o[i] = b.o; B.h[i] = b.h; B.l[i] = b.l; B.c[i] = b.c; B.v[i] = Number(b.v) || 0; B.t[i] = b.t;
    }
    B._src = null;
  }
  // TradingView's sources: open high low close hl2 hlc3 ohlc4 hlcc4.
  const SOURCES = ['open', 'high', 'low', 'close', 'hl2', 'hlc3', 'ohlc4', 'hlcc4'];
  function indSource(B, name) {
    if (!B._src) B._src = {};
    if (B._src[name]) return B._src[name];
    const n = B.n;
    let out;
    switch (name) {
      case 'open': out = B.o; break;
      case 'high': out = B.h; break;
      case 'low': out = B.l; break;
      case 'hl2': out = new Float64Array(n); for (let i = 0; i < n; i++) out[i] = (B.h[i] + B.l[i]) / 2; break;
      case 'hlc3': out = new Float64Array(n); for (let i = 0; i < n; i++) out[i] = (B.h[i] + B.l[i] + B.c[i]) / 3; break;
      case 'ohlc4': out = new Float64Array(n); for (let i = 0; i < n; i++) out[i] = (B.o[i] + B.h[i] + B.l[i] + B.c[i]) / 4; break;
      case 'hlcc4': out = new Float64Array(n); for (let i = 0; i < n; i++) out[i] = (B.h[i] + B.l[i] + B.c[i] + B.c[i]) / 4; break;
      default: out = B.c;
    }
    B._src[name] = out;
    return out;
  }

  // ── windows ────────────────────────────────────────────────────────────
  // Rolling sum over `len` values; na while the window holds an na or is short.
  function sum(x, len) {
    const n = x.length, out = arr(n);
    len = Math.max(1, len | 0);
    let s = 0, bad = 0;
    for (let i = 0; i < n; i++) {
      if (ok(x[i])) s += x[i]; else bad++;
      if (i >= len) { const y = x[i - len]; if (ok(y)) s -= y; else bad--; }
      if (i >= len - 1 && bad === 0) out[i] = s;
    }
    return out;
  }
  function sma(x, len) {
    len = Math.max(1, len | 0);
    const s = sum(x, len);
    for (let i = 0; i < s.length; i++) if (ok(s[i])) s[i] /= len;
    return s;
  }
  // Recursive average with Pine's SMA seed (ema: alpha 2/(len+1), rma: 1/len).
  function recursive(x, len, alpha) {
    const n = x.length, out = arr(n), seed = sma(x, len);
    let prev = NA;
    for (let i = 0; i < n; i++) {
      if (!ok(prev)) { prev = seed[i]; out[i] = prev; continue; }
      if (!ok(x[i])) { prev = NA; continue; }
      prev = alpha * x[i] + (1 - alpha) * prev;
      out[i] = prev;
    }
    return out;
  }
  function ema(x, len) { len = Math.max(1, len | 0); return recursive(x, len, 2 / (len + 1)); }
  function rma(x, len) { len = Math.max(1, len | 0); return recursive(x, len, 1 / len); }
  function wma(x, len) {
    len = Math.max(1, len | 0);
    const n = x.length, out = arr(n), norm = len * (len + 1) / 2;
    for (let i = len - 1; i < n; i++) {
      let s = 0, good = true;
      for (let k = 0; k < len; k++) { const y = x[i - k]; if (!ok(y)) { good = false; break; } s += y * (len - k); }
      if (good) out[i] = s / norm;
    }
    return out;
  }
  function vwma(x, v, len) {
    const n = x.length, xv = new Float64Array(n);
    for (let i = 0; i < n; i++) xv[i] = x[i] * v[i];
    const a = sma(xv, len), b = sma(v, len), out = arr(n);
    for (let i = 0; i < n; i++) if (ok(a[i]) && ok(b[i]) && b[i] !== 0) out[i] = a[i] / b[i];
    return out;
  }
  // Hull: wma(2·wma(x, len/2) − wma(x, len), √len).
  function hma(x, len) {
    len = Math.max(1, len | 0);
    const a = wma(x, Math.max(1, Math.floor(len / 2))), b = wma(x, len), n = x.length, d = arr(n);
    for (let i = 0; i < n; i++) if (ok(a[i]) && ok(b[i])) d[i] = 2 * a[i] - b[i];
    return wma(d, Math.max(1, Math.floor(Math.sqrt(len))));
  }
  // Population standard deviation over the window (Pine's ta.stdev).
  function stdev(x, len) {
    len = Math.max(1, len | 0);
    const n = x.length, out = arr(n), m = sma(x, len);
    for (let i = len - 1; i < n; i++) {
      if (!ok(m[i])) continue;
      let s = 0;
      for (let k = 0; k < len; k++) { const d = x[i - k] - m[i]; s += d * d; }
      out[i] = Math.sqrt(s / len);
    }
    return out;
  }
  // Mean absolute deviation (Pine's ta.dev, the CCI's divisor).
  function dev(x, len) {
    len = Math.max(1, len | 0);
    const n = x.length, out = arr(n), m = sma(x, len);
    for (let i = len - 1; i < n; i++) {
      if (!ok(m[i])) continue;
      let s = 0;
      for (let k = 0; k < len; k++) s += Math.abs(x[i - k] - m[i]);
      out[i] = s / len;
    }
    return out;
  }
  // Highest / lowest over the window in one pass (a monotonic queue of candidates), not a
  // rescan per bar: Ichimoku's three windows on 5,000 bars went 1.6 → ~0.3 ms (measured).
  // An na empties the queue — no window that holds it, nor any value before it, counts again.
  function extreme(x, len, hi) {
    len = Math.max(1, len | 0);
    const n = x.length, out = arr(n), q = new Int32Array(n);
    let h = 0, t = 0, lastBad = -1;
    for (let i = 0; i < n; i++) {
      const y = x[i];
      if (!ok(y)) { lastBad = i; h = t = 0; continue; }
      while (t > h && (hi ? x[q[t - 1]] <= y : x[q[t - 1]] >= y)) t--;
      q[t++] = i;
      while (q[h] <= i - len) h++;
      if (i >= len - 1 && i - lastBad >= len) out[i] = x[q[h]];
    }
    return out;
  }
  const highest = (x, len) => extreme(x, len, true);
  const lowest = (x, len) => extreme(x, len, false);
  function change(x, k) {
    k = k == null ? 1 : k;
    const n = x.length, out = arr(n);
    for (let i = k; i < n; i++) out[i] = x[i] - x[i - k];
    return out;
  }
  // ta.tr(handleNa): the first bar is high − low when handleNa, else na.
  function tr(B, handleNa) {
    const n = B.n, out = arr(n);
    for (let i = 0; i < n; i++) {
      if (i === 0) { if (handleNa) out[i] = B.h[i] - B.l[i]; continue; }
      const pc = B.c[i - 1];
      out[i] = Math.max(B.h[i] - B.l[i], Math.abs(B.h[i] - pc), Math.abs(B.l[i] - pc));
    }
    return out;
  }
  const atr = (B, len) => rma(tr(B, true), len);
  function rsi(x, len) {
    const n = x.length, up = arr(n), dn = arr(n);
    for (let i = 1; i < n; i++) { const d = x[i] - x[i - 1]; if (ok(d)) { up[i] = Math.max(d, 0); dn[i] = -Math.min(d, 0); } }
    const u = rma(up, len), d = rma(dn, len), out = arr(n);
    for (let i = 0; i < n; i++) {
      if (!ok(u[i]) || !ok(d[i])) continue;
      out[i] = d[i] === 0 ? 100 : u[i] === 0 ? 0 : 100 - 100 / (1 + u[i] / d[i]);
    }
    return out;
  }
  // 100 · (src − lowest(low)) / (highest(high) − lowest(low)); na on a flat window.
  function stoch(src, hi, lo, len) {
    const H = highest(hi, len), L = lowest(lo, len), n = src.length, out = arr(n);
    for (let i = 0; i < n; i++) { const r = H[i] - L[i]; if (ok(r) && r !== 0 && ok(src[i])) out[i] = 100 * (src[i] - L[i]) / r; }
    return out;
  }
  // ta.cum: na counts as 0.
  function cum(x) {
    const n = x.length, out = new Float64Array(n);
    let s = 0;
    for (let i = 0; i < n; i++) { if (ok(x[i])) s += x[i]; out[i] = s; }
    return out;
  }
  // TradingView's "MA type" choices. `v` (volume) for VWMA.
  const MA_TYPES = ['SMA', 'EMA', 'SMMA (RMA)', 'WMA', 'VWMA'];
  function ma(x, len, type, v) {
    switch (type) {
      case 'EMA': return ema(x, len);
      case 'SMMA (RMA)': case 'RMA': return rma(x, len);
      case 'WMA': return wma(x, len);
      case 'VWMA': return vwma(x, v, len);
      default: return sma(x, len);
    }
  }

  // ── Parabolic SAR — TradingView's reference script for ta.sar, line by line ──
  function sar(B, start, inc, max) {
    const n = B.n, out = arr(n);
    let result = NA, maxMin = NA, acc = NA, isBelow = false;
    for (let i = 1; i < n; i++) {
      let first = false;
      if (i === 1) {
        if (B.c[1] > B.c[0]) { isBelow = true; maxMin = B.h[1]; result = B.l[0]; }
        else { isBelow = false; maxMin = B.l[1]; result = B.h[0]; }
        first = true; acc = start;
      }
      result = result + acc * (maxMin - result);
      if (isBelow) {
        if (result > B.l[i]) { first = true; isBelow = false; result = Math.max(B.h[i], maxMin); maxMin = B.l[i]; acc = start; }
      } else if (result < B.h[i]) { first = true; isBelow = true; result = Math.min(B.l[i], maxMin); maxMin = B.h[i]; acc = start; }
      if (!first) {
        if (isBelow) { if (B.h[i] > maxMin) { maxMin = B.h[i]; acc = Math.min(acc + inc, max); } }
        else if (B.l[i] < maxMin) { maxMin = B.l[i]; acc = Math.min(acc + inc, max); }
      }
      if (isBelow) { result = Math.min(result, B.l[i - 1]); if (i > 1) result = Math.min(result, B.l[i - 2]); }
      else { result = Math.max(result, B.h[i - 1]); if (i > 1) result = Math.max(result, B.h[i - 2]); }
      out[i] = result;
    }
    return out;
  }

  // ── Supertrend — TradingView's reference script for ta.supertrend ──
  // → { st, dir } with dir −1 = up trend (line under price), +1 = down trend.
  function supertrend(B, factor, atrLen) {
    const n = B.n, a = atr(B, atrLen), st = arr(n), dir = arr(n);
    let pLo = NA, pUp = NA, pSt = NA;
    for (let i = 0; i < n; i++) {
      const src = (B.h[i] + B.l[i]) / 2;
      let lo = src - factor * a[i], up = src + factor * a[i];
      const prevLo = ok(pLo) ? pLo : 0, prevUp = ok(pUp) ? pUp : 0;
      const pc = i > 0 ? B.c[i - 1] : NA;
      lo = (lo > prevLo || pc < prevLo) ? lo : prevLo;
      up = (up < prevUp || pc > prevUp) ? up : prevUp;
      let d;
      if (i === 0 || !ok(a[i - 1])) d = 1;
      else if (pSt === prevUp) d = B.c[i] > up ? -1 : 1;
      else d = B.c[i] < lo ? 1 : -1;
      const s = d === -1 ? lo : up;
      if (ok(a[i])) { st[i] = s; dir[i] = d; }
      pLo = lo; pUp = up; pSt = s;
    }
    return { st, dir };
  }

  const API = {
    IND_SOURCES: SOURCES, IND_MA_TYPES: MA_TYPES,
    indColumns, indColumnsTail, indSource,
    indSum: sum, indSma: sma, indEma: ema, indRma: rma, indWma: wma, indVwma: vwma, indHma: hma,
    indStdev: stdev, indDev: dev, indHighest: highest, indLowest: lowest, indChange: change,
    indTr: tr, indAtr: atr, indRsi: rsi, indStoch: stoch, indCum: cum, indMa: ma, indSar: sar, indSupertrend: supertrend,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const k in API) root[k] = API[k]; }
})(typeof window !== 'undefined' ? window : null);
