// trading-views/chart-window-trading.test.js — Chart Settings → Trading tab through the
// REAL window (terminal/chart/window.js) on a minimal fake page: it edits the one
// trading object (not the pane's look), Cancel puts it back — 1-click included, a
// real-money switch — Ok commits it, Apply Platform Default resets it, and a page without
// the trading hooks never shows the tab.
// "One setup for all charts".
const assert = require('assert');

// ── a minimal page: just what window.js touches ──
function El() {
  this.style = {}; this.attrs = {}; this.listeners = {}; this.className = ''; this._html = ''; this._bd = null;
}
El.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); };
El.prototype.getAttribute = function (k) { return k in this.attrs ? this.attrs[k] : null; };
El.prototype.addEventListener = function (t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); };
El.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, width: 680, height: 600 }; };
El.prototype.querySelector = function (sel) { if (sel === '.dset-bd') return this._bd || (this._bd = new El()); return null; };
El.prototype.querySelectorAll = function () { return { forEach() {} }; };
Object.defineProperty(El.prototype, 'innerHTML', { get() { return this._html; }, set(v) { this._html = v; this._bd = null; } });
Object.defineProperty(El.prototype, 'classList', { get() { const el = this; return { contains: (c) => el.className.split(' ').includes(c), add() {}, remove() {}, toggle() {} }; } });
const els = { chartSettings: new El(), chartSettingsScrim: new El() };
const mem = { 'nx.chart.settingsTab': 'trading' };
global.window = global;
global.document = { getElementById: (id) => els[id] || null, addEventListener() {}, removeEventListener() {} };
global.addEventListener = () => {}; global.innerWidth = 1440; global.innerHeight = 900;
global.matchMedia = () => ({ matches: false });
global.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };

const T = require('../src/chart/trading.js');
const L = require('../src/chart/look.js');
const W = require('../src/draw/settings-window.js');
const { CHART_SCHEMA } = require('../src/chart/schemas.js');
const CW = require('../src/chart/window.js');

// ── the page's hooks (trading.html defines these) ──
global.opState = { oneClick: false };
global.CHART_TRADING = T.chartTradingClean(null);
let changed = 0, commits = 0, redraws = 0;
global.chartTradingTarget = () => { CHART_TRADING.instant = !!opState.oneClick; return { trading: CHART_TRADING }; };
global.chartTradingChanged = () => { changed++; opState.oneClick = !!CHART_TRADING.instant; };
global.chartTradingCommit = () => { commits++; };
const pane = { look: L.chartLookClean(null) };
global.focusedPane = () => pane;
global.drawChart = () => { redraws++; };
global.chartTabsSave = () => {};

const trTab = CHART_SCHEMA.tabs.find((t) => t.id === 'trading');
const idx = (path) => W.dsetTabHTML(trTab, { trading: CHART_TRADING }, {}).controls.findIndex((c) => c.path === path);
const tick = (path, on) => {
  const i = idx(path);
  assert.ok(i >= 0, path + ' is on the tab');
  for (const fn of els.chartSettings.listeners.change) fn({ target: { hasAttribute: () => true, getAttribute: () => String(i), checked: on } });
};

// opens on the Trading tab (last tab remembered), showing the trading rows, not the look's
assert.strictEqual(CW.chartSetOpen(pane), true);
assert.ok(els.chartSettings._bd.innerHTML.includes('Instant order placement'), 'the Trading tab is showing');
assert.ok(els.chartSettings._bd.innerHTML.includes('data-c='), 'with live controls');
assert.strictEqual(els.chartSettings._bd.getAttribute('data-tab-body'), 'trading', 'the body knows its tab (wide labels)');
assert.strictEqual(els.chartSettings._bd.getAttribute('data-tab'), null, 'never data-tab: that marks the tab buttons');

// a tick changes the shared trading object live and tells the page
tick('trading.instant', true);
assert.strictEqual(CHART_TRADING.instant, true);
assert.strictEqual(opState.oneClick, true, '1-click switched on live');
assert.ok(changed >= 1);
tick('trading.orders', false);
assert.strictEqual(CHART_TRADING.orders, false);
assert.deepStrictEqual(pane.look, L.chartLookClean(null), "the pane's look is untouched");

// Cancel: everything back, 1-click included
CW.chartSetCancel();
assert.strictEqual(CW.chartSetIsOpen(), false);
assert.strictEqual(CHART_TRADING.orders, true, 'Cancel restores the trading object');
assert.strictEqual(CHART_TRADING.instant, false);
assert.strictEqual(opState.oneClick, false, 'Cancel switches 1-click back off');
assert.strictEqual(commits, 0, 'Cancel commits nothing');

// Ok: commits, keeps the change
CW.chartSetOpen(pane);
tick('trading.executions', false);
CW.chartSetOk();
assert.strictEqual(commits, 1);
assert.strictEqual(CHART_TRADING.executions, false);

