// shared/timeframes.js — the chart's 18 timeframes, for the website AND the phone app:
// TradingView's list without seconds / ticks / ranges (no price source keeps history that short).
// Native sizes come straight from the price sources (cTrader forex periods, MEXC coin intervals);
// joined sizes are built HERE from a smaller native one (2H = two 1H candles), so the server needs no change.
// A joined candle starts on the market's trading day, like TradingView: forex 17:00 New York (cTrader's own
// grid — its 4H bars start 01, 05, 09 UTC in summer), coins 00:00 UTC.
//
// Loaded by pages as <script src="/shared/timeframes.js"> (globals), by the app as an import and by tests as
// require('../shared/timeframes') — same UMD tail as the other shared/ modules.
(function (root) {
  'use strict';
  var MIN = 60e3, HOUR = 3600e3, DAY = 86400e3;

  // id = the website's name ('2H'); short = the phone's ('2h'); fx = cTrader period; spot = /api/spot/klines interval.
  var TF_LIST = [
    { id: '1m',  short: '1m',  name: '1 minute',   group: 'minutes', ms: MIN,       fx: 1,  spot: '1m' },
    { id: '2m',  short: '2m',  name: '2 minutes',  group: 'minutes', ms: 2 * MIN,   base: '1m', n: 2 },
    { id: '3m',  short: '3m',  name: '3 minutes',  group: 'minutes', ms: 3 * MIN,   base: '1m', n: 3 },
    { id: '5m',  short: '5m',  name: '5 minutes',  group: 'minutes', ms: 5 * MIN,   fx: 5,  spot: '5m' },
    { id: '10m', short: '10m', name: '10 minutes', group: 'minutes', ms: 10 * MIN,  base: '5m', n: 2 },
    { id: '15m', short: '15m', name: '15 minutes', group: 'minutes', ms: 15 * MIN,  fx: 7,  spot: '15m' },
    { id: '30m', short: '30m', name: '30 minutes', group: 'minutes', ms: 30 * MIN,  fx: 8,  spot: '30m' },
    { id: '45m', short: '45m', name: '45 minutes', group: 'minutes', ms: 45 * MIN,  base: '15m', n: 3 },
    { id: '1H',  short: '1h',  name: '1 hour',     group: 'hours',   ms: HOUR,      fx: 9,  spot: '1h' },
    { id: '2H',  short: '2h',  name: '2 hours',    group: 'hours',   ms: 2 * HOUR,  base: '1H', n: 2 },
    { id: '3H',  short: '3h',  name: '3 hours',    group: 'hours',   ms: 3 * HOUR,  base: '1H', n: 3 },
    { id: '4H',  short: '4h',  name: '4 hours',    group: 'hours',   ms: 4 * HOUR,  fx: 10, spot: '4h' },
    { id: '1D',  short: '1D',  name: '1 day',      group: 'days',    ms: DAY,       fx: 12, spot: '1d' },
    { id: '1W',  short: '1W',  name: '1 week',     group: 'days',    ms: 7 * DAY,   fx: 13, spot: '1w' },
    { id: '1M',  short: '1M',  name: '1 month',    group: 'days',    ms: 30 * DAY,  fx: 14, spot: '1M', months: 1 },
    { id: '3M',  short: '3M',  name: '3 months',   group: 'days',    ms: 91 * DAY,  base: '1M', n: 3,  months: 3 },
    { id: '6M',  short: '6M',  name: '6 months',   group: 'days',    ms: 182 * DAY, base: '1M', n: 6,  months: 6 },
    { id: '12M', short: '12M', name: '12 months',  group: 'days',    ms: 365 * DAY, base: '1M', n: 12, months: 12 },
  ];
  var BY_ID = {};
  for (var i = 0; i < TF_LIST.length; i++) BY_ID[TF_LIST[i].id] = TF_LIST[i];
  var TF_GROUPS = [{ id: 'minutes', label: 'MINUTES' }, { id: 'hours', label: 'HOURS' }, { id: 'days', label: 'DAYS' }];
  var TF_DEFAULT_FAVS = ['1m', '5m', '15m', '1H', '4H', '1D', '1W'];
  // The server sends at most this many coin candles per request (backend/http/spot-markets.js KLINE_MAX): a page
  // of that size is full, not the start of history.
  var TF_SPOT_PAGE_MAX = 500;
  function tfPageAsked(asked, kind) { return kind === 'spot' ? Math.min(asked, TF_SPOT_PAGE_MAX) : asked; }

  // '1h' (the phone) and '1H' (the website) are one timeframe; '1m' and '1M' are not.
  function tfClean(id, fallback) {
    var s = typeof id === 'string' ? id.replace(/^(\d+)([hdw])$/, function (_, n, u) { return n + u.toUpperCase(); }) : '';
    return BY_ID[s] ? s : (fallback === undefined ? null : fallback);
  }
  function tfGet(id) { var c = tfClean(id); return c ? BY_ID[c] : null; }
  function tfShort(id) { var t = tfGet(id); return t ? t.short : String(id); }
  function tfName(id) { var t = tfGet(id); return t ? t.name : String(id); }
  // The native size a timeframe's history and live feed come from (itself when native).
  function tfBase(id) { var t = tfGet(id); return t ? (t.base ? BY_ID[t.base] : t) : null; }
  function tfIsJoined(id) { var t = tfGet(id); return !!(t && t.base); }

  // ── favorites ──
  function tfFavsClean(raw) {
    var a = raw;
    if (typeof a === 'string') { try { a = JSON.parse(a); } catch (_) { a = null; } }
    if (!Array.isArray(a)) return TF_DEFAULT_FAVS.slice();
    var want = {};
    for (var k = 0; k < a.length; k++) { var c = tfClean(a[k]); if (c) want[c] = true; }
    var out = TF_LIST.filter(function (t) { return want[t.id]; }).map(function (t) { return t.id; });
    return out.length ? out : TF_DEFAULT_FAVS.slice();
  }
  // Star / unstar one; the last favorite stays.
  function tfFavsToggle(favs, id) {
    var c = tfClean(id), cur = tfFavsClean(favs);
    if (!c) return cur;
    if (cur.indexOf(c) < 0) return tfFavsClean(cur.concat([c]));
    return cur.length === 1 ? cur : cur.filter(function (x) { return x !== c; });
  }
  // A toolbar's buttons: the favorites, plus the timeframe on screen when it isn't one.
  function tfToolbar(favs, current) {
    var f = tfFavsClean(favs), c = tfClean(current);
    return c && f.indexOf(c) < 0 ? tfFavsClean(f.concat([c])) : f;
  }

  // ── the trading day ──
  // US daylight time: from the 2nd Sunday of March 07:00 UTC to the 1st Sunday of November 06:00 UTC (2:00 local).
  function sunday(y, m, nth) { var w = new Date(Date.UTC(y, m, 1)).getUTCDay(); return 1 + (7 - w) % 7 + 7 * (nth - 1); }
  function nyDst(t) {
    var y = new Date(t).getUTCFullYear();
    return t >= Date.UTC(y, 2, sunday(y, 2, 2), 7) && t < Date.UTC(y, 10, sunday(y, 10, 1), 6);
  }
  // Forex: the 17:00 New York at or before t (21:00 UTC in summer, 22:00 in winter). Coins: the UTC day.
  function tfDayStart(t, kind) {
    var d = Math.floor(t / DAY) * DAY;
    if (kind !== 'fx') return d;
    for (var k = 0; k < 3; k++) {
      var day = d - k * DAY, s = day + (nyDst(day + 21 * HOUR) ? 21 : 22) * HOUR;
      if (s <= t) return s;
    }
    return d - DAY;
  }
  // The calendar month a moment trades in (a forex session from 21:00 UTC on 30 Sep is October's), as y*12+m.
  function monthIndex(t, kind) { var d = new Date(tfDayStart(t, kind) + 12 * HOUR); return d.getUTCFullYear() * 12 + d.getUTCMonth(); }
  function monthStart(idx, kind) { return tfDayStart(Date.UTC(Math.floor(idx / 12), idx % 12, 1, 12), kind); }

  // Where the candle holding t starts, on the trading-day grid (sub-day sizes), the trading week
  // (Monday's session: forex Sunday 17:00 New York, coins Monday 00:00 UTC) or calendar months.
  function tfBucketStart(t, id, kind) {
    var tf = tfGet(id);
    if (!tf) return t;
    if (tf.months) { var mi = monthIndex(t, kind); return monthStart(mi - (mi % tf.months), kind); }
    var ds = tfDayStart(t, kind);
    if (tf.ms < DAY) return ds + Math.floor((t - ds) / tf.ms) * tf.ms;
    if (tf.ms === DAY) return ds;
    var wd = new Date(ds + 12 * HOUR).getUTCDay();
    return tfDayStart(ds + 12 * HOUR - ((wd + 6) % 7) * DAY, kind);
  }
  // The start of the candle t belongs to, given the newest candle started at lastT; null when t is older.
  // Native fixed sizes step from the newest candle (the venue's own grid — today's rule on both apps);
  // joined sizes use the trading-day grid; month sizes the calendar.
  function tfBarStart(lastT, t, id, kind) {
    if (t < lastT) return null;
    var tf = tfGet(id);
    if (!tf) return lastT;
    if (!tf.base && !tf.months) return lastT + Math.floor((t - lastT) / tf.ms) * tf.ms;
    var s = tfBucketStart(t, tf.id, kind);
    return s < lastT ? lastT : s;
  }
  function tfBarEnd(t, id, kind) {
    var tf = tfGet(id);
    if (!tf) return t;
    if (tf.months) { var mi = monthIndex(t, kind); return monthStart(mi - (mi % tf.months) + tf.months, kind); }
    return t + tf.ms;
  }
  // The countdown: time left in the candle running at `now` (the newest started at lastT).
  function tfMsLeft(lastT, now, id, kind) {
    var s = tfBarStart(lastT, now, id, kind);
    return tfBarEnd(s === null ? lastT : s, id, kind) - now;
  }

  // ── joining ──
  // Base candles (sorted {t,o,h,l,c,v}) → the joined size. The OLDEST joined candle is dropped when the page cut
  // it in half — unless keepFirst (the page is the start of history); the next older page ends right before it.
  // The newest joined candle remembers how it was built (_bt, _sh, _sl, _sv) so a live base candle folds in.
  function tfJoinBars(bars, id, kind, keepFirst) {
    var tf = tfGet(id);
    if (!tf || !tf.base || !Array.isArray(bars) || !bars.length) return bars;
    var out = [], cur = null;
    for (var k = 0; k < bars.length; k++) {
      var b = bars[k], s = tfBucketStart(b.t, tf.id, kind), v = +b.v || 0;
      if (!cur || s !== cur.t) {
        cur = { t: s, o: b.o, h: b.h, l: b.l, c: b.c, v: v, _bt: b.t, _sh: -Infinity, _sl: Infinity, _sv: 0 };
        out.push(cur);
      } else {
        cur._sh = cur.h; cur._sl = cur.l; cur._sv = cur.v; cur._bt = b.t;
        if (b.h > cur.h) cur.h = b.h;
        if (b.l < cur.l) cur.l = b.l;
        cur.c = b.c; cur.v += v;
      }
    }
    for (var j = 0; j < out.length - 1; j++) { delete out[j]._bt; delete out[j]._sh; delete out[j]._sl; delete out[j]._sv; }
    var first = bars[0].t;
    var cut = tf.months ? monthIndex(first, kind) % tf.months !== 0 : first !== out[0].t;
    return cut && !keepFirst ? out.slice(1) : out;
  }
  // A live base candle (the venue's kline for the base size, values so far) into the joined candles, in place.
  function tfFoldBase(bars, b, id, kind) {
    var tf = tfGet(id);
    if (!tf || !tf.base || !Array.isArray(bars)) return false;
    var s = tfBucketStart(b.t, tf.id, kind), last = bars[bars.length - 1], v = +b.v || 0;
    if (last && s < last.t) return false;
    if (!last || s > last.t) {
      bars.push({ t: s, o: b.o, h: b.h, l: b.l, c: b.c, v: v, _bt: b.t, _sh: -Infinity, _sl: Infinity, _sv: 0 });
      return true;
    }
    // A new base candle: what the joined candle holds so far is settled.
    if (last._bt === undefined || b.t > last._bt) { last._sh = last.h; last._sl = last.l; last._sv = +last.v || 0; last._bt = b.t; }
    else if (b.t < last._bt) return false;
    last.h = Math.max(last._sh, b.h); last.l = Math.min(last._sl, b.l); last.c = b.c; last.v = last._sv + v;
    return true;
  }

  var API = {
    TF_LIST: TF_LIST, TF_GROUPS: TF_GROUPS, TF_DEFAULT_FAVS: TF_DEFAULT_FAVS, TF_SPOT_PAGE_MAX: TF_SPOT_PAGE_MAX, tfPageAsked: tfPageAsked,
    tfClean: tfClean, tfGet: tfGet, tfShort: tfShort, tfName: tfName, tfBase: tfBase, tfIsJoined: tfIsJoined,
    tfFavsClean: tfFavsClean, tfFavsToggle: tfFavsToggle, tfToolbar: tfToolbar,
    tfDayStart: tfDayStart, tfBucketStart: tfBucketStart, tfBarStart: tfBarStart, tfBarEnd: tfBarEnd, tfMsLeft: tfMsLeft,
    tfJoinBars: tfJoinBars, tfFoldBase: tfFoldBase,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (var n in API) root[n] = API[n]; }
})(typeof window !== 'undefined' ? window : null);
