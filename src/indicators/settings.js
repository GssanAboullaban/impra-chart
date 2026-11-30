// terminal/indicators/settings.js — TradingView's indicator settings window: the short name
// as title, tabs Inputs · Style · Visibility, Defaults ▾ (Reset settings · Save as default),
// Cancel · Ok. Every change shows on the chart at once; Cancel puts the indicator back.
// Rows are built from the catalog (inputs / plots / levels / fills) with the drawing
// window's builder and pickers (terminal/draw/), so it is the same window everywhere.
//
// 🔴 indChartTarget, indChanged, drawChart and dset* are page globals: bare names, typeof-guarded.
(function (root) {
  const load = (p) => (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(p) : root;
  const K = load('./catalog.js');
  const D = load('./model.js');
  const W = load('../draw/settings-window.js');
  const P = load('../draw/pickers.js');
  const CAT = K.IND_CATALOG;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const PRECISION = [['default', 'Default']].concat([0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, String(n)]));

  // ── pure: the three tabs as builder rows ──
  function indSetTabs(study) {
    const def = CAT[study.id];
    // Inputs, in TradingView's order and groups. A tick with a number beside it (VWAP's
    // "Bands Multiplier #1") is one row.
    const inputs = [];
    const inlined = new Set(def.inputs.filter((i) => i.inline).map((i) => i.inline));
    const num = (i) => ({ number: 'inputs.' + i.id, min: i.min, max: i.max });
    for (const i of def.inputs) {
      if (i.group) { inputs.push({ section: i.group }); continue; }
      if (inlined.has(i.id)) continue;
      const when = i.when ? (d) => i.when(d.inputs) : undefined;
      const path = 'inputs.' + i.id;
      if (i.type === 'bool') inputs.push({ check: path, label: i.label, controls: i.inline ? [num(def.inputs.find((x) => x.id === i.inline))] : [], when });
      else if (i.type === 'source') inputs.push({ label: i.label, controls: [{ select: path, options: K.IND_SOURCE_LABELS }], when });
      else if (i.type === 'select') inputs.push({ label: i.label, controls: [{ select: path, options: i.options.map((o) => [o, o]) }], when });
      else inputs.push({ label: i.label, controls: [num(i)], when });
    }
    if (!inputs.some((r) => !r.section)) inputs.push({ note: 'This indicator has no inputs.' });

    // Style: plots, levels, fills, the pivots' own switches, then the output / input values.
    const style = [];
    def.plots.forEach((p, k) => {
      const base = 'plots.' + k + '.';
      const ctl = p.colors ? p.colors.map((c, ci) => ({ color: base + 'colors.' + ci, title: c.title })) : [{ color: base + 'color' }];
      ctl.push({ line: { width: base + 'width', style: base + 'style' } });
      if (def.kind !== 'pivots') ctl.push({ select: base + 'type', options: D.IND_PLOT_TYPES });
      style.push({ check: base + 'visible', label: p.title, controls: ctl });
    });
    def.bands.forEach((b, i) => {
      const base = 'bands.' + i + '.';
      style.push({ check: base + 'visible', label: b.title, controls: [{ color: base + 'color' }, { line: { width: base + 'width', style: base + 'style' } }, { number: base + 'value' }] });
    });
    def.fills.forEach((f, i) => {
      const base = 'fills.' + i + '.';
      const ctl = f.gradient ? [] : [{ color: base + 'color' }];
      if (f.color2) ctl.push({ color: base + 'color2' });
      style.push({ check: base + 'visible', label: f.title, controls: ctl });
    });
    for (const o of def.options) {
      if (o.type === 'bool') style.push({ check: 'options.' + o.id, label: o.label });
      else style.push({ label: o.label, controls: [{ select: 'options.' + o.id, options: o.options.map((v) => [v, v]) }] });
    }
    style.push({ section: 'OUTPUT VALUES' });
    style.push({ label: 'Precision', controls: [{ select: 'precision', options: PRECISION }] });
    style.push({ check: 'scaleLabels', label: 'Labels on price scale' });
    style.push({ check: 'statusValues', label: 'Values in status line' });
    style.push({ section: 'INPUT VALUES' });
    style.push({ check: 'statusInputs', label: 'Inputs in status line' });

    // Visibility: the interval groups the chart has, each with its range.
    const vis = D.IND_VIS.map(([k, label, lo, hi]) => ({ check: 'vis.' + k + '.on', label,
      controls: [{ number: 'vis.' + k + '.from', min: lo, max: hi }, { number: 'vis.' + k + '.to', min: lo, max: hi }] }));

    return [{ id: 'inputs', label: 'Inputs', rows: inputs }, { id: 'style', label: 'Style', rows: style }, { id: 'visibility', label: 'Visibility', rows: vis }];
  }
  // Clean the study IN PLACE (the chart holds this object): ints rounded, ranges ordered.
  function indSetCleanInPlace(study) {
    const c = D.indStudyClean(study);
    if (c) for (const k of Object.keys(c)) study[k] = c[k];
    return study;
  }
  function restoreInPlace(study, snap) {
    for (const k of Object.keys(study)) delete study[k];
    Object.assign(study, JSON.parse(JSON.stringify(snap)));
  }

  // ── DOM ─────────────────────────────────────────────────────────────────
  let S = null;   // { study, snap, tab, tabs, controls, el, scrim, keyFn }
  const doc = () => root.document;
  const store = () => { try { return root.localStorage; } catch (_) { return null; } };
  const narrow = () => !!(root.matchMedia && root.matchMedia('(max-width: 900px)').matches);
  function indSetIsOpen() { return !!S; }

  // Open the settings of study `uid` on the selected chart.
  function indSetOpen(uid) {
    const chart = typeof indChartTarget === 'function' ? indChartTarget() : null;
    const study = chart && chart.studies.find((s) => s.uid === uid);
    const el = doc().getElementById('indSettings'), scrim = doc().getElementById('indSettingsScrim');
    if (!study || !el || !scrim) return false;
    if (S) indSetCancel();
    if (typeof dsetIsOpen === 'function' && dsetIsOpen() && typeof dsetCancel === 'function') dsetCancel();
    if (typeof indDialogClose === 'function') indDialogClose();
    S = { study, snap: JSON.parse(JSON.stringify(study)), tab: 'inputs', tabs: indSetTabs(study), controls: [], el, scrim, keyFn: key };
    el.className = 'dset iset' + (narrow() ? ' dset-full' : '');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', CAT[study.id].short + ' settings');
    el.innerHTML =
      '<div class="dset-hd" data-drag><span class="dset-title">' + esc(CAT[study.id].short) + '</span>' +
        '<button type="button" class="dset-x" data-act="cancel" aria-label="Close">✕</button></div>' +
      '<div class="dset-tabs" role="tablist">' + S.tabs.map((t) =>
        '<button type="button" role="tab" class="dset-tab' + (t.id === S.tab ? ' on' : '') + '" data-tab="' + t.id + '">' + esc(t.label) + '</button>').join('') + '</div>' +
      '<div class="dset-bd"></div>' +
      '<div class="dset-ft"><button type="button" class="dset-dd" data-act="defaults">Defaults</button>' +
        '<span class="dset-ft-r"><button type="button" class="dset-btn ghost" data-act="cancel">Cancel</button>' +
        '<button type="button" class="dset-btn ok" data-act="ok">Ok</button></span></div>';
    renderBody();
    if (!el._isetWired) { wire(el); el._isetWired = true; }
    scrim.style.display = '';
    el.style.display = '';
    place();
    doc().addEventListener('keydown', S.keyFn, true);
    return true;
  }
  function renderBody() {
    const tab = S.tabs.find((t) => t.id === S.tab);
    const rows = tab.rows.filter((r) => !r.note);
    const out = W.dsetTabHTML({ rows }, S.study);
    S.controls = out.controls;
    const bd = S.el.querySelector('.dset-bd');
    const note = tab.rows.find((r) => r.note);
    bd.innerHTML = out.html + (note ? '<div class="iset-note">' + esc(note.note) + '</div>' : '');
    bd.setAttribute('data-tab-body', tab.id);
    // A multi-colour plot's swatches carry their names (MACD: Grow above, Fall above …).
    bd.querySelectorAll('button[data-c]').forEach((b) => {
      const c = S.controls[Number(b.getAttribute('data-c'))];
      const m = c && c.kind === 'color' && /^plots\.(\d+)\.colors\.(\d+)$/.exec(c.path);
      if (m) { const t = CAT[S.study.id].plots[+m[1]].colors[+m[2]].title; b.title = t; b.setAttribute('aria-label', t); }
    });
  }
  function place() {
    const el = S.el;
    if (el.classList.contains('dset-full')) { el.style.left = ''; el.style.top = ''; return; }
    const r = el.getBoundingClientRect();
    el.style.left = Math.max(8, Math.round((root.innerWidth - r.width) / 2)) + 'px';
    el.style.top = Math.max(8, Math.round((root.innerHeight - r.height) / 2)) + 'px';
  }
  // Live: the chart redraws from the edited indicator; nothing is saved until Ok.
  function changed(rerender) {
    indSetCleanInPlace(S.study);
    if (rerender) renderBody();
    if (typeof drawChart === 'function') drawChart();
  }
  function openControl(btn, ctl) {
    const d = S.study;
    if (ctl.kind === 'color') {
      P.dsetOpenColorPicker(btn, W.dsetGet(d, ctl.path), (c) => { W.dsetApply(d, ctl, c); btn.querySelector('i').style.background = c; changed(false); });
    } else if (ctl.kind === 'line') {
      // The sample on the button follows; the window is not rebuilt (the picker hangs off this button).
      P.dsetOpenLinePicker(btn, { width: W.dsetGet(d, ctl.width), style: W.dsetGet(d, ctl.style) }, (v) => {
        W.dsetApply(d, ctl, v);
        const w = Math.max(1, Math.min(4, Number(W.dsetGet(d, ctl.width)) || 1)), st = W.dsetGet(d, ctl.style);
        const ln = btn.querySelector('.dset-ln');
        if (ln) ln.setAttribute('style', 'border-top:' + w + 'px ' + (st === 'dot' ? 'dotted' : st === 'dashed' ? 'dashed' : 'solid') + ' currentColor');
        changed(false);
      });
    } else if (ctl.kind === 'select') {
      P.dsetOpenMenu(btn, ctl.options.map((o) => ({
        label: o[1], on: o[0] === W.dsetGet(d, ctl.path),
        onClick: () => { W.dsetApply(d, ctl, o[0]); changed(true); },   // a choice can show / hide rows (BB StdDev)
      })));
    }
  }
  function defaultsMenu(btn) {
    P.dsetOpenMenu(btn, [
      { label: 'Reset settings', onClick: () => {
        const f = D.indStudyFactory(S.study.id);
        f.uid = S.study.uid; f.pane = S.study.pane; f.hidden = S.study.hidden;
        restoreInPlace(S.study, f);
        changed(true);
      } },
      { label: 'Save as default', onClick: () => {
        D.indSaveDefault(store(), S.study);
        if (typeof showToast === 'function') showToast('Saved as default', 'New ' + CAT[S.study.id].short + ' indicators open with these settings.', 'info');
      } },
    ], 'iset-defaults');
  }
  function wire(el) {
    el.addEventListener('mousedown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => {
      if (!S) return;
      const act = e.target.closest('[data-act]');
      if (act) {
        const a = act.getAttribute('data-act');
        if (a === 'ok') return indSetOk();
        if (a === 'cancel') return indSetCancel();
        if (a === 'defaults') return defaultsMenu(act);
      }
      const tab = e.target.closest('.dset-tab[data-tab]');
      if (tab) {
        S.tab = tab.getAttribute('data-tab');
        el.querySelectorAll('.dset-tab').forEach((b) => b.classList.toggle('on', b === tab));
        renderBody();
        return;
      }
      const btn = e.target.closest('button[data-c]');
      if (btn) openControl(btn, S.controls[Number(btn.getAttribute('data-c'))]);
    });
    el.addEventListener('change', (e) => {
      if (!S || !e.target.hasAttribute('data-c')) return;
      const ctl = S.controls[Number(e.target.getAttribute('data-c'))];
      if (ctl.kind === 'check') { W.dsetApply(S.study, ctl, e.target.checked); changed(true); }
    });
    el.addEventListener('input', (e) => {
      if (!S || !e.target.hasAttribute('data-c')) return;
      const ctl = S.controls[Number(e.target.getAttribute('data-c'))];
      if ((ctl.kind === 'text' || ctl.kind === 'number') && W.dsetApply(S.study, ctl, e.target.value)) changed(false);
    });
    el.addEventListener('focusout', (e) => {
      if (!S || !e.target.hasAttribute || !e.target.hasAttribute('data-c')) return;
      const ctl = S.controls[Number(e.target.getAttribute('data-c'))];
      if (ctl.kind === 'number') e.target.value = W.dsetGet(S.study, ctl.path);   // a typo / 14.5 snaps to what is used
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
    const scrim = doc().getElementById('indSettingsScrim');
    if (scrim) scrim.addEventListener('mousedown', (e) => e.stopPropagation());   // modal: the chart under it takes no presses
  }
  function key(e) {
    if (!S) return;
    const popOpen = P.dsetPopoverOpen && P.dsetPopoverOpen();
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (popOpen) P.dsetClosePopover(); else indSetCancel(); }
    else if (e.key === 'Enter' && !popOpen && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); e.stopPropagation(); indSetOk(); }
  }
  function indSetOk() {
    if (!S) return;
    indSetCleanInPlace(S.study);
    close();
    if (typeof indChanged === 'function') indChanged();   // redraw + save the chart
  }
  function indSetCancel() {
    if (!S) return;
    restoreInPlace(S.study, S.snap);
    close();
    if (typeof drawChart === 'function') drawChart();
  }
  function close() {
    const s = S; S = null;
    doc().removeEventListener('keydown', s.keyFn, true);
    if (P.dsetClosePopover) P.dsetClosePopover();
    s.el.style.display = 'none';
    s.scrim.style.display = 'none';
  }

  const API = { indSetTabs, indSetCleanInPlace, indSetOpen, indSetOk, indSetCancel, indSetIsOpen };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const k in API) root[k] = API[k]; }
})(typeof window !== 'undefined' ? window : null);