// Apply Platform Default resets the look AND the trading tab (1-click → off, the safe way)
opState.oneClick = true;
CW.chartSetOpen(pane);
assert.strictEqual(CHART_TRADING.instant, true, 'the window mirrors 1-click on open');
pane.look.grid.mode = 'none';
CW.chartSetApplyDefaults();   // = Template → Apply Platform Default
assert.strictEqual(pane.look.grid.mode, 'both');
assert.strictEqual(CHART_TRADING.executions, true);
assert.strictEqual(opState.oneClick, false);
CW.chartSetCancel();
assert.strictEqual(opState.oneClick, true, 'and Cancel undoes Apply Platform Default too');
assert.strictEqual(CHART_TRADING.executions, false);

// 🔴 a click on a control INSIDE the body opens that control — the body's own marker
// must never read as a tab click (found by the browser probe: the colour boxes and
// menus on every tab stopped opening). A tiny `closest` over real attribute names.
{
  function Node(tag, attrs, cls, parent) { this.tagName = tag; this.attrs = attrs || {}; this.cls = cls || []; this.parentNode = parent || null; }
  Node.prototype.getAttribute = function (k) { return k in this.attrs ? this.attrs[k] : null; };
  Node.prototype.hasAttribute = function (k) { return k in this.attrs; };
  Node.prototype.matches = function (sel) {
    return sel.split(',').some((one) => {
      const m = /^(\w+)?((?:\.[\w-]+)*)((?:\[[\w-]+\])*)$/.exec(one.trim());
      if (!m) throw new Error('selector not supported here: ' + one);
      if (m[1] && m[1].toUpperCase() !== this.tagName) return false;
      for (const c of (m[2].match(/\.[\w-]+/g) || [])) if (!this.cls.includes(c.slice(1))) return false;
      for (const a of (m[3].match(/\[[\w-]+\]/g) || [])) if (!(a.slice(1, -1) in this.attrs)) return false;
      return true;
    });
  };
  Node.prototype.closest = function (sel) { for (let n = this; n; n = n.parentNode) if (n.matches(sel)) return n; return null; };
  CW.chartSetOpen(pane);
  const bd = els.chartSettings._bd;
  const bodyNode = new Node('DIV', Object.assign({}, bd.attrs), ['dset-bd'], new Node('DIV', {}, ['dset', 'cset']));
  const i = idx('trading.notify');
  const btn = new Node('BUTTON', { 'data-c': String(i) }, ['dset-dd'], bodyNode);
  const P = require('../src/draw/pickers.js');
  const realMenu = P.dsetOpenMenu; let menus = 0;
  P.dsetOpenMenu = () => { menus++; };
  for (const fn of els.chartSettings.listeners.click) fn({ target: btn });
  P.dsetOpenMenu = realMenu;
  assert.strictEqual(menus, 1, 'clicking the Notifications box opens its menu');
  CW.chartSetCancel();
}

