// terminal/chart/window.js — TradingView's Chart Settings window: tab list on the
// left, Template / Cancel / Ok, every change shown live on the chart it edits.
// Rows come from CHART_SCHEMA (schemas.js) through the drawing window's builder
// (terminal/draw/settings-window.js) and pickers. Edits ONE pane's `look`, and —
// on the Trading tab (target 'trading') — the one trading object every chart
// shares, through the page's chartTradingTarget / Changed / Commit hooks.
//
// 🔴 drawChart, drawPaneStatic, focusedPane, chartTabsSave, chartReparkRight and the
// chartTrading* hooks are top-level functions of trading.html: bare names, typeof-guarded.
(function (root) {
  const load = (p) => (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(p) : root;
  const W = load('../draw/settings-window.js');
  const P = load('../draw/pickers.js');
  const L = load('./look.js');
  const SC = load('./schemas.js');
  const TR = load('./trading.js');
  const TAB_KEY = 'nx.chart.settingsTab';
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // Put `look` back to `snap` IN PLACE — the pane (and the chart tabs record)
  // hold this same object.
  function chartSetRestore(look, snap) {
    for (const k of Object.keys(look)) delete look[k];
    Object.assign(look, JSON.parse(JSON.stringify(snap)));
    return look;
  }

  let S = null;   // { pane, snap, tr, trSnap, opts, tab, controls, el, scrim, keyFn }
  const doc = () => root.document;
  const store = () => { try { return root.localStorage; } catch (_) { return null; } };
  function chartSetIsOpen() { return !!S; }
  const narrow = () => !!(root.matchMedia && root.matchMedia('(max-width: 900px)').matches);
  // The Trading tab only where the page can hold its object (trading.html's hooks).
  const hasTrading = () => typeof chartTradingTarget === 'function';
  // The Timeframes tab only where the page holds the favorites (trading.html's chartTf* hooks).
  const hasTf = () => typeof chartTfTarget === 'function';
  // The Alerts tab only where the page holds the alert prefs (trading.html's chartAlerts* hooks).
  const hasAlerts = () => typeof chartAlertsTarget === 'function';
  const tabs = () => SC.CHART_SCHEMA.tabs.filter((t) => (t.target !== 'trading' || hasTrading()) && (t.target !== 'timeframes' || hasTf()) &&
    (t.target !== 'alerts' || hasAlerts()));
  const curTab = () => tabs().find((t) => t.id === S.tab) || tabs()[0];
  // What a tab edits: the pane's look, { trading } or { tf } — the objects every chart shares.
  const targetOf = (tab) => (tab && tab.target === 'trading' ? S.tr : tab && tab.target === 'timeframes' ? S.tfs
    : tab && tab.target === 'alerts' ? S.al : S.pane.look);
  function tradingChanged() { if (typeof chartTradingChanged === 'function') chartTradingChanged(); }
  function tfChanged() { if (typeof chartTfChanged === 'function') chartTfChanged(); }
  function alertsSettingsChanged() { if (typeof chartAlertsChanged === 'function') chartAlertsChanged(); }
  function firstTab() {
    let t = null; try { t = root.localStorage.getItem(TAB_KEY); } catch (_) {}
    return tabs().some((x) => x.id === t) ? t : tabs()[0].id;
  }

  // opts (another page, e.g. the admin's "Default chart look" card): { title, templates:
  // [{ label, look() }] — its own Template menu — onClose('ok' | 'cancel') }.
  function chartSetOpen(pane, opts) {
    if (!pane) return false;
    const el = doc().getElementById('chartSettings'), scrim = doc().getElementById('chartSettingsScrim');
    if (!el || !scrim) return false;
    if (S) chartSetCancel();
    // One settings window at a time: the drawing window is not modal (TradingView's
    // dialogs are), so put an open drawing back first — else one Esc closed both.
    if (typeof dsetIsOpen === 'function' && dsetIsOpen() && typeof dsetCancel === 'function') dsetCancel();
    if (!pane.look) pane.look = L.chartLookClean(null);
    const tr = hasTrading() ? chartTradingTarget() : null;
    const tfs = hasTf() ? chartTfTarget() : null;
    const al = hasAlerts() ? chartAlertsTarget() : null;
    S = { pane, snap: JSON.parse(JSON.stringify(pane.look)), tr, trSnap: tr ? JSON.parse(JSON.stringify(tr.trading)) : null,
      tfs, tfSnap: tfs ? JSON.parse(JSON.stringify(tfs.tf)) : null,
      al, alSnap: al ? JSON.parse(JSON.stringify(al.alerts)) : null,
      opts: opts || {}, tab: firstTab(), controls: [], el, scrim, keyFn: key };
    renderShell();
    scrim.style.display = '';
    el.style.display = '';
    place();
    doc().addEventListener('keydown', S.keyFn, true);
    return true;
  }
  function renderShell() {
    const { el } = S;
    el.className = 'dset cset' + (narrow() ? ' dset-full' : '');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Chart settings');
    el.innerHTML =
      '<div class="dset-hd" data-drag><span class="dset-title">' + esc(S.opts.title || SC.CHART_SCHEMA.title) + '</span>' +
        '<button type="button" class="dset-x" data-act="cancel" aria-label="Close">✕</button></div>' +
      '<div class="cset-mid"><div class="cset-nav" role="tablist">' + tabs().map((t) =>
        '<button type="button" role="tab" class="cset-tab' + (t.id === S.tab ? ' on' : '') + '" data-tab="' + t.id + '">' +
        '<svg viewBox="0 0 24 24">' + t.icon + '</svg>' + esc(t.label) + '</button>').join('') + '</div>' +
      '<div class="dset-bd"></div></div>' +
      '<div class="dset-ft"><button type="button" class="dset-dd" data-act="tpl">Template</button>' +
        '<span class="dset-ft-r"><button type="button" class="dset-btn ghost" data-act="cancel">Cancel</button>' +
        '<button type="button" class="dset-btn ok" data-act="ok">Ok</button></span></div>';
    renderBody();
    if (!el._csetWired) { wire(el); el._csetWired = true; }
  }
  // The chart type of the pane being edited (the Symbol tab shows that type's rows).
  function paneType() {
    const foc = (typeof focusedPane === 'function') ? focusedPane() : null;
    if (S.pane === foc) return (typeof chartType !== 'undefined' && chartType) || 'candle';
    return S.pane.chartType || 'candle';
  }
  function renderBody() {
    const tab = curTab();
    const out = W.dsetTabHTML(tab, targetOf(tab), { chartType: paneType() });
    S.controls = out.controls;
    const bd = S.el.querySelector('.dset-bd');
    bd.innerHTML = out.html;
    // Which tab the body shows (the Trading tab's long labels take the row's width).
    // NOT `data-tab`: that marks the tab buttons, and a click inside the body would read as one.
    bd.setAttribute('data-tab-body', tab.id);
  }
  function place() {
    const el = S.el;
    if (el.classList.contains('dset-full')) { el.style.left = ''; el.style.top = ''; return; }
    const r = el.getBoundingClientRect();
    el.style.left = Math.max(8, Math.round((root.innerWidth - r.width) / 2)) + 'px';
    el.style.top = Math.max(8, Math.round((root.innerHeight - r.height) / 2)) + 'px';
  }
  // Redraw the chart this window edits, nothing else.
  function redraw() {
    const pane = S && S.pane;
    if (!pane) return;
    const foc = (typeof focusedPane === 'function') ? focusedPane() : null;
    if (pane === foc) { if (typeof drawChart === 'function') drawChart(); }
    else if (typeof drawPaneStatic === 'function') drawPaneStatic(pane);
  }
  // Apply a value; a Right-margin change re-parks a chart sitting at the latest bar.
  // Trading tab: the shared object changes and the page re-syncs every chart.
  function apply(ctl, raw) {
    if (curTab().target === 'timeframes') {
      // The last favorite stays (the toolbar always has a button): that untick is refused, and the body
      // re-renders it ticked.
      const on = Object.keys(S.tfs.tf).filter((k) => S.tfs.tf[k]);
      if (!raw && on.length <= 1 && W.dsetGet(S.tfs, ctl.path)) return false;
      if (!W.dsetApply(S.tfs, ctl, raw)) return false;
      tfChanged();
      return true;
    }
    if (curTab().target === 'trading') {
      if (!W.dsetApply(S.tr, ctl, raw)) return false;
      tradingChanged();
      return true;
    }
    if (curTab().target === 'alerts') {
      if (!W.dsetApply(S.al, ctl, raw)) return false;
      alertsSettingsChanged();
      return true;
    }
    const look = S.pane.look;
    const oldR = L.chartLookRight(look);
    if (!W.dsetApply(look, ctl, raw)) return false;
    const newR = L.chartLookRight(look);
    if (newR !== oldR && typeof chartReparkRight === 'function') chartReparkRight(S.pane, oldR, newR);
    redraw();
    return true;
  }
  function setLook(next) {
    const oldR = L.chartLookRight(S.pane.look);
    chartSetRestore(S.pane.look, L.chartLookClean(next));
    const newR = L.chartLookRight(S.pane.look);
    if (newR !== oldR && typeof chartReparkRight === 'function') chartReparkRight(S.pane, oldR, newR);
    renderBody(); redraw();
  }
  // Template → Apply Platform Default: the look AND the Trading tab (1-click → off, the safe
  // way). Saved templates hold the look only.
  function chartSetApplyDefaults() {
    if (!S) return;
    if (S.tr) { chartSetRestore(S.tr.trading, TR.chartTradingClean(null)); tradingChanged(); }
    setLook(L.chartPlatformLook());   // the owner's Platform Default, else the built-in look
  }
  // The crosshair's one button: show its line in its colour, in place (re-rendering
  // the body would pull the button out from under the open picker).
  function paintLineBtn(btn, ctl) {
    const look = S.pane.look, w = W.dsetGet(look, ctl.width), s = W.dsetGet(look, ctl.style);
    const ln = btn.querySelector('.dset-ln');
    if (ln) ln.style.borderTop = Math.max(1, Math.min(4, Number(w) || 1)) + 'px ' + (s === 'dot' ? 'dotted' : s) + ' ' + W.dsetGet(look, ctl.color);
  }
  function openControl(btn, ctl) {
    const look = targetOf(curTab());
    if (ctl.kind === 'color' || ctl.kind === 'colorLine') {
      const path = ctl.kind === 'color' ? ctl.path : ctl.color;
      let value = W.dsetGet(look, path);
      const p = P.dsetColorParse(value);
      if (p && p.opacity === 0) value = p.hex;   // an invisible colour opens at 100% so a pick shows
      const line = ctl.kind === 'colorLine' ? {
        width: W.dsetGet(look, ctl.width), style: W.dsetGet(look, ctl.style),
        onLine: (v) => { apply(ctl, v); paintLineBtn(btn, ctl); },
      } : null;
      P.dsetOpenColorPicker(btn, value, (c) => {
        if (ctl.kind === 'color') {
          apply(ctl, c);
          const i = btn.querySelector('i'); if (i) i.style.background = c;
        } else { apply(ctl, { color: c }); paintLineBtn(btn, ctl); }
      }, line);
    } else if (ctl.kind === 'select') {
      P.dsetOpenMenu(btn, ctl.options.map((o) => ({
        label: o[1], on: o[0] === W.dsetGet(look, ctl.path),
        onClick: () => { apply(ctl, o[0]); renderBody(); },
      })), ctl.options.length > 12 ? 'cset-pop-long' : '');   // the timezone list scrolls
    }
  }
  const toast = (title, body) => { if (typeof showToast === 'function') showToast(title, body, 'info'); };
  // Template menu. "My default": Save As Default = the look every NEW
  // chart opens with; Apply Platform Default = the platform's own look, always there.
  function tplMenu(anchor) {
    if (Array.isArray(S.opts.templates)) {   // the page's own menu (the admin card's)
      return P.dsetOpenMenu(anchor, S.opts.templates.map((t) => ({ label: t.label, onClick: () => setLook(t.look()) })), 'dset-pop-tpl');
    }
    const st = store();
    const mine = st ? L.chartDefaultLoad(st) : null;
    const items = [
      { label: 'Save As…', onClick: () => askName(anchor) },
      { label: 'Save As Default', onClick: () => {
        if (st && L.chartDefaultSave(st, S.pane.look)) toast('Default chart template saved', 'New charts will open with this look.');
      } },
    ];
    if (mine) items.push({ label: 'Apply My Default', onClick: () => setLook(L.chartDefaultLoad(st)) });
    items.push({ label: 'Apply Platform Default', onClick: chartSetApplyDefaults });
    if (mine) items.push({ label: 'Remove My Default', onClick: () => {
      L.chartDefaultClear(st);
      toast('Default chart template removed', 'New charts copy the chart you are on, as before.');
    } });
    const saved = st ? L.chartTplList(st) : [];
    if (saved.length) items.push({ divider: true });
    // ★ beside a saved template = make it my default (filled for the one that is).
    const same = (a, b) => !!(a && b) && JSON.stringify(L.chartLookClean(a)) === JSON.stringify(L.chartLookClean(b));
    for (const t of saved) items.push({
      label: t.name, onClick: () => setLook(t.look), onDelete: () => L.chartTplDelete(st, t.name),
      starred: same(mine, t.look),
      onStar: () => { if (L.chartDefaultSave(st, t.look)) toast('"' + t.name + '" is your default', 'New charts will open with this look.'); },
    });
    P.dsetOpenMenu(anchor, items, 'dset-pop-tpl');
  }
  function askName(anchor) {
    const st = store();
    const pop = P.dsetOpenPopover(anchor, 'dset-pop-name');
    pop.el.innerHTML = '<div class="dset-pop-lbl">Template name</div><input class="dset-in" maxlength="40" aria-label="Template name">' +
      '<div class="dset-pop-btns"><button type="button" class="dset-btn ghost" data-a="x">Cancel</button><button type="button" class="dset-btn ok" data-a="ok">Save</button></div>';
    pop.place();
    const input = pop.el.querySelector('input');
    input.focus();
    const save = () => { if (st && L.chartTplSave(st, input.value, S.pane.look)) P.dsetClosePopover(); else input.focus(); };
    pop.el.addEventListener('click', (e) => {
      const a = e.target.getAttribute && e.target.getAttribute('data-a');
      if (a === 'ok') save(); else if (a === 'x') P.dsetClosePopover();
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); save(); } });
  }
  function wire(el) {
    el.addEventListener('mousedown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => {
      if (!S) return;
      const act = e.target.closest('[data-act]');
      if (act) {
        const a = act.getAttribute('data-act');
        if (a === 'ok') return chartSetOk();
        if (a === 'cancel') return chartSetCancel();
        if (a === 'tpl') return tplMenu(act);
      }
      const tab = e.target.closest('.cset-tab[data-tab]');
      if (tab) {
        S.tab = tab.getAttribute('data-tab');
        try { root.localStorage.setItem(TAB_KEY, S.tab); } catch (_) {}
        el.querySelectorAll('.cset-tab').forEach((b) => b.classList.toggle('on', b === tab));
        renderBody();
        return;
      }
      const btn = e.target.closest('button[data-c]');
      if (btn) openControl(btn, S.controls[Number(btn.getAttribute('data-c'))]);
    });
    el.addEventListener('change', (e) => {
      if (!S || !e.target.hasAttribute || !e.target.hasAttribute('data-c')) return;
      const ctl = S.controls[Number(e.target.getAttribute('data-c'))];
      if (ctl.kind === 'check') { apply(ctl, e.target.checked); renderBody(); }   // tick boxes; sub-options follow
    });
    el.addEventListener('input', (e) => {
      if (!S || !e.target.hasAttribute('data-c')) return;
      const ctl = S.controls[Number(e.target.getAttribute('data-c'))];
      if (ctl.kind === 'number') apply(ctl, e.target.value);
    });
    el.addEventListener('focusout', (e) => {
      if (!S || !e.target.hasAttribute || !e.target.hasAttribute('data-c')) return;
      const ctl = S.controls[Number(e.target.getAttribute('data-c'))];
      if (ctl.kind === 'number') e.target.value = W.dsetGet(targetOf(curTab()), ctl.path);
    });
    let drag = null;
    el.addEventListener('mousedown', (e) => {
      if (!S || el.classList.contains('dset-full')) return;
      if (!e.target.closest('[data-drag]') || e.target.closest('button')) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      drag = { x0: e.clientX, y0: e.clientY, ex: r.left, ey: r.top };
    });
    root.addEventListener('mousemove', (e) => {
      if (!drag) return;
      const r = el.getBoundingClientRect();
      el.style.left = Math.max(8, Math.min(root.innerWidth - r.width - 8, drag.ex + e.clientX - drag.x0)) + 'px';
      el.style.top = Math.max(8, Math.min(root.innerHeight - r.height - 8, drag.ey + e.clientY - drag.y0)) + 'px';
    });
    root.addEventListener('mouseup', () => { drag = null; });
    const scrim = doc().getElementById('chartSettingsScrim');
    if (scrim) {
      scrim.addEventListener('mousedown', (e) => { e.stopPropagation(); e.preventDefault(); });
      scrim.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
    }
  }
  // Esc: closes an open picker first, else Cancel. Enter (no picker open): Ok.
  function key(e) {
    if (!S) return;
    const popOpen = P.dsetPopoverOpen && P.dsetPopoverOpen();
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (popOpen) P.dsetClosePopover(); else chartSetCancel(); }
    else if (e.key === 'Enter' && !popOpen) { e.preventDefault(); e.stopPropagation(); chartSetOk(); }
  }
  function chartSetOk() {
    if (!S) return;
    if (typeof chartTabsSave === 'function') chartTabsSave();
    if (S.tr && typeof chartTradingCommit === 'function') chartTradingCommit();
    if (S.tfs && typeof chartTfCommit === 'function') chartTfCommit();
    if (S.al && typeof chartAlertsCommit === 'function') chartAlertsCommit();
    const done = S.opts.onClose;
    chartSetClose();
    if (typeof done === 'function') done('ok');
  }
  function chartSetCancel() {
    if (!S) return;
    // 🔴 The trading object first: Instant order placement is the 1-click switch,
    // so Cancel must put real-money behaviour back, not just the look.
    if (S.tr) { chartSetRestore(S.tr.trading, S.trSnap); tradingChanged(); }
    if (S.tfs) { chartSetRestore(S.tfs.tf, S.tfSnap); tfChanged(); }
    if (S.al) { chartSetRestore(S.al.alerts, S.alSnap); alertsSettingsChanged(); }
    const oldR = L.chartLookRight(S.pane.look);
    chartSetRestore(S.pane.look, S.snap);
    const newR = L.chartLookRight(S.pane.look);
    if (newR !== oldR && typeof chartReparkRight === 'function') chartReparkRight(S.pane, oldR, newR);
    redraw();
    const done = S.opts.onClose;
    chartSetClose();
    if (typeof done === 'function') done('cancel');
  }
  function chartSetClose() {
    if (!S) return;
    const s = S; S = null;
    doc().removeEventListener('keydown', s.keyFn, true);
    if (P.dsetClosePopover) P.dsetClosePopover();
    s.el.style.display = 'none';
    s.scrim.style.display = 'none';
  }

  const API = { chartSetRestore, chartSetOpen, chartSetIsOpen, chartSetOk, chartSetCancel, chartSetClose, chartSetApplyDefaults };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const n in API) root[n] = API[n]; }
})(typeof window !== 'undefined' ? window : null);
