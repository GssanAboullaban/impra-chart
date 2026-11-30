// trading-views/ind-windows.test.js — the Indicators window (terminal/indicators/dialog.js) and an
// indicator's settings window (settings.js) through their REAL code on a minimal fake page:
// search, sections, favourites, add by click / keyboard; settings rows per tab, live edits,
// Cancel puts the indicator back, Ok saves, Defaults → Reset / Save as default.
const assert = require('assert');

// ── a minimal page ──
function El() { this.style = {}; this.attrs = {}; this.listeners = {}; this.className = ''; this._html = ''; this._kids = {}; this.value = ''; }
El.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); };
El.prototype.getAttribute = function (k) { return k in this.attrs ? this.attrs[k] : null; };
El.prototype.hasAttribute = function (k) { return k in this.attrs; };
El.prototype.addEventListener = function (t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); };
El.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, width: 500, height: 600 }; };
El.prototype.querySelector = function (sel) { if (sel.includes('[data-id=')) return null; return this._kids[sel] || (this._kids[sel] = new El()); };
El.prototype.querySelectorAll = function () { return []; };
El.prototype.focus = function () {};
Object.defineProperty(El.prototype, 'innerHTML', { get() { return this._html; }, set(v) { this._html = v; this._kids = {}; } });
Object.defineProperty(El.prototype, 'classList', { get() { const el = this; return { contains: (c) => el.className.split(' ').includes(c), add() {}, remove() {}, toggle() {} }; } });
const els = { indDialog: new El(), indDialogScrim: new El(), indSettings: new El(), indSettingsScrim: new El(), indBtn: new El() };
const keyFns = [];
const mem = {};
global.window = global;
global.document = { getElementById: (id) => els[id] || null, addEventListener: (t, fn) => { if (t === 'keydown') keyFns.push(fn); },
  removeEventListener: (t, fn) => { const i = keyFns.indexOf(fn); if (i >= 0) keyFns.splice(i, 1); } };
global.addEventListener = () => {}; global.innerWidth = 1440; global.innerHeight = 900;
global.matchMedia = () => ({ matches: false });
global.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };

const D = require('../src/indicators/model.js');
const P = require('../src/draw/pickers.js');
const Dlg = require('../src/indicators/dialog.js');
const SW = require('../src/indicators/settings.js');
const W = require('../src/draw/settings-window.js');

// the page's hooks (trading.html)
const chart = D.indChartEmpty();
const added = [];
let redraws = 0, saves = 0, syncs = 0;
global.indAdd = (id) => { added.push(id); return D.indAddStudy(chart, id, localStorage); };
global.indToolbarSync = () => { syncs++; };
global.indChartTarget = () => chart;
global.indChanged = () => { saves++; };
global.drawChart = () => { redraws++; };
let lastMenu = null;
P.dsetOpenMenu = (btn, items) => { lastMenu = items; return {}; };
const fire = (el, type, ev) => { for (const fn of el.listeners[type] || []) fn(ev); };
// closest() as the real DOM: the element itself carries the attribute
function node(attrs) {
  const n = { attrs, hasAttribute: (k) => k in attrs, getAttribute: (k) => (k in attrs ? attrs[k] : null), classList: { contains: (c) => (attrs.class || '').split(' ').includes(c) } };
  n.closest = (sel) => {
    if (sel === '.indd-row') return (attrs.class || '').includes('indd-row') ? n : null;
    if (sel === '.dset-tab[data-tab]') return 'data-tab' in attrs ? n : null;
    if (sel === 'button[data-c]') return 'data-c' in attrs ? n : null;
    const m = /^\[([\w-]+)(?:="([^"]+)")?\]$/.exec(sel);
    if (m && m[1] in attrs && (m[2] == null || attrs[m[1]] === m[2])) return n;
    return null;
  };
  return n;
}
const key = (k) => { const ev = { key: k, preventDefault() {}, stopPropagation() {}, target: { tagName: 'DIV' } }; for (const fn of keyFns.slice()) fn(ev); };

