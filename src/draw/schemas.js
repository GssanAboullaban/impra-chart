// terminal/draw/schemas.js — each drawing tool's settings, as a list the window
// builds itself from (one builder, eight windows). Part 1: each tool's CURRENT
// fields in TradingView's layout; parts 2–5 add TradingView's other options.
//
// Row kinds:     { label?, controls }  { check, label, controls? }  { textarea }  { section }  { fibLevels }
// Control kinds: { color }  { line: { width, style } }  { select, options: [[value, label]] }  { fontSize }
//                { number, min, max, suffix }  { text }
// Every string in `color`/`select`/`check`/… is a field path on the drawing ('levels.3.color').
(function (root) {
  const LINE = { label: 'Line', controls: [{ color: 'color' }, { line: { width: 'width', style: 'style' } }] };
  const style = (rows) => [{ id: 'style', label: 'Style', rows }];

  const DRAW_SCHEMAS = {
    trend: { title: 'Trend Line', tabs: style([
      LINE,
      { check: 'extendLeft', label: 'Extend left line' },
      { check: 'extendRight', label: 'Extend right line' },
      { check: 'priceLabels', label: 'Price labels' },
    ]) },
    arrow: { title: 'Arrow', tabs: style([
      LINE,
      { label: 'Arrowhead size', controls: [{ select: 'headSize', options: [['S', 'Small'], ['M', 'Medium'], ['L', 'Large']] }] },
      { check: 'bothEnds', label: 'Both ends' },
    ]) },
    hline: { title: 'Horizontal Line', tabs: style([
      LINE,
      { check: 'priceLabel', label: 'Price label' },
      { label: 'Extend', controls: [{ select: 'extend', options: [['both', 'Both'], ['right', 'Right'], ['left', 'Left'], ['segment', 'Segment']] }] },
      { label: 'Label text', controls: [{ text: 'labelText' }] },
    ]) },
    vline: { title: 'Vertical Line', tabs: style([
      LINE,
      { check: 'timeLabel', label: 'Time label' },
      { label: 'Extend', controls: [{ select: 'extend', options: [['both', 'Both'], ['up', 'Up'], ['down', 'Down']] }] },
      { label: 'Label text', controls: [{ text: 'labelText' }] },
    ]) },
    rect: { title: 'Rectangle', tabs: style([
      { label: 'Border', controls: [{ color: 'borderColor' }, { line: { width: 'borderWidth', style: 'style' } }] },
      { label: 'Fill', controls: [{ color: 'fillColor' }, { number: 'fillOpacity', min: 0, max: 100, suffix: '%' }] },
      { check: 'priceLabels', label: 'Price labels' },
      { label: 'Label text', controls: [{ text: 'labelText' }] },
    ]) },
    fib: { title: 'Fib Retracement', tabs: style([
      { label: 'Trend line', controls: [{ color: 'color' }, { line: { width: 'width', style: 'style' } }] },
      { fibLevels: 'levels' },
      { check: 'fillBetween', label: 'Background' },
      { check: 'showPriceValues', label: 'Prices' },
    ]) },
    text: { title: 'Text', tabs: [{ id: 'style', label: 'Text', rows: [
      { controls: [{ color: 'textColor' }, { fontSize: 'fontSize' }] },
      { textarea: 'text' },
      { label: 'Background', controls: [{ select: 'bgMode', options: [['none', 'None'], ['solid', 'Solid'], ['translucent', 'Translucent']] }, { color: 'bgColor' }] },
      { check: 'border', label: 'Border' },
    ] }] },
    ruler: { title: 'Ruler', tabs: style([
      LINE,
      { label: 'Unit', controls: [{ select: 'unit', options: [['pips', 'Pips'], ['points', 'Points'], ['percent', 'Percent']] }] },
      { check: 'showTimeDelta', label: 'Show time delta' },
      { check: 'persist', label: 'Persist on chart' },
    ]) },
  };

  const API = { DRAW_SCHEMAS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const n in API) root[n] = API[n]; }
})(typeof window !== 'undefined' ? window : null);
