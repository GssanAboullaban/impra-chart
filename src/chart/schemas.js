// terminal/chart/schemas.js — Chart Settings tabs and rows, TradingView's labels
// and order, in the drawing window's row format (terminal/draw/settings-window.js
// dsetTabHTML). Only tabs whose every option works are listed; each later part
// adds its tab here.
(function (root) {
  const load = (p) => (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(p) : root;
  const L = load('./look.js');
  const gridOn = (dir) => (d) => d.grid.mode === 'both' || d.grid.mode === dir;
  // Symbol tab rows follow the chart type of the pane being edited (no context → candles, the default type).
  const isType = (...ts) => (d, x) => ts.includes((x && x.chartType) || 'candle');
  const LINE3 = ['line', 'linemarkers', 'step'];
  // One colour-line button (colour + thickness + style) for a symbol line.
  const lineCtl = (k) => ({ colorLine: { color: 'symbol.' + k + 'Color', width: 'symbol.' + k + 'Width', style: 'symbol.' + k + 'Style' } });
  const SOURCES = L.CHART_PRICE_SOURCES;
  // Scales and lines: TradingView's "Value, line" family for a price-scale item.
  const VIS = [['valueLine', 'Value, line'], ['value', 'Value'], ['line', 'Line'], ['hidden', 'Hidden']];
  const shown = (path) => (d) => path.split('.').reduce((o, k) => o[k], d) !== 'hidden';
  // Trading tab (part 5): edits the one trading object for all charts, as { trading }.
  const TR = (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('./trading.js') : root;
  const PL = TR.CHART_PL_FORMATS;
  const tr = (k) => (d) => !!d.trading[k];
  // Timeframes tab: the favorite timeframes, one list for every chart, as { tf: { id: bool } }.
  const TFS = (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('../shared/timeframes.js') : root;
  const TF_ROWS = TFS.TF_GROUPS ? TFS.TF_GROUPS.reduce((rows, g) => rows.concat([{ section: g.label }],
    TFS.TF_LIST.filter((t) => t.group === g.id).map((t) => ({ check: 'tf.' + t.id, label: t.name }))), []) : [];
  const CHART_SCHEMA = {
    title: 'Settings',
    tabs: [
      {
        id: 'symbol', label: 'Symbol',
        icon: '<path d="M7 4v16M17 6v14"/><rect x="5" y="8" width="4" height="7"/><rect x="15" y="10" width="4" height="6"/>',
        rows: [
          // Each chart type's own rows (TradingView's Symbol tab; terminal/chart/types.js).
          { section: 'BARS', when: isType('bars') },
          { check: 'symbol.barsPrevClose', label: 'Color bars based on previous close', when: isType('bars') },
          { label: 'Up color', when: isType('bars'), controls: [{ color: 'symbol.barsUp' }] },
          { label: 'Down color', when: isType('bars'), controls: [{ color: 'symbol.barsDown' }] },
          { check: 'symbol.barsHlc', label: 'HLC bars', when: isType('bars') },
          { check: 'symbol.barsThin', label: 'Thin bars', when: isType('bars') },
          { section: 'CANDLES', when: isType('candle') },
          { section: 'VOLUME CANDLES', when: isType('volcandle') },
          { check: 'symbol.prevClose', label: 'Color bars based on previous close', when: isType('candle', 'volcandle') },
          { check: 'symbol.bodyShow', label: 'Body', when: isType('candle', 'volcandle'), controls: [{ color: 'symbol.bodyUp' }, { color: 'symbol.bodyDown' }] },
          { check: 'symbol.borderShow', label: 'Borders', when: isType('candle', 'volcandle'), controls: [{ color: 'symbol.borderUp' }, { color: 'symbol.borderDown' }] },
          { check: 'symbol.wickShow', label: 'Wick', when: isType('candle', 'volcandle'), controls: [{ color: 'symbol.wickUp' }, { color: 'symbol.wickDown' }] },
          { section: 'HOLLOW CANDLES', when: isType('hollow') },
          { check: 'symbol.hollowBodyShow', label: 'Body', when: isType('hollow'), controls: [{ color: 'symbol.hollowBodyUp' }, { color: 'symbol.hollowBodyDown' }] },
          { check: 'symbol.hollowBorderShow', label: 'Borders', when: isType('hollow'), controls: [{ color: 'symbol.hollowBorderUp' }, { color: 'symbol.hollowBorderDown' }] },
          { check: 'symbol.hollowWickShow', label: 'Wick', when: isType('hollow'), controls: [{ color: 'symbol.hollowWickUp' }, { color: 'symbol.hollowWickDown' }] },
          { section: 'HEIKIN ASHI', when: isType('heikin') },
          { check: 'symbol.haPrevClose', label: 'Color bars based on previous close', when: isType('heikin') },
          { check: 'symbol.haBodyShow', label: 'Body', when: isType('heikin'), controls: [{ color: 'symbol.haBodyUp' }, { color: 'symbol.haBodyDown' }] },
          { check: 'symbol.haBorderShow', label: 'Borders', when: isType('heikin'), controls: [{ color: 'symbol.haBorderUp' }, { color: 'symbol.haBorderDown' }] },
          { check: 'symbol.haWickShow', label: 'Wick', when: isType('heikin'), controls: [{ color: 'symbol.haWickUp' }, { color: 'symbol.haWickDown' }] },
          { section: 'LINE', when: isType('line') },
          { section: 'LINE WITH MARKERS', when: isType('linemarkers') },
          { section: 'STEP LINE', when: isType('step') },
          { label: 'Price source', when: isType(...LINE3), controls: [{ select: 'symbol.lineSource', options: SOURCES }] },
          { label: 'Line', when: isType(...LINE3), controls: [lineCtl('line')] },
          { section: 'AREA', when: isType('area') },
          { label: 'Price source', when: isType('area'), controls: [{ select: 'symbol.areaSource', options: SOURCES }] },
          { label: 'Line', when: isType('area'), controls: [{ colorLine: { color: 'symbol.areaColor', width: 'symbol.areaWidth', style: 'symbol.areaStyle' } }] },
          { label: 'Fill', when: isType('area'), controls: [{ color: 'symbol.areaTop' }, { color: 'symbol.areaBottom' }] },
          { section: 'HLC AREA', when: isType('hlcarea') },
          { label: 'High line', when: isType('hlcarea'), controls: [lineCtl('hlcHigh')] },
          { label: 'Low line', when: isType('hlcarea'), controls: [lineCtl('hlcLow')] },
          { label: 'Close line', when: isType('hlcarea'), controls: [lineCtl('hlcClose')] },
          { label: 'Fill top area', when: isType('hlcarea'), controls: [{ color: 'symbol.hlcFillTop' }] },
          { label: 'Fill bottom area', when: isType('hlcarea'), controls: [{ color: 'symbol.hlcFillBottom' }] },
          { section: 'BASELINE', when: isType('baseline') },
          { label: 'Price source', when: isType('baseline'), controls: [{ select: 'symbol.baseSource', options: SOURCES }] },
          { label: 'Base level', when: isType('baseline'), controls: [{ number: 'symbol.baseLevel', min: 0, max: 100, suffix: '%' }] },
          { label: 'Top line', when: isType('baseline'), controls: [lineCtl('baseTop')] },
          { label: 'Fill top area', when: isType('baseline'), controls: [{ color: 'symbol.baseTopFill1' }, { color: 'symbol.baseTopFill2' }] },
          { label: 'Bottom line', when: isType('baseline'), controls: [lineCtl('baseBottom')] },
          { label: 'Fill bottom area', when: isType('baseline'), controls: [{ color: 'symbol.baseBottomFill1' }, { color: 'symbol.baseBottomFill2' }] },
          { section: 'COLUMNS', when: isType('columns') },
          { label: 'Price source', when: isType('columns'), controls: [{ select: 'symbol.colSource', options: SOURCES }] },
          { check: 'symbol.colPrevClose', label: 'Color bars based on previous close', when: isType('columns') },
          { label: 'Columns', when: isType('columns'), controls: [{ color: 'symbol.colUp' }, { color: 'symbol.colDown' }] },
          { section: 'HIGH-LOW', when: isType('hilo') },
          { check: 'symbol.hiloBodyShow', label: 'Body', when: isType('hilo'), controls: [{ color: 'symbol.hiloBody' }] },
          { check: 'symbol.hiloBorderShow', label: 'Borders', when: isType('hilo'), controls: [{ color: 'symbol.hiloBorder' }] },
          { check: 'symbol.hiloLabelsShow', label: 'Labels', when: isType('hilo'), controls: [{ color: 'symbol.hiloLabels' }] },
          { section: 'DATA MODIFICATION' },
          { label: 'Timezone', controls: [{ select: 'symbol.timezone', options: L.chartTzOptions() }] },
        ],
      },
      {
        id: 'status', label: 'Status line',
        icon: '<path d="M4 6h16M4 11h11M4 16h7"/><circle cx="18" cy="15" r="2.5"/>',
        rows: [
          { section: 'SYMBOL' },
          { check: 'status.logo', label: 'Logo' },
          { check: 'status.title', label: 'Title', controls: [{ select: 'status.titleMode', options: [['description', 'Description'], ['ticker', 'Ticker'], ['tickerDesc', 'Ticker and description']], when: (d) => d.status.title }] },
          { check: 'status.values', label: 'Chart values' },
          { check: 'status.barChange', label: 'Bar change values' },
          { check: 'status.dayChange', label: 'Last day change values' },
          { check: 'status.volume', label: 'Volume' },
          { section: 'INDICATORS' },
          { check: 'status.indTitles', label: 'Titles' },
          { check: 'status.indInputs', label: 'Inputs', when: (d) => d.status.indTitles },
          { check: 'status.indValues', label: 'Values' },
          { check: 'status.background', label: 'Background', controls: [{ color: 'status.bgColor', when: (d) => d.status.background }] },
        ],
      },
      {
        id: 'scales', label: 'Scales and lines',
        icon: '<path d="M18 3v18M18 6h-3M18 10h-2M18 14h-3M18 18h-2M3 20l9-9 3 3"/>',
        rows: [
          { section: 'PRICE SCALE' },
          { label: 'Currency and Unit', controls: [{ select: 'labels.currencyUnit', options: [['always', 'Always visible'], ['hover', 'Visible on mouse over'], ['hidden', 'Hidden']] }] },
          { section: 'PRICE LABELS & LINES' },
          { check: 'labels.noOverlap', label: 'No overlapping labels' },
          { check: 'labels.plusButton', label: 'Plus button' },
          { check: 'labels.countdown', label: 'Countdown to bar close' },
          { label: 'Symbol', controls: [{ select: 'labels.symbol', options: VIS }] },
          { label: 'High and low', controls: [{ select: 'labels.highLow', options: VIS }, { color: 'labels.highLowColor', when: shown('labels.highLow') }] },
          { label: 'Bid and ask', controls: [{ select: 'labels.bidAsk', options: VIS }, { color: 'labels.bidColor', when: shown('labels.bidAsk') }, { color: 'labels.askColor', when: shown('labels.bidAsk') }] },
          { label: 'Indicators and financials', controls: [{ select: 'labels.indicators', options: [['nameValue', 'Name, value'], ['value', 'Value'], ['hidden', 'Hidden']] }] },
          { section: 'TIME SCALE' },
          { check: 'time.dayOfWeek', label: 'Day of week on labels' },
          { label: 'Date format', controls: [{ select: 'time.dateFormat', options: L.CHART_DATE_FORMATS }] },
          { label: 'Time hours format', controls: [{ select: 'time.hours', options: [['24', '24-hours'], ['12', '12-hours']] }] },
          { check: 'time.pinLeft', label: 'Save chart left edge position when changing interval' },
        ],
      },
      {
        id: 'canvas', label: 'Canvas',
        icon: '<path d="M14 4l6 6-9 9H5v-6z"/><path d="M12 6l6 6"/>',
        rows: [
          { section: 'CHART BASIC STYLES' },
          { label: 'Background', controls: [
            { select: 'background.type', options: [['solid', 'Solid'], ['gradient', 'Gradient']] },
            { color: 'background.color' },
            { color: 'background.color2', when: (d) => d.background.type === 'gradient' },
          ] },
          { label: 'Grid lines', controls: [
            { select: 'grid.mode', options: [['both', 'Vert and horz'], ['vert', 'Vert only'], ['horz', 'Horz only'], ['none', 'None']] },
            { color: 'grid.vColor', when: gridOn('vert') },
            { color: 'grid.hColor', when: gridOn('horz') },
          ] },
          { label: 'Crosshair', controls: [{ colorLine: { color: 'crosshair.color', width: 'crosshair.width', style: 'crosshair.style' } }] },
          { label: 'Watermark', controls: [
            { select: 'watermark.show', options: [['hidden', 'Hidden'], ['visible', 'Visible']] },
            { color: 'watermark.color' },
          ] },
          { section: 'SCALES' },
          { label: 'Text', controls: [
            { color: 'scales.textColor' },
            { select: 'scales.fontSize', options: [[10, '10'], [11, '11'], [12, '12'], [13, '13'], [14, '14']] },
          ] },
          { label: 'Lines', controls: [{ color: 'scales.lineColor' }] },
          { section: 'MARGINS' },
          { label: 'Top', controls: [{ number: 'margins.top', min: 0, max: 40, suffix: '%' }] },
          { label: 'Bottom', controls: [{ number: 'margins.bottom', min: 0, max: 40, suffix: '%' }] },
          { label: 'Right', controls: [{ number: 'margins.right', min: 0, max: 100, suffix: 'bars' }] },
        ],
      },
      {
        id: 'trading', label: 'Trading', target: 'trading',
        icon: '<path d="M7 4v14M4 15l3 3 3-3M17 20V6M14 9l3-3 3 3"/>',
        rows: [
          { section: 'GENERAL' },
          { check: 'trading.buySell', label: 'Buy/sell buttons' },
          { check: 'trading.instant', label: 'Instant order placement' },
          { check: 'trading.sound', label: 'Play sound for executions' },
          { label: 'Notifications', controls: [{ select: 'trading.notify', options: [['all', 'All events'], ['rejections', 'Rejection only']] }] },
          { section: 'APPEARANCE' },
          { check: 'trading.positions', label: 'Positions' },
          { check: 'trading.positionsPL', label: 'Profit & loss', indent: true, when: tr('positions'),
            controls: [{ select: 'trading.plFormat', options: PL, when: tr('positionsPL') }] },
          { check: 'trading.orders', label: 'Orders' },
          { label: 'Brackets profit & loss', indent: true, when: (d) => d.trading.positions || d.trading.orders,
            controls: [{ select: 'trading.bracketFormat', options: PL }] },
          { check: 'trading.executions', label: 'Executions' },
          { check: 'trading.execLabels', label: 'Execution labels', indent: true, when: tr('executions') },
          { check: 'trading.extendLines', label: 'Extended price line for positions and orders' },
          { label: 'Orders and positions alignment', controls: [{ select: 'trading.align', options: [['left', 'Left'], ['center', 'Center'], ['right', 'Right']] }] },
        ],
      },
      {
        // Price alerts (2026-10-20, TradingView's Alerts tab): how alerts look and sound — one set for this browser,
        // like Trading (the page's chartAlerts* hooks; terminal/alerts/model.js ALERT_PREFS).
        id: 'alerts', label: 'Alerts', target: 'alerts',
        icon: '<circle cx="12" cy="13" r="7"/><path d="M12 10v3l2 1.5M5 4 2.5 6.5M19 4l2.5 2.5"/>',
        rows: [
          { section: 'ALERTS' },
          { label: 'Alert lines', controls: [{ color: 'alerts.color' }] },
          { check: 'alerts.onlyActive', label: 'Only show active alerts' },
          { label: 'Alert volume', controls: [{ range: 'alerts.volume', min: 0, max: 100, suffix: '%', label: 'Alert volume' }] },
          { check: 'alerts.hidePopups', label: 'Hide pop-ups after 3 seconds' },
        ],
      },
      {
        // Ticked = a button on the toolbar (the timeframe on screen always shows); the last one can't be unticked.
        id: 'timeframes', label: 'Timeframes', target: 'timeframes',
        icon: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        rows: TF_ROWS,
      },
    ],
  };
  const API = { CHART_SCHEMA };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const n in API) root[n] = API[n]; }
})(typeof window !== 'undefined' ? window : null);
