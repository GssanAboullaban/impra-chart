// terminal/chart/look.js — a chart's look for TradingView's Chart Settings window:
// the defaults (= the chart exactly as it was drawn before the window existed),
// cleaning a saved look field by field, the margin maths, the background /
// watermark painters and the Template menu's saved looks.
//
// Loaded by trading.html as <script src="/terminal/chart/look.js"> (globals) and
// by tests as require('../terminal/chart/look.js').
(function (root) {
  // The timeframes (src/shared/timeframes.js — loaded before this file on the page, required in tests).
  const TFS = (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('../shared/timeframes.js') : root;
  const freeze = (o) => { for (const k of Object.keys(o)) if (o[k] && typeof o[k] === 'object') freeze(o[k]); return Object.freeze(o); };
  const CHART_LOOK_DEFAULTS = freeze({
    background: { type: 'solid', color: '#080b10', color2: '#161b27' },
    grid: { mode: 'both', vColor: '#1e253766', hColor: '#1e2537a6' },
    crosshair: { color: '#8c9bb94d', width: 1, style: 'dashed' },
    watermark: { show: 'hidden', color: '#8c9bb926' },
    scales: { textColor: '#5c6880', fontSize: 10, lineColor: '#1e253700' },
    margins: { top: 5, bottom: 5, right: 15 },
    // Symbol tab (part 2): the chart type's look + data modification.
    symbol: {
      prevClose: false,
      bodyShow: true, bodyUp: '#00c896', bodyDown: '#f0454a',
      borderShow: true, borderUp: '#00c896', borderDown: '#f0454a',
      wickShow: true, wickUp: '#00c896', wickDown: '#f0454a',
      lineSource: 'close', lineColor: '#00c896', lineWidth: 2, lineStyle: 'solid',
      areaSource: 'close', areaColor: '#00c896', areaWidth: 2, areaStyle: 'solid', areaTop: '#00c8962e', areaBottom: '#00c89600',
      // The other chart types (terminal/chart/types.js, 2026-10-13), each with its own colours as on
      // TradingView. Volume candles use the Candles colours; Line with markers and Step line the Line's.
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
    },
    // Scales and lines tab (part 3): labels and lines on the price scale, time scale formats.
    labels: {
      currencyUnit: 'hidden', noOverlap: false, plusButton: true, countdown: true,
      symbol: 'valueLine', highLow: 'hidden', highLowColor: '#9598a1',
      // Indicators and financials: 'value' = TradingView's default (was 'hidden' while the chart's
      // five fixed indicators had no tags; the TradingView indicators, 2026-10-13, do).
      bidAsk: 'valueLine', bidColor: '#00c896', askColor: '#f0454a', indicators: 'value',
    },
    time: { dayOfWeek: false, dateFormat: 'auto', hours: '24', pinLeft: false },
    // Status line tab (part 4): the chart's top-left status line and indicator rows.
    status: {
      logo: true, title: true, titleMode: 'ticker', values: true, barChange: true, dayChange: false, volume: false,
      indTitles: true, indInputs: true, indValues: true, background: true, bgColor: '#080b10b3',
    },
  });
  // Visibility of a price-scale item: TradingView's "Value, line" family.
  const VIS_IDS = ['valueLine', 'value', 'line', 'hidden'];
  // Date formats, labelled with TradingView's sample date (29 Sep 1997). 'auto' = today's "M/D".
  const CHART_DATE_FORMATS = [['auto', '9/29'], ["dd MMM 'yy", "29 Sep '97"], ['MMM dd, yyyy', 'Sep 29, 1997'],
    ['yyyy-MM-dd', '1997-09-29'], ['dd.MM.yyyy', '29.09.1997'], ['dd/MM/yyyy', '29/09/1997'], ['MM/dd/yyyy', '09/29/1997']];
  const CHART_SCALE_SIZES = [10, 11, 12, 13, 14];
  // TradingView's price sources for Line / Area charts.
  const CHART_PRICE_SOURCES = [['open', 'Open'], ['high', 'High'], ['low', 'Low'], ['close', 'Close'],
    ['hl2', '(H + L)/2'], ['hlc3', '(H + L + C)/3'], ['ohlc4', '(O + H + L + C)/4'], ['hlcc4', '(H + L + C + C)/4']];
  const SOURCE_IDS = CHART_PRICE_SOURCES.map((s) => s[0]);
  // TradingView's timezone list (cities); UTC and the device's own zone are added by chartTzOptions.
  const CHART_TZ_IDS = ['Pacific/Honolulu', 'America/Juneau', 'America/Los_Angeles', 'America/Vancouver', 'America/Phoenix',
    'America/Denver', 'America/Mexico_City', 'America/Chicago', 'America/El_Salvador', 'America/Bogota', 'America/Lima',
    'America/New_York', 'America/Toronto', 'America/Caracas', 'America/Halifax', 'America/Santiago', 'America/Sao_Paulo',
    'America/Argentina/Buenos_Aires', 'Atlantic/Azores', 'Atlantic/Reykjavik', 'Europe/London', 'Europe/Dublin', 'Europe/Lisbon',
    'Africa/Casablanca', 'Africa/Lagos', 'Europe/Amsterdam', 'Europe/Belgrade', 'Europe/Berlin', 'Europe/Bratislava', 'Europe/Brussels',
    'Europe/Budapest', 'Europe/Copenhagen', 'Europe/Luxembourg', 'Europe/Madrid', 'Europe/Malta', 'Europe/Oslo', 'Europe/Paris',
    'Europe/Prague', 'Europe/Rome', 'Europe/Stockholm', 'Europe/Vienna', 'Europe/Warsaw', 'Europe/Zurich', 'Africa/Cairo',
    'Africa/Johannesburg', 'Asia/Jerusalem', 'Europe/Athens', 'Europe/Bucharest', 'Europe/Helsinki', 'Europe/Riga', 'Europe/Tallinn',
    'Europe/Vilnius', 'Asia/Bahrain', 'Asia/Kuwait', 'Asia/Qatar', 'Asia/Riyadh', 'Africa/Nairobi', 'Europe/Istanbul', 'Europe/Moscow',
    'Asia/Tehran', 'Asia/Dubai', 'Asia/Muscat', 'Asia/Baku', 'Asia/Kabul', 'Asia/Ashgabat', 'Asia/Karachi', 'Asia/Tashkent',
    'Asia/Kolkata', 'Asia/Colombo', 'Asia/Kathmandu', 'Asia/Almaty', 'Asia/Dhaka', 'Asia/Yangon', 'Asia/Bangkok', 'Asia/Jakarta',
    'Asia/Ho_Chi_Minh', 'Asia/Chongqing', 'Asia/Hong_Kong', 'Asia/Shanghai', 'Asia/Singapore', 'Asia/Taipei', 'Asia/Manila',
    'Australia/Perth', 'Asia/Seoul', 'Asia/Tokyo', 'Australia/Adelaide', 'Australia/Brisbane', 'Australia/Sydney', 'Pacific/Norfolk',
    'Pacific/Auckland', 'Pacific/Chatham', 'Pacific/Fakaofo'];
  const CHART_TPL_KEY = 'nx.chart.tpl';
  const CHART_TPL_MAX = 50;
  const HEX = /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i;
  // Every field the window can set, and what a valid value looks like.
  const RULES = {
    'background.type': { oneOf: ['solid', 'gradient'] },
    'background.color': { color: 1 }, 'background.color2': { color: 1 },
    'grid.mode': { oneOf: ['both', 'vert', 'horz', 'none'] },
    'grid.vColor': { color: 1 }, 'grid.hColor': { color: 1 },
    'crosshair.color': { color: 1 }, 'crosshair.width': { oneOf: [1, 2, 3, 4] },
    'crosshair.style': { oneOf: ['solid', 'dashed', 'dot'] },
    'watermark.show': { oneOf: ['hidden', 'visible'] }, 'watermark.color': { color: 1 },
    'scales.textColor': { color: 1 }, 'scales.fontSize': { oneOf: CHART_SCALE_SIZES }, 'scales.lineColor': { color: 1 },
    'margins.top': { min: 0, max: 40 }, 'margins.bottom': { min: 0, max: 40 },
    'margins.right': { min: 0, max: 100, int: 1 },
    'symbol.prevClose': { bool: 1 }, 'symbol.bodyShow': { bool: 1 }, 'symbol.borderShow': { bool: 1 }, 'symbol.wickShow': { bool: 1 },
    'symbol.bodyUp': { color: 1 }, 'symbol.bodyDown': { color: 1 }, 'symbol.borderUp': { color: 1 }, 'symbol.borderDown': { color: 1 },
    'symbol.wickUp': { color: 1 }, 'symbol.wickDown': { color: 1 },
    'symbol.lineSource': { oneOf: SOURCE_IDS }, 'symbol.lineColor': { color: 1 }, 'symbol.lineWidth': { oneOf: [1, 2, 3, 4] },
    'symbol.lineStyle': { oneOf: ['solid', 'dashed', 'dot'] },
    'symbol.areaSource': { oneOf: SOURCE_IDS }, 'symbol.areaColor': { color: 1 }, 'symbol.areaWidth': { oneOf: [1, 2, 3, 4] },
    'symbol.areaStyle': { oneOf: ['solid', 'dashed', 'dot'] }, 'symbol.areaTop': { color: 1 }, 'symbol.areaBottom': { color: 1 },
    'symbol.barsPrevClose': { bool: 1 }, 'symbol.barsUp': { color: 1 }, 'symbol.barsDown': { color: 1 }, 'symbol.barsHlc': { bool: 1 }, 'symbol.barsThin': { bool: 1 },
    'symbol.hollowBodyShow': { bool: 1 }, 'symbol.hollowBodyUp': { color: 1 }, 'symbol.hollowBodyDown': { color: 1 },
    'symbol.hollowBorderShow': { bool: 1 }, 'symbol.hollowBorderUp': { color: 1 }, 'symbol.hollowBorderDown': { color: 1 },
    'symbol.hollowWickShow': { bool: 1 }, 'symbol.hollowWickUp': { color: 1 }, 'symbol.hollowWickDown': { color: 1 },
    'symbol.haPrevClose': { bool: 1 }, 'symbol.haBodyShow': { bool: 1 }, 'symbol.haBodyUp': { color: 1 }, 'symbol.haBodyDown': { color: 1 },
    'symbol.haBorderShow': { bool: 1 }, 'symbol.haBorderUp': { color: 1 }, 'symbol.haBorderDown': { color: 1 },
    'symbol.haWickShow': { bool: 1 }, 'symbol.haWickUp': { color: 1 }, 'symbol.haWickDown': { color: 1 },
    'symbol.hlcHighColor': { color: 1 }, 'symbol.hlcHighWidth': { oneOf: [1, 2, 3, 4] }, 'symbol.hlcHighStyle': { oneOf: ['solid', 'dashed', 'dot'] },
    'symbol.hlcLowColor': { color: 1 }, 'symbol.hlcLowWidth': { oneOf: [1, 2, 3, 4] }, 'symbol.hlcLowStyle': { oneOf: ['solid', 'dashed', 'dot'] },
    'symbol.hlcCloseColor': { color: 1 }, 'symbol.hlcCloseWidth': { oneOf: [1, 2, 3, 4] }, 'symbol.hlcCloseStyle': { oneOf: ['solid', 'dashed', 'dot'] },
    'symbol.hlcFillTop': { color: 1 }, 'symbol.hlcFillBottom': { color: 1 },
    'symbol.baseSource': { oneOf: SOURCE_IDS }, 'symbol.baseLevel': { min: 0, max: 100, int: 1 },
    'symbol.baseTopColor': { color: 1 }, 'symbol.baseTopWidth': { oneOf: [1, 2, 3, 4] }, 'symbol.baseTopStyle': { oneOf: ['solid', 'dashed', 'dot'] },
    'symbol.baseTopFill1': { color: 1 }, 'symbol.baseTopFill2': { color: 1 },
    'symbol.baseBottomColor': { color: 1 }, 'symbol.baseBottomWidth': { oneOf: [1, 2, 3, 4] }, 'symbol.baseBottomStyle': { oneOf: ['solid', 'dashed', 'dot'] },
    'symbol.baseBottomFill1': { color: 1 }, 'symbol.baseBottomFill2': { color: 1 },
    'symbol.colSource': { oneOf: SOURCE_IDS }, 'symbol.colPrevClose': { bool: 1 }, 'symbol.colUp': { color: 1 }, 'symbol.colDown': { color: 1 },
    'symbol.hiloBodyShow': { bool: 1 }, 'symbol.hiloBody': { color: 1 }, 'symbol.hiloBorderShow': { bool: 1 }, 'symbol.hiloBorder': { color: 1 },
    'symbol.hiloLabelsShow': { bool: 1 }, 'symbol.hiloLabels': { color: 1 },
    'symbol.timezone': { oneOf: [''].concat(CHART_TZ_IDS, ['Etc/UTC']) },
    'labels.currencyUnit': { oneOf: ['always', 'hover', 'hidden'] },
    'labels.noOverlap': { bool: 1 }, 'labels.plusButton': { bool: 1 }, 'labels.countdown': { bool: 1 },
    'labels.symbol': { oneOf: VIS_IDS }, 'labels.highLow': { oneOf: VIS_IDS }, 'labels.highLowColor': { color: 1 },
    'labels.bidAsk': { oneOf: VIS_IDS }, 'labels.bidColor': { color: 1 }, 'labels.askColor': { color: 1 },
    'labels.indicators': { oneOf: ['nameValue', 'value', 'hidden'] },
    'time.dayOfWeek': { bool: 1 }, 'time.dateFormat': { oneOf: CHART_DATE_FORMATS.map((f) => f[0]) },
    'time.hours': { oneOf: ['24', '12'] }, 'time.pinLeft': { bool: 1 },
    'status.logo': { bool: 1 }, 'status.title': { bool: 1 }, 'status.titleMode': { oneOf: ['description', 'ticker', 'tickerDesc'] },
    'status.values': { bool: 1 }, 'status.barChange': { bool: 1 }, 'status.dayChange': { bool: 1 }, 'status.volume': { bool: 1 },
    'status.indTitles': { bool: 1 }, 'status.indInputs': { bool: 1 }, 'status.indValues': { bool: 1 },
    'status.background': { bool: 1 }, 'status.bgColor': { color: 1 },
  };
  const get = (o, p) => p.split('.').reduce((x, k) => (x == null || typeof x !== 'object' ? undefined : x[k]), o);
  function valid(rule, v) {
    if (rule.bool) return typeof v === 'boolean' ? v : undefined;
    if (rule.color) return typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : undefined;
    if (rule.oneOf) return rule.oneOf.includes(v) ? v : undefined;
    if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
    const c = Math.max(rule.min, Math.min(rule.max, v));
    return rule.int ? Math.round(c) : c;
  }
  // Always a fresh object: defaults, overwritten by every valid saved field.
  function chartLookClean(raw) {
    const out = JSON.parse(JSON.stringify(CHART_LOOK_DEFAULTS));
    if (!raw || typeof raw !== 'object') return out;
    for (const path of Object.keys(RULES)) {
      const v = valid(RULES[path], get(raw, path));
      if (v === undefined) continue;
      const [a, b] = path.split('.');
      out[a][b] = v;
    }
    return out;
  }
  const chartLookClone = (look) => chartLookClean(look);
  // TradingView's margins: top / bottom % of the plot height kept empty above
  // the highest and below the lowest candle (auto-scale).
  function chartPriceRange(lo, hi, m) {
    const pct = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(40, v)) : 5) / 100;
    const rng = (hi - lo) || 1;
    const t = pct(m && m.top), b = pct(m && m.bottom);
    const span = rng / Math.max(0.2, 1 - t - b);
    return { maxP: hi + span * t, minP: lo - span * b };
  }
  function chartLookRight(look) {
    const v = look && look.margins && look.margins.right;
    return (typeof v === 'number' && Number.isFinite(v)) ? Math.max(0, Math.min(100, Math.round(v))) : 15;
  }
  const chartDash = (s) => (s === 'solid' ? [] : s === 'dot' ? [1, 3] : [3, 4]);
  // Line / Area chart dashes = the drawing tools' (`drawApplyStyle`), coarser than the crosshair's.
  const chartLineDash = (s) => (s === 'dashed' ? [8, 5] : s === 'dot' ? [2, 4] : []);
  const chartColorVisible = (c) => !(typeof c === 'string' && c.length === 9 && c.slice(7).toLowerCase() === '00');
  function rgbaOf(c) {
    const h = String(c).replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
  }
  // The background colour at height y — for the boxes behind price labels.
  function chartBgAt(look, y, H) {
    const bg = (look && look.background) || CHART_LOOK_DEFAULTS.background;
    if (bg.type !== 'gradient') return bg.color;
    const f = Math.max(0, Math.min(1, H ? y / H : 0));
    const a = rgbaOf(bg.color), b = rgbaOf(bg.color2);
    const m = (i) => Math.round(a[i] + (b[i] - a[i]) * f);
    const al = +(a[3] + (b[3] - a[3]) * f).toFixed(3);
    return 'rgba(' + m(0) + ',' + m(1) + ',' + m(2) + ',' + al + ')';
  }
  // Canvas → Background as the canvas element's CSS background: the browser shows it
  // for free, instead of a full-canvas fill on every frame of a pan.
  function chartBgCss(look) {
    const bg = (look && look.background) || CHART_LOOK_DEFAULTS.background;
    return bg.type === 'gradient' ? 'linear-gradient(to bottom, ' + bg.color + ', ' + bg.color2 + ')' : bg.color;
  }
  function chartPaintBackground(ctx, W, H, look) {
    const bg = (look && look.background) || CHART_LOOK_DEFAULTS.background;
    if (bg.type === 'gradient') {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, bg.color); g.addColorStop(1, bg.color2);
      ctx.fillStyle = g;
    } else ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, W, H);
  }
  // "EUR/USD, 1H" — big, faint, centred in the plot; shrinks to fit.
  function chartPaintWatermark(ctx, x, y, w, h, color, text) {
    if (!text || w <= 0 || h <= 0) return;
    let size = Math.max(16, Math.min(72, Math.round(w / 8)));
    ctx.save();
    ctx.font = 'bold ' + size + 'px Segoe UI';
    while (size > 12 && ctx.measureText(text).width > w * 0.9) { size -= 4; ctx.font = 'bold ' + size + 'px Segoe UI'; }
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x + w / 2, y + h / 2);
    ctx.restore();
  }
  // ── Symbol tab (part 2) ─────────────────────────────────────────────────
  // The candle image's cache key: the chart type's look only (the timezone is
  // text, which the cached image does not hold).
  function chartSymbolKey(look) {
    const s = (look && look.symbol) || CHART_LOOK_DEFAULTS.symbol;
    const o = {};
    for (const k of Object.keys(s)) if (k !== 'timezone') o[k] = s[k];
    return JSON.stringify(o);
  }
  // "Color bars based on previous close": up when close ≥ the previous bar's close.
  function chartIsUp(bar, prev, prevClose) {
    if (prevClose && prev && Number.isFinite(prev.c)) return bar.c >= prev.c;
    return bar.c >= bar.o;
  }
  function chartSourceOf(b, src) {
    switch (src) {
      case 'open': return b.o;
      case 'high': return b.h;
      case 'low': return b.l;
      case 'hl2': return (b.h + b.l) / 2;
      case 'hlc3': return (b.h + b.l + b.c) / 3;
      case 'ohlc4': return (b.o + b.h + b.l + b.c) / 4;
      case 'hlcc4': return (b.h + b.l + b.c + b.c) / 4;
      default: return b.c;
    }
  }
  // One candle: wick, body, border (inside the body box, so a border in the
  // body's colour changes nothing). Body off = hollow: the wick stops at the box.
  function chartPaintCandle(ctx, x, bW, yO, yH, yL, yC, up, s) {
    s = s || CHART_LOOK_DEFAULTS.symbol;
    const top = Math.min(yO, yC), bh = Math.max(Math.abs(yO - yC), 2), left = x - bW / 2;
    ctx.setLineDash([]);
    if (s.wickShow) {
      ctx.strokeStyle = up ? s.wickUp : s.wickDown; ctx.lineWidth = 1;
      ctx.beginPath();
      if (s.bodyShow) { ctx.moveTo(x, yH); ctx.lineTo(x, yL); }
      else { ctx.moveTo(x, yH); ctx.lineTo(x, top); ctx.moveTo(x, top + bh); ctx.lineTo(x, yL); }
      ctx.stroke();
    }
    if (s.bodyShow) { ctx.fillStyle = up ? s.bodyUp : s.bodyDown; ctx.fillRect(left, top, bW, bh); }
    if (s.borderShow) {
      ctx.strokeStyle = up ? s.borderUp : s.borderDown; ctx.lineWidth = 1;
      ctx.strokeRect(left + 0.5, top + 0.5, Math.max(0, bW - 1), Math.max(0, bh - 1));
    }
  }
  // Many candles, as a pan repaints them on every frame. MEASURED (2026-10-11, 1080p,
  // DPR 1.25, 1000 candles): one big path per colour was the slowest to paint (the
  // rasteriser fills one huge shape); a stroke per wick and a fillRect per body the
  // fastest. So two passes per candle, the colour set once per colour group, and a
  // border in its body's colour (inside the box, invisible) skipped.
  // bars: [{ x, bW, yO, yH, yL, yC, up }].
  function chartPaintCandles(ctx, bars, s) {
    s = s || CHART_LOOK_DEFAULTS.symbol;
    ctx.setLineDash([]); ctx.lineWidth = 1;
    if (s.wickShow) for (const up of [true, false]) {
      ctx.strokeStyle = up ? s.wickUp : s.wickDown;
      for (const b of bars) {
        if (b.up !== up) continue;
        ctx.beginPath();
        if (s.bodyShow) { ctx.moveTo(b.x, b.yH); ctx.lineTo(b.x, b.yL); }
        else { const top = Math.min(b.yO, b.yC), bh = Math.max(Math.abs(b.yO - b.yC), 2); ctx.moveTo(b.x, b.yH); ctx.lineTo(b.x, top); ctx.moveTo(b.x, top + bh); ctx.lineTo(b.x, b.yL); }
        ctx.stroke();
      }
    }
    if (s.bodyShow) for (const up of [true, false]) {
      ctx.fillStyle = up ? s.bodyUp : s.bodyDown;
      for (const b of bars) { if (b.up === up) ctx.fillRect(b.x - b.bW / 2, Math.min(b.yO, b.yC), b.bW, Math.max(Math.abs(b.yO - b.yC), 2)); }
    }
    const invisible = s.bodyShow && s.borderUp === s.bodyUp && s.borderDown === s.bodyDown;
    if (s.borderShow && !invisible) for (const up of [true, false]) {
      ctx.strokeStyle = up ? s.borderUp : s.borderDown;
      for (const b of bars) {
        if (b.up !== up) continue;
        const top = Math.min(b.yO, b.yC), bh = Math.max(Math.abs(b.yO - b.yC), 2);
        ctx.strokeRect(b.x - b.bW / 2 + 0.5, top + 0.5, Math.max(0, b.bW - 1), Math.max(0, bh - 1));
      }
    }
  }
  // ── Chart prices: exactly the decimals the market's price comes with ─────
  // One number's decimals as the exchange printed it: JS prints the shortest form that
  // reads back the same number, which is the exchange's string minus trailing zeros.
  function chartDecimalsOf(v) {
    const n = Number(v);
    if (v == null || !isFinite(n)) return 0;
    const m = /^-?\d+(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(n));
    if (!m) return 0;
    const d = (m[1] ? m[1].length : 0) - (m[2] ? Number(m[2]) : 0);
    return Math.max(0, Math.min(20, d));
  }
  // A coin's decimals: the finest any bar shows ("83737.5" among 2-decimal neighbours is
  // a round price, not a 1-decimal market). null when there are no bars to read.
  function chartDataDecimals(bars, from) {
    if (!bars || !bars.length) return null;
    let dp = 0;
    for (let i = Math.max(0, from || 0); i < bars.length; i++) {
      const b = bars[i];
      if (!b) continue;
      dp = Math.max(dp, chartDecimalsOf(b.o), chartDecimalsOf(b.h), chartDecimalsOf(b.l), chartDecimalsOf(b.c));
    }
    return dp;
  }
  // A price at exactly dp decimals; thousands separators from 10,000 (as the chart always had).
  function chartFmtFixed(p, dp) {
    const v = Number(p);
    if (!isFinite(v)) return String(p);
    const d = dp == null ? chartDecimalsOf(v) : dp;
    if (Math.abs(v) >= 10000) return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    return v.toFixed(d);
  }
  const pad2 = (n) => String(n).padStart(2, '0');
  const tzFmt = {};
  function zoneFormatter(tz) {
    if (tz in tzFmt) return tzFmt[tz];
    let f = null;
    try { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', weekday: 'short', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch (_) { f = null; }
    tzFmt[tz] = f;
    return f;
  }
  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // The calendar parts of `t` in a zone ('' or an unknown zone = this device).
  function timeParts(t, tz) {
    const f = tz ? zoneFormatter(tz) : null;
    if (!f) { const d = new Date(t); return { y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), mi: d.getMinutes(), wd: d.getDay() }; }
    const p = {};
    for (const x of f.formatToParts(new Date(t))) p[x.type] = x.value;
    return { y: +p.year, mo: +p.month, d: +p.day, h: (+p.hour) % 24, mi: +p.minute, wd: WEEKDAYS.indexOf(p.weekday) };
  }
  function fmtDate(p, f) {
    switch (f) {
      case "dd MMM 'yy": return pad2(p.d) + ' ' + MONTHS[p.mo - 1] + " '" + String(p.y).slice(-2);
      case 'MMM dd, yyyy': return MONTHS[p.mo - 1] + ' ' + pad2(p.d) + ', ' + p.y;
      case 'yyyy-MM-dd': return p.y + '-' + pad2(p.mo) + '-' + pad2(p.d);
      case 'dd.MM.yyyy': return pad2(p.d) + '.' + pad2(p.mo) + '.' + p.y;
      case 'dd/MM/yyyy': return pad2(p.d) + '/' + pad2(p.mo) + '/' + p.y;
      case 'MM/dd/yyyy': return pad2(p.mo) + '/' + pad2(p.d) + '/' + p.y;
      default: return p.mo + '/' + p.d;   // 'auto' — the chart's own short "M/D"
    }
  }
  function fmtClock(p, hours) {
    if (hours === '12') return ((p.h % 12) || 12) + ':' + pad2(p.mi) + ' ' + (p.h < 12 ? 'AM' : 'PM');
    return pad2(p.h) + ':' + pad2(p.mi);
  }
  // A time-scale label: the date on 1D / 1W, else the clock — in the chosen zone
  // ('' = this device, exactly as before; an unknown zone falls back to it).
  // o (Scales and lines → Time scale): { dayOfWeek, dateFormat, hours, crosshair }.
  // The crosshair's tag also shows the date on intraday charts once a date format
  // other than the chart's own short one is chosen.
  function chartTimeLabel(t, tf, tz, o) {
    o = o || {};
    const g = TFS && TFS.tfGet ? TFS.tfGet(tf) : null;
    // Month sizes (1M … 12M): "Oct 2026", read 12 h into the candle (a forex month starts 21:00 UTC the day before).
    if (g && g.months) { const m = new Date(t + 12 * 3600e3); return MONTHS[m.getUTCMonth()] + ' ' + m.getUTCFullYear(); }
    const p = timeParts(t, tz);
    const df = o.dateFormat || 'auto';
    let s = (g ? g.ms >= 86400e3 : (tf === '1D' || tf === '1W')) ? fmtDate(p, df)
      : (o.crosshair && df !== 'auto' ? fmtDate(p, df) + ' ' : '') + fmtClock(p, o.hours || '24');
    if (o.dayOfWeek && p.wd >= 0) s = WEEKDAYS[p.wd] + ' ' + s;
    return s;
  }
  // "No overlapping labels": push price-scale tags apart vertically, each as close
  // to its own price as it can stay, all inside [top, bottom]. Returns copies with `ly`.
  function chartTagLayout(tags, top, bottom, gap) {
    const g = gap == null ? 1 : gap;
    const order = tags.map((t, i) => i).sort((a, b) => tags[a].y - tags[b].y);
    const out = tags.map((t) => Object.assign({}, t, { ly: t.y }));
    for (let k = 1; k < order.length; k++) {
      const a = out[order[k - 1]], b = out[order[k]];
      const min = a.ly + (a.h + b.h) / 2 + g;
      if (b.ly < min) b.ly = min;
    }
    for (let k = order.length - 1; k >= 0; k--) {
      const b = out[order[k]];
      const max = k === order.length - 1 ? bottom - b.h / 2 : out[order[k + 1]].ly - (out[order[k + 1]].h + b.h) / 2 - g;
      if (b.ly > max) b.ly = max;
    }
    for (let k = 0; k < order.length; k++) {
      const b = out[order[k]];
      const min = k === 0 ? top + b.h / 2 : out[order[k - 1]].ly + (out[order[k - 1]].h + b.h) / 2 + g;
      if (b.ly < min) b.ly = min;
    }
    return out;
  }
  // A colour at a fraction of its own opacity, as an rgba() string.
  function chartWithAlpha(c, a) {
    const v = rgbaOf(c);
    return 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + +(v[3] * a).toFixed(3) + ')';
  }
  // The quote currency shown as Scales → Currency and Unit ("EUR/USD" → "USD").
  const chartQuoteCcy = (pair) => String(pair || '').split('/')[1] || '';
  // ── Status line tab (part 4) ─────────────────────────────────────────────
  // The calendar day of `t` in a zone ('' = this device), "YYYY-MM-DD".
  function chartDayKey(t, tz) { const p = timeParts(t, tz); return p.y + '-' + pad2(p.mo) + '-' + pad2(p.d); }
  // Volume as TradingView writes it: 999 · 1.23K · 4.5M · 7.89B.
  function chartFmtVol(v) {
    const n = Number(v) || 0, a = Math.abs(n);
    const f = (x, s) => String(+x.toFixed(2)) + s;
    if (a >= 1e9) return f(n / 1e9, 'B');
    if (a >= 1e6) return f(n / 1e6, 'M');
    if (a >= 1e3) return f(n / 1e3, 'K');
    return String(+n.toFixed(2));
  }
  // Last day change: the close of the newest bar whose day differs from the last
  // bar's day; null when the loaded bars do not reach back into an earlier day.
  function chartPrevDayClose(bars, tz) {
    if (!bars || bars.length < 2) return null;
    const last = chartDayKey(bars[bars.length - 1].t, tz);
    for (let i = bars.length - 2; i >= 0; i--) if (chartDayKey(bars[i].t, tz) !== last) return bars[i].c;
    return null;
  }
  // Save chart left edge: the first bar at or after `t`; -1 when `t` is outside the bars.
  function chartPinLeftIndex(bars, t) {
    if (!bars || !bars.length || !Number.isFinite(t) || t < bars[0].t || t > bars[bars.length - 1].t) return -1;
    let lo = 0, hi = bars.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].t < t) lo = m + 1; else hi = m; }
    return lo;
  }
  function tzOffsetMin(tz, at) {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    const p = {};
    for (const x of f.formatToParts(at)) p[x.type] = x.value;
    const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    return Math.round((asUTC - Math.floor(at.getTime() / 1000) * 1000) / 60000);
  }
  function tzLabel(tz, at) {
    const m = tzOffsetMin(tz, at), sign = m < 0 ? '-' : '+', a = Math.abs(m);
    const off = m === 0 ? '' : sign + Math.floor(a / 60) + (a % 60 ? ':' + pad2(a % 60) : '');
    return { m, label: '(UTC' + off + ') ' + tz.split('/').pop().replace(/_/g, ' ') };
  }
  // The Timezone dropdown: this device's zone first (today's behaviour), then
  // UTC, then the cities sorted by their offset on `now`.
  function chartTzOptions(now) {
    const at = now || new Date();
    let dev = '';
    try { dev = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) {}
    let devLabel = '(UTC) UTC';
    try { if (dev) devLabel = tzLabel(dev, at).label; } catch (_) {}
    const cities = CHART_TZ_IDS.filter((z) => z !== dev).map((z) => Object.assign({ z }, tzLabel(z, at)))
      .sort((a, b) => a.m - b.m || a.label.localeCompare(b.label));
    return [['', devLabel], ['Etc/UTC', 'UTC']].concat(cities.map((c) => [c.z, c.label]));
  }

  function chartTplList(storage) {
    try {
      const a = JSON.parse(storage.getItem(CHART_TPL_KEY) || '[]');
      return Array.isArray(a) ? a.filter((t) => t && typeof t.name === 'string' && t.look && typeof t.look === 'object') : [];
    } catch (_) { return []; }
  }
  function write(storage, list) { try { storage.setItem(CHART_TPL_KEY, JSON.stringify(list)); } catch (_) {} return list; }
  function chartTplSave(storage, name, look) {
    const n = String(name == null ? '' : name).trim();
    if (!n) return null;
    const rest = chartTplList(storage).filter((t) => t.name.toLowerCase() !== n.toLowerCase());
    return write(storage, [{ name: n, look: chartLookClean(look) }].concat(rest).slice(0, CHART_TPL_MAX));
  }
  function chartTplDelete(storage, name) { return write(storage, chartTplList(storage).filter((t) => t.name !== name)); }

  // ── My default (Template → Save As Default) ──────────
  // One saved look that every NEW chart opens with (a new tab, a new pane of a
  // layout). Charts that exist keep their own look. Without one, a new chart copies
  // the selected chart, as before. The platform's own look (CHART_LOOK_DEFAULTS) is
  // always one click away: Template → Apply Platform Default.
  const CHART_DEFAULT_KEY = 'nx.chart.defaultLook';
  function chartDefaultLoad(storage) {
    try {
      const raw = storage && storage.getItem(CHART_DEFAULT_KEY);
      const v = raw ? JSON.parse(raw) : null;
      return v && typeof v === 'object' ? chartLookClean(v) : null;
    } catch (_) { return null; }
  }
  function chartDefaultSave(storage, look) {
    try { storage.setItem(CHART_DEFAULT_KEY, JSON.stringify(chartLookClean(look))); return true; } catch (_) { return false; }
  }
  function chartDefaultClear(storage) { try { storage.removeItem(CHART_DEFAULT_KEY); } catch (_) {} }
  // ── The Platform Default (the owner's, admin → Settings → Trading → Default chart look) ──
  // Stamped into /trade by the server; none = the built-in look (CHART_LOOK_DEFAULTS).
  let platformLook = null;
  function chartSetPlatformLook(raw) {
    platformLook = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? chartLookClean(raw) : null;
  }
  // A fresh cleaned copy every time: charts never share the object.
  function chartPlatformLook() { return chartLookClean(platformLook); }
  function chartSameLook(a, b) { return JSON.stringify(chartLookClean(a)) === JSON.stringify(chartLookClean(b)); }
  // The look a new chart opens with: my default, else a copy of `fromLook` (the selected
  // chart), else — nothing to copy, a brand-new chart — the Platform Default.
  function chartNewLook(storage, fromLook) {
    return chartDefaultLoad(storage) || (fromLook ? chartLookClean(fromLook) : chartPlatformLook());
  }

  const API = {
    CHART_LOOK_DEFAULTS, CHART_SCALE_SIZES, CHART_TPL_KEY, CHART_PRICE_SOURCES, CHART_TZ_IDS,
    chartDayKey, chartFmtVol, chartPrevDayClose,
    CHART_DATE_FORMATS, chartTagLayout, chartWithAlpha, chartQuoteCcy, chartPinLeftIndex,
    chartPaintCandles, chartLineDash, chartSymbolKey, chartIsUp, chartSourceOf, chartPaintCandle, chartTimeLabel, chartTzOptions,
    chartDecimalsOf, chartDataDecimals, chartFmtFixed,
    chartLookClean, chartLookClone, chartPriceRange, chartLookRight, chartDash, chartColorVisible,
    chartBgAt, chartBgCss, chartPaintBackground, chartPaintWatermark, chartTplList, chartTplSave, chartTplDelete,
    CHART_DEFAULT_KEY, chartDefaultLoad, chartDefaultSave, chartDefaultClear, chartNewLook,
    chartSetPlatformLook, chartPlatformLook, chartSameLook,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const n in API) root[n] = API[n]; }
})(typeof window !== 'undefined' ? window : null);