// ══ the Indicators window ══
{
  assert.strictEqual(Dlg.indDialogOpen(), true);
  assert.ok(Dlg.indDialogIsOpen());
  const el = els.indDialog;
  assert.ok(el._html.includes('Indicators') && el._html.includes('SCRIPT NAME') && el._html.includes('placeholder="Search"'));
  assert.strictEqual(els.indDialogScrim.style.display, '');
  const nav = el.querySelector('.indd-nav'), list = el.querySelector('.indd-list');
  assert.ok(nav._html.includes('PERSONAL') && nav._html.includes('Favorites') && nav._html.includes('BUILT-IN') && nav._html.includes('Technicals'));
  assert.strictEqual((list._html.match(/class="indd-row/g) || []).length, 27, 'Technicals: all 27, A–Z');
  assert.ok(list._html.indexOf('Average Directional Index') < list._html.indexOf('Relative Strength Index'));
  // search
  fire(el, 'input', { target: { classList: { contains: (c) => c === 'indd-q' }, value: 'rsi' } });
  assert.strictEqual((el.querySelector('.indd-list')._html.match(/class="indd-row/g) || []).length, 2, 'rsi → RSI + Stoch RSI');
  fire(el, 'input', { target: { classList: { contains: (c) => c === 'indd-q' }, value: 'zzz' } });
  assert.ok(el.querySelector('.indd-list')._html.includes('No indicators match'));
  fire(el, 'input', { target: { classList: { contains: (c) => c === 'indd-q' }, value: '' } });
  // click a row → added (window stays open, as TradingView)
  fire(el, 'click', { target: node({ class: 'indd-row', 'data-id': 'rsi', 'data-i': '20' }) });
  assert.deepStrictEqual(added, ['rsi']); assert.ok(Dlg.indDialogIsOpen(), 'stays open');
  // star → favourite, saved in this browser; the toolbar ▾ follows
  fire(el, 'click', { target: node({ 'data-star': 'macd' }) });
  assert.deepStrictEqual(JSON.parse(mem[D.IND_FAV_KEY]), ['macd']); assert.ok(syncs >= 1);
  fire(el, 'click', { target: node({ 'data-sec': 'favorites' }) });
  const favList = el.querySelector('.indd-list')._html;
  assert.strictEqual((favList.match(/class="indd-row/g) || []).length, 1); assert.ok(favList.includes('★'));
  // keyboard: Enter adds the highlighted row
  key('Enter');
  assert.deepStrictEqual(added, ['rsi', 'macd']);
  fire(el, 'click', { target: node({ 'data-star': 'macd' }) });
  assert.ok(el.querySelector('.indd-list')._html.includes('Your favorite indicators show here'), 'empty favourites explain the star');
  key('Escape');
  assert.ok(!Dlg.indDialogIsOpen()); assert.strictEqual(els.indDialog.style.display, 'none');
  assert.strictEqual(keyFns.length, 0, 'its key listener is gone');
}

// ══ an indicator's settings ══
{
  const rsi = chart.studies.find((s) => s.id === 'rsi');
  assert.strictEqual(SW.indSetOpen(rsi.uid), true);
  const el = els.indSettings, bd = () => el.querySelector('.dset-bd');
  assert.ok(el._html.includes('<span class="dset-title">RSI</span>'), 'title = the short name');
  assert.ok(el._html.includes('>Inputs<') && el._html.includes('>Style<') && el._html.includes('>Visibility<'));
  assert.ok(el._html.includes('Defaults') && el._html.includes('Cancel') && el._html.includes('>Ok<'));
  let html = bd()._html;
  for (const t of ['RSI SETTINGS', 'RSI Length', 'Source', 'SMOOTHING', 'Type', 'Length']) assert.ok(html.includes(t), t);
  assert.ok(!html.includes('BB StdDev'), 'BB StdDev only with SMA + Bollinger Bands');
  const ctl = (path) => W.dsetTabHTML({ rows: SW.indSetTabs(rsi).find((t) => t.id === 'inputs').rows }, rsi).controls.findIndex((c) => c.path === path);
  // a live edit: the chart redraws, nothing is saved yet
  const r0 = redraws, s0 = saves;
  fire(el, 'input', { target: Object.assign(node({ 'data-c': String(ctl('inputs.length')) }), { value: '21' }) });
  assert.strictEqual(rsi.inputs.length, 21); assert.ok(redraws > r0); assert.strictEqual(saves, s0, 'not saved until Ok');
  fire(el, 'input', { target: Object.assign(node({ 'data-c': String(ctl('inputs.length')) }), { value: '14.6' }) });
  assert.strictEqual(rsi.inputs.length, 15, 'a length is a whole number');
  // the Smoothing type menu: a choice re-renders (BB StdDev appears)
  fire(el, 'click', { target: node({ 'data-c': String(ctl('inputs.maType')) }) });
  lastMenu.find((m) => m.label === 'SMA + Bollinger Bands').onClick();
  assert.strictEqual(rsi.inputs.maType, 'SMA + Bollinger Bands');
  assert.ok(bd()._html.includes('BB StdDev'));
  // Style tab
  fire(el, 'click', { target: node({ 'data-tab': 'style' }) });
  html = bd()._html;
  for (const t of ['RSI', 'RSI-based MA', 'Upper Bollinger Band', 'RSI Upper Band', 'RSI Middle Band', 'RSI Lower Band', 'RSI Background Fill',
    'Overbought Gradient Fill', 'OUTPUT VALUES', 'Precision', 'Labels on price scale', 'Values in status line', 'INPUT VALUES', 'Inputs in status line']) assert.ok(html.includes(t), t);
  const styleCtl = (path) => W.dsetTabHTML({ rows: SW.indSetTabs(rsi).find((t) => t.id === 'style').rows }, rsi).controls.findIndex((c) => c.path === path);
  fire(el, 'change', { target: Object.assign(node({ 'data-c': String(styleCtl('plots.0.visible')) }), { checked: false }) });
  assert.strictEqual(rsi.plots[0].visible, false);
  fire(el, 'input', { target: Object.assign(node({ 'data-c': String(styleCtl('bands.0.value')) }), { value: '80' }) });
  assert.strictEqual(rsi.bands[0].value, 80, 'a level moves');
  // Visibility tab
  fire(el, 'click', { target: node({ 'data-tab': 'visibility' }) });
  for (const t of ['Minutes', 'Hours', 'Days', 'Weeks']) assert.ok(bd()._html.includes(t), t);
  // Cancel: everything back
  fire(el, 'click', { target: node({ 'data-act': 'cancel' }) });
  assert.ok(!SW.indSetIsOpen());
  assert.strictEqual(rsi.inputs.length, 14); assert.strictEqual(rsi.inputs.maType, 'SMA');
  assert.strictEqual(rsi.plots[0].visible, true); assert.strictEqual(rsi.bands[0].value, 70);
  assert.ok(chart.studies.includes(rsi), 'the same object, put back in place');
  // Ok: kept and saved
  SW.indSetOpen(rsi.uid);
  fire(els.indSettings, 'input', { target: Object.assign(node({ 'data-c': String(ctl('inputs.length')) }), { value: '9' }) });
  const s1 = saves;
  fire(els.indSettings, 'click', { target: node({ 'data-act': 'ok' }) });
  assert.strictEqual(rsi.inputs.length, 9); assert.strictEqual(saves, s1 + 1, 'Ok saves the chart');
  // Defaults → Reset settings / Save as default
  SW.indSetOpen(rsi.uid);
  fire(els.indSettings, 'click', { target: node({ 'data-act': 'defaults' }) });
  assert.deepStrictEqual(lastMenu.map((m) => m.label), ['Reset settings', 'Save as default']);
  const uid = rsi.uid, pane = rsi.pane;
  lastMenu[0].onClick();
  assert.strictEqual(rsi.inputs.length, 14, 'factory settings'); assert.strictEqual(rsi.uid, uid); assert.strictEqual(rsi.pane, pane, 'stays where it is');
  rsi.inputs.length = 30;
  fire(els.indSettings, 'click', { target: node({ 'data-act': 'defaults' }) });
  lastMenu[1].onClick();
  assert.strictEqual(D.indStudyNew('rsi', localStorage).inputs.length, 30, 'Save as default: new RSIs open with it');
  key('Escape');
  assert.ok(!SW.indSetIsOpen()); assert.strictEqual(rsi.inputs.length, 9, 'Esc = Cancel');
}

// ── rows for every indicator ──
{
  const vw = SW.indSetTabs(D.indStudyFactory('vwap'));
  const html = W.dsetTabHTML({ rows: vw[0].rows }, D.indStudyFactory('vwap')).html;
  assert.ok(html.includes('Bands Multiplier #1') && (html.match(/dset-num/g) || []).length >= 4, 'tick + number on one row');
  assert.ok(html.includes('Hide VWAP on 1D or Above') && html.includes('Anchor Period'));
  const ao = SW.indSetTabs(D.indStudyFactory('ao'));
  assert.ok(ao[0].rows.some((r) => r.note), 'AO: no inputs → a note');
  const m = W.dsetTabHTML({ rows: SW.indSetTabs(D.indStudyFactory('macd'))[1].rows }, D.indStudyFactory('macd'));
  assert.strictEqual(m.controls.filter((c) => /^plots\.0\.colors\.\d$/.test(c.path)).length, 4, 'MACD histogram: four colours');
  const pv = W.dsetTabHTML({ rows: SW.indSetTabs(D.indStudyFactory('pivots'))[1].rows }, D.indStudyFactory('pivots'));
  assert.ok(pv.html.includes('S1/R1') && pv.html.includes('Show labels') && pv.html.includes('Labels position'));
  assert.ok(!pv.controls.some((c) => /type$/.test(c.path || '')), 'pivots: no plot type');
}

console.log('ind-windows.test: all passed');