// ── Template menu: my default for new charts, and the platform's own look always one click away ──
{
  const P = require('../src/draw/pickers.js');
  const realMenu = P.dsetOpenMenu;
  let items = null; P.dsetOpenMenu = (anchor, list) => { items = list; };
  const toasts = []; global.showToast = (t, b) => toasts.push(t + ' | ' + b);
  const openTpl = () => {
    items = null;
    const act = { getAttribute: (k) => (k === 'data-act' ? 'tpl' : null) };
    for (const fn of els.chartSettings.listeners.click) fn({ target: { closest: (sel) => (sel === '[data-act]' ? act : null) } });
    return items;
  };
  const labels = () => openTpl().filter((i) => i.label).map((i) => i.label);
  const pick = (l) => { const it = openTpl().find((i) => i.label === l); assert.ok(it, l + ' in the menu'); it.onClick(); };
  delete mem['nx.chart.defaultLook'];
  CW.chartSetOpen(pane);
  assert.deepStrictEqual(labels(), ['Save As…', 'Save As Default', 'Apply Platform Default'], 'no default saved yet');
  // save the current look as my default
  pane.look.grid.mode = 'vert'; pane.look.background.color = '#123456';
  pick('Save As Default');
  assert.ok(mem['nx.chart.defaultLook'] && JSON.parse(mem['nx.chart.defaultLook']).grid.mode === 'vert', 'saved as my default');
  assert.ok(toasts.some((t) => /new charts/i.test(t)), 'a pop-up says so: ' + toasts.join(' / '));
  assert.deepStrictEqual(labels(), ['Save As…', 'Save As Default', 'Apply My Default', 'Apply Platform Default', 'Remove My Default'], 'with a default saved');
  // the platform's own look, any time
  pick('Apply Platform Default');
  assert.deepStrictEqual(pane.look, L.chartLookClean(null), 'Apply Platform Default = the original look (none set by the owner)');
  // …and once the owner set one in the admin panel, THAT is the Platform Default
  L.chartSetPlatformLook({ background: { color: '#0b1324' }, grid: { mode: 'horz' } });
  pick('Apply Platform Default');
  assert.strictEqual(pane.look.background.color, '#0b1324'); assert.strictEqual(pane.look.grid.mode, 'horz');
  L.chartSetPlatformLook(null);
  // my default back
  pick('Apply My Default');
  assert.strictEqual(pane.look.grid.mode, 'vert'); assert.strictEqual(pane.look.background.color, '#123456');
  // remove it: new charts go back to copying the selected chart
  pick('Remove My Default');
  assert.ok(!('nx.chart.defaultLook' in mem), 'removed');
  assert.deepStrictEqual(labels(), ['Save As…', 'Save As Default', 'Apply Platform Default']);
  // any saved template can become my default (★ beside it; filled for the one that is)
  L.chartTplSave(localStorage, 'Night', L.chartLookClean({ background: { color: '#000000' }, grid: { mode: 'none' } }));
  L.chartTplSave(localStorage, 'Day', L.chartLookClean({ background: { color: '#ffffff' } }));
  let rows = openTpl().filter((i) => i.onDelete);
  assert.deepStrictEqual(rows.map((i) => i.label), ['Day', 'Night'], 'saved templates listed');
  assert.ok(rows.every((i) => typeof i.onStar === 'function' && i.starred === false), 'each can be set as my default; none is yet');
  toasts.length = 0;
  rows.find((i) => i.label === 'Night').onStar();
  const d = JSON.parse(mem['nx.chart.defaultLook']);
  assert.strictEqual(d.background.color, '#000000'); assert.strictEqual(d.grid.mode, 'none');
  assert.ok(toasts.some((t) => /Night/.test(t) && /new charts/i.test(t)), 'a pop-up names it: ' + toasts.join(' / '));
  rows = openTpl().filter((i) => i.onDelete);
  assert.deepStrictEqual(rows.map((i) => i.label + ':' + i.starred), ['Day:false', 'Night:true'], 'the default one is starred');
  assert.ok(labels().includes('Remove My Default'));
  assert.notDeepStrictEqual(pane.look.background.color, '#000000', 'setting a default does not change the chart you are on');
  pick('Remove My Default');
  delete mem['nx.chart.tpl'];
  CW.chartSetCancel();
  P.dsetOpenMenu = realMenu;
}

// ── another page (the admin's "Default chart look" card) opens the same window with its own title,
// its own Template menu and a signal when it closes
{
  const P = require('../src/draw/pickers.js');
  const realMenu = P.dsetOpenMenu;
  let items = null; P.dsetOpenMenu = (anchor, list) => { items = list; };
  const closes = [];
  const ORIGINAL = L.chartLookClean(null), SAVED = L.chartLookClean({ grid: { mode: 'horz' } });
  pane.look = L.chartLookClean({ background: { color: '#123123' } });
  CW.chartSetOpen(pane, { title: 'Default chart look', onClose: (k) => closes.push(k),
    templates: [{ label: 'Original look', look: () => ORIGINAL }, { label: 'Saved Platform Default', look: () => SAVED }] });
  assert.ok(els.chartSettings.innerHTML.includes('>Default chart look<'), 'its own title');
  const act = { getAttribute: (k) => (k === 'data-act' ? 'tpl' : null) };
  for (const fn of els.chartSettings.listeners.click) fn({ target: { closest: (sel) => (sel === '[data-act]' ? act : null) } });
  assert.deepStrictEqual(items.map((i) => i.label), ['Original look', 'Saved Platform Default'], 'its own Template menu, nothing else');
  items[1].onClick();
  assert.strictEqual(pane.look.grid.mode, 'horz', 'a template applies to the look being edited');
  assert.notStrictEqual(pane.look, SAVED, 'as a copy');
  CW.chartSetOk();
  assert.deepStrictEqual(closes, ['ok']);
  CW.chartSetOpen(pane, { onClose: (k) => closes.push(k) });
  pane.look.grid.mode = 'none';
  CW.chartSetCancel();
  assert.deepStrictEqual(closes, ['ok', 'cancel']);
  assert.strictEqual(pane.look.grid.mode, 'horz', 'Cancel still puts the look back');
  CW.chartSetOpen(pane);
  assert.ok(els.chartSettings.innerHTML.includes('>Settings<'), 'the terminal keeps its own title');
  CW.chartSetCancel();
  P.dsetOpenMenu = realMenu;
}

// a page without the trading hooks never shows the tab
delete global.chartTradingTarget;
CW.chartSetOpen(pane);
assert.ok(!els.chartSettings.innerHTML.includes('data-tab="trading"'), 'no Trading tab without the page hooks');
assert.ok(!els.chartSettings._bd.innerHTML.includes('Instant order placement'), 'falls back to the first tab');
CW.chartSetCancel();
console.log('chart-window-trading: ok');
