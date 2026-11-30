// terminal/draw/settings-window.js — TradingView's drawing settings window:
// title, tabs, Template / Cancel / Ok, live preview that Cancel undoes.
// The window is built from DRAW_SCHEMAS (schemas.js); pickers.js and
// templates.js supply the pickers and the Template menu.
//
// Loaded by trading.html as <script src="/terminal/draw/settings-window.js"> (globals)
// and by tests as require('../terminal/draw/settings-window.js') — the pure half.
// 🔴 DRAW, drawChart, drawMutate… are top-level `const`/functions of trading.html:
// use them as bare names (typeof-guarded), never window.DRAW (a const is not on window).
(function (root) {
  const load = (p) => (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(p) : root;
  const P = load('./pickers.js');
  const T = load('./templates.js');
  const SC = load('./schemas.js');

  // ── pure ────────────────────────────────────────────────────────────────
  function dsetGet(obj, path) {
    return String(path).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
  }
  function dsetSet(obj, path, value) {
    const ks = String(path).split('.');
    let o = obj;
    for (let i = 0; i < ks.length - 1; i++) {
      if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {};
      o = o[ks[i]];
    }
    o[ks[ks.length - 1]] = value;
    return obj;
  }
  function dsetSnapshot(d) { return JSON.parse(JSON.stringify(d)); }
  // Put `d` back to `snap` IN PLACE: DRAW.drawings and DRAW.byPair hold this same
  // object, so replacing it would orphan the cache (vault state.md, 2026-08-09).
  function dsetRestore(d, snap) {
    for (const k of Object.keys(d)) delete d[k];
    Object.assign(d, JSON.parse(JSON.stringify(snap)));
    return d;
  }
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const lineCss = (s) => (s === 'dot' ? 'dotted' : s === 'dashed' ? 'dashed' : 'solid');
  const lineSample = (w, s) => 'border-top:' + Math.max(1, Math.min(4, Number(w) || 1)) + 'px ' + lineCss(s) + ' currentColor';

  // One tab → { html, controls }. Each interactive element carries data-c=<index
  // into controls>, so the window's single delegated listener knows the field
  // and its kind without reading the schema again.
  // `x` (optional): context for rows / controls that carry `when(d, x)` — Chart
  // Settings passes { chartType } so the Symbol tab shows that type's rows.
  function dsetTabHTML(tab, d, x) {
    const controls = [];
    const add = (c) => controls.push(c) - 1;
    const ctl = (c) => {
      if (c.when && !c.when(d, x)) return '';   // a box shown only when another choice needs it (Chart Settings)
      if (c.colorLine) {                      // one button: colour + thickness + style (Chart Settings crosshair)
        const cl = c.colorLine;
        const i = add({ kind: 'colorLine', color: cl.color, width: cl.width, style: cl.style });
        return '<button type="button" class="dset-sw dset-cl" data-c="' + i + '" aria-label="Line"><span class="dset-ln" style="width:18px;' +
          lineSample(dsetGet(d, cl.width), dsetGet(d, cl.style)).replace('currentColor', esc(dsetGet(d, cl.color) || 'currentColor')) + '"></span></button>';
      }
      if (c.color) {
        const i = add({ kind: 'color', path: c.color });
        return '<button type="button" class="dset-sw" data-c="' + i + '" aria-label="Colour"><i style="background:' + esc(dsetGet(d, c.color) || 'transparent') + '"></i></button>';
      }
      if (c.line) {
        const i = add({ kind: 'line', width: c.line.width, style: c.line.style });
        return '<button type="button" class="dset-dd dset-line" data-c="' + i + '" aria-label="Line"><span class="dset-ln" style="' + lineSample(dsetGet(d, c.line.width), dsetGet(d, c.line.style)) + '"></span></button>';
      }
      if (c.select || c.fontSize) {
        const path = c.select || c.fontSize;
        const v = dsetGet(d, path);
        let opts = c.select ? c.options.slice() : P.DSET_FONT_SIZES.map((n) => [n, String(n)]);
        if (v != null && !opts.some((o) => o[0] === v)) opts = opts.concat([[v, String(v)]]);
        if (c.fontSize) opts.sort((a, b) => a[0] - b[0]);
        const i = add({ kind: 'select', path, options: opts });
        const cur = opts.find((o) => o[0] === v);
        return '<button type="button" class="dset-dd" data-c="' + i + '">' + esc(cur ? cur[1] : '') + '</button>';
      }
      if (c.range) {                          // a slider (Chart Settings → Alerts → Alert volume): a number box underneath
        const i = add({ kind: 'number', path: c.range, min: c.min, max: c.max });
        return '<input type="range" class="dset-range" data-c="' + i + '" min="' + esc(c.min) + '" max="' + esc(c.max) + '" step="1" value="' + esc(dsetGet(d, c.range)) + '" aria-label="' + esc(c.label || 'Volume') + '">' +
          (c.suffix ? '<span class="dset-suf">' + esc(c.suffix) + '</span>' : '');
      }
      if (c.number) {
        const i = add({ kind: 'number', path: c.number, min: c.min, max: c.max });
        return '<input class="dset-in dset-num" data-c="' + i + '" inputmode="decimal" value="' + esc(dsetGet(d, c.number)) + '">' +
          (c.suffix ? '<span class="dset-suf">' + esc(c.suffix) + '</span>' : '');
      }
      if (c.text) {
        const i = add({ kind: 'text', path: c.text });
        return '<input class="dset-in dset-txt" data-c="' + i + '" value="' + esc(dsetGet(d, c.text)) + '">';
      }
      return '';
    };
    const row = (r) => {
      if (r.when && !r.when(d, x)) return '';
      if (r.section) return '<div class="dset-sec">' + esc(r.section) + '</div>';
      if (r.textarea) {
        const i = add({ kind: 'text', path: r.textarea });
        return '<div class="dset-r dset-r-ta"><textarea class="dset-ta" data-c="' + i + '">' + esc(dsetGet(d, r.textarea)) + '</textarea></div>';
      }
      if (r.fibLevels) {
        const lv = dsetGet(d, r.fibLevels) || [];
        return '<div class="dset-fib">' + lv.map((l, n) => {
          const ci = add({ kind: 'check', path: r.fibLevels + '.' + n + '.visible' });
          return '<div class="dset-fib-row"><label class="dset-ck"><input type="checkbox" data-c="' + ci + '"' + (l.visible ? ' checked' : '') + '><i></i></label>' +
            '<span class="dset-lv">' + esc(l.value) + '</span>' + ctl({ color: r.fibLevels + '.' + n + '.color' }) + '</div>';
        }).join('') + '</div>';
      }
      const ind = r.indent ? ' dset-ind' : '';   // a sub-option under the row above (Chart Settings → Trading)
      if (r.check) {
        const i = add({ kind: 'check', path: r.check });
        const tail = (r.controls || []).map(ctl).join('');
        return '<div class="dset-r' + ind + '"><label class="dset-ck' + (tail ? ' dset-w' : '') + '"><input type="checkbox" data-c="' + i + '"' +
          (dsetGet(d, r.check) ? ' checked' : '') + '><i></i>' + esc(r.label) + '</label>' + tail + '</div>';
      }
      const lbl = r.label ? '<span class="dset-lbl">' + esc(r.label) + '</span>' : '';
      return '<div class="dset-r' + ind + '">' + lbl + (r.controls || []).map(ctl).join('') + '</div>';
    };
    return { html: tab.rows.map(row).join(''), controls };
  }

  // Apply one control's new value. Returns false when the value was refused
  // (a number box holding letters) — the drawing is left untouched.
  function dsetApply(d, ctl, raw) {
    switch (ctl.kind) {
      case 'check': dsetSet(d, ctl.path, !!raw); return true;
      case 'color':
      case 'select': dsetSet(d, ctl.path, raw); return true;
      case 'text': dsetSet(d, ctl.path, String(raw)); return true;
      case 'number': {
        const v = parseFloat(String(raw).replace(',', '.'));
        if (!Number.isFinite(v)) return false;
        const lo = ctl.min != null ? ctl.min : -Infinity, hi = ctl.max != null ? ctl.max : Infinity;
        dsetSet(d, ctl.path, Math.max(lo, Math.min(hi, v)));
        return true;
      }
      case 'line':
        if (raw && raw.width != null) dsetSet(d, ctl.width, raw.width);
        if (raw && raw.style != null) dsetSet(d, ctl.style, raw.style);
        return true;
      case 'colorLine':
        if (raw && raw.color != null) dsetSet(d, ctl.color, raw.color);
        if (raw && raw.width != null) dsetSet(d, ctl.width, raw.width);
        if (raw && raw.style != null) dsetSet(d, ctl.style, raw.style);
        return true;
    }
    return false;
  }

  // ── DOM ─────────────────────────────────────────────────────────────────
  let S = null;   // the open window: { d, snap, tab, controls, el, keyFn }
  const doc = () => root.document;
  const schemaOf = (d) => SC.DRAW_SCHEMAS && SC.DRAW_SCHEMAS[d.type];
  function dsetIsOpen() { return !!S; }
  function dsetNarrow() { return !!(root.matchMedia && root.matchMedia('(max-width: 900px)').matches); }

  function dsetOpen(id) {
    if (typeof DRAW === 'undefined') return false;
    const d = DRAW.drawings.find((x) => x.id === id);
    if (!d || !schemaOf(d)) return false;
    if (S) dsetCancel();
    const el = doc().getElementById('drawSettings');
    if (!el) return false;
    S = { d, snap: dsetSnapshot(d), tab: schemaOf(d).tabs[0].id, controls: [], el, keyFn: dsetKey };
    DRAW.settingsOpen = true; DRAW.settingsTargetId = id;
    renderShell();
    el.style.display = '';
    place();
    doc().addEventListener('keydown', S.keyFn, true);
    return true;
  }
  function renderShell() {
    const { d, el } = S, sc = schemaOf(d);
    el.className = 'dset' + (dsetNarrow() ? ' dset-full' : '');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', sc.title + ' settings');
    el.innerHTML =
      '<div class="dset-hd" data-drag><span class="dset-title">' + esc(sc.title) + '</span>' +
        '<button type="button" class="dset-x" data-act="cancel" aria-label="Close">✕</button></div>' +
      '<div class="dset-tabs" role="tablist">' + sc.tabs.map((t) =>
        '<button type="button" role="tab" class="dset-tab' + (t.id === S.tab ? ' on' : '') + '" data-tab="' + t.id + '">' + esc(t.label) + '</button>').join('') + '</div>' +
      '<div class="dset-bd"></div>' +
      '<div class="dset-ft"><button type="button" class="dset-dd" data-act="tpl">Template</button>' +
        '<span class="dset-ft-r"><button type="button" class="dset-btn ghost" data-act="cancel">Cancel</button>' +
        '<button type="button" class="dset-btn ok" data-act="ok">Ok</button></span></div>';
    renderBody();
    if (!el._dsetWired) { wire(el); el._dsetWired = true; }
  }
  function renderBody() {
    const tab = schemaOf(S.d).tabs.find((t) => t.id === S.tab);
    const out = dsetTabHTML(tab, S.d);
    S.controls = out.controls;
    S.el.querySelector('.dset-bd').innerHTML = out.html;
  }
  function place() {
    const el = S.el;
    if (el.classList.contains('dset-full')) { el.style.left = ''; el.style.top = ''; return; }
    const r = el.getBoundingClientRect();
    el.style.left = Math.max(8, Math.round((root.innerWidth - r.width) / 2)) + 'px';
    el.style.top = Math.max(8, Math.round((root.innerHeight - r.height) / 2)) + 'px';
  }
  // The chart redraws from the edited drawing at once; nothing is saved until Ok.
  function changed() {
    if (typeof DRAW !== 'undefined') DRAW.drawingsRev++;
    if (typeof drawChart === 'function') drawChart();
    if (typeof drawQuickRefresh === 'function') drawQuickRefresh();
  }
  function tplHooks() {
    return {
      apply: (style) => { if (!S) return; T.dsetApplyStyle(S.d, style); renderBody(); changed(); },
      loadDefault: (t) => (typeof drawLoadDefaults === 'function' ? drawLoadDefaults(t) : null),
      saveDefault: (t, s) => { if (typeof drawSaveDefaults === 'function') drawSaveDefaults(t, s); },
      factory: (typeof DRAW_FACTORY_STYLES !== 'undefined') ? DRAW_FACTORY_STYLES : null,
    };
  }
  function openControl(btn, ctl) {
    const d = S.d;
    if (ctl.kind === 'color') {
      P.dsetOpenColorPicker(btn, dsetGet(d, ctl.path), (c) => { dsetApply(d, ctl, c); btn.querySelector('i').style.background = c; changed(); });
    } else if (ctl.kind === 'line') {
      P.dsetOpenLinePicker(btn, { width: dsetGet(d, ctl.width), style: dsetGet(d, ctl.style) }, (v) => {
        dsetApply(d, ctl, v);
        btn.querySelector('.dset-ln').setAttribute('style', lineSample(dsetGet(d, ctl.width), dsetGet(d, ctl.style)));
        changed();
      });
    } else if (ctl.kind === 'select') {
      P.dsetOpenMenu(btn, ctl.options.map((o) => ({
        label: o[1], on: o[0] === dsetGet(d, ctl.path),
        onClick: () => { dsetApply(d, ctl, o[0]); btn.textContent = o[1]; changed(); },
      })));
    }
  }
  function wire(el) {
    el.addEventListener('mousedown', (e) => e.stopPropagation());   // presses inside never reach the chart
    el.addEventListener('click', (e) => {
      if (!S) return;
      const act = e.target.closest('[data-act]');
      if (act) {
        const a = act.getAttribute('data-act');
        if (a === 'ok') return dsetOk();
        if (a === 'cancel') return dsetCancel();
        if (a === 'tpl') return T.dsetTplOpenMenu(act, S.d, tplHooks());
      }
      const tab = e.target.closest('[data-tab]');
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
      if (ctl.kind === 'check') { dsetApply(S.d, ctl, e.target.checked); changed(); }
    });
    el.addEventListener('input', (e) => {
      if (!S || !e.target.hasAttribute('data-c')) return;
      const ctl = S.controls[Number(e.target.getAttribute('data-c'))];
      if ((ctl.kind === 'text' || ctl.kind === 'number') && dsetApply(S.d, ctl, e.target.value)) changed();
    });
    el.addEventListener('focusout', (e) => {
      if (!S || !e.target.hasAttribute || !e.target.hasAttribute('data-c')) return;
      const ctl = S.controls[Number(e.target.getAttribute('data-c'))];
      if (ctl.kind === 'number') e.target.value = dsetGet(S.d, ctl.path);   // a typo snaps back to the last good value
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
  }
  // Esc: closes an open picker first, else Cancel. Enter (not in a text area,
  // no picker open): Ok. Every other key is left alone here; trading.html's
  // shortcut handler ignores keys while dsetIsOpen().
  function dsetKey(e) {
    if (!S) return;
    const popOpen = P.dsetPopoverOpen && P.dsetPopoverOpen();
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (popOpen) P.dsetClosePopover(); else dsetCancel();
    } else if (e.key === 'Enter' && !popOpen && e.target.tagName !== 'TEXTAREA') {
      e.preventDefault(); e.stopPropagation();
      dsetOk();
    }
  }
  function dsetOk() {
    if (!S) return;
    if (typeof drawMutate === 'function') drawMutate();
    dsetClose();
  }
  function dsetCancel() {
    if (!S) return;
    dsetRestore(S.d, S.snap);
    if (typeof drawMutate === 'function') drawMutate();
    if (typeof drawChart === 'function') drawChart();
    dsetClose();
  }
  // The chart is switching to another pair / coin / pane: put the drawing back
  // WITHOUT saving — a save now would land under the pair being switched TO.
  function dsetAbandon() {
    if (!S) return;
    dsetRestore(S.d, S.snap);
    dsetClose();
  }
  function dsetClose() {
    if (!S) return;
    const s = S; S = null;
    doc().removeEventListener('keydown', s.keyFn, true);
    if (P.dsetClosePopover) P.dsetClosePopover();
    s.el.style.display = 'none';
    if (typeof DRAW !== 'undefined') { DRAW.settingsOpen = false; DRAW.settingsTargetId = null; }
    if (typeof drawQuickRefresh === 'function') drawQuickRefresh();
  }

  const API = {
    dsetGet, dsetSet, dsetSnapshot, dsetRestore, dsetTabHTML, dsetApply,
    dsetOpen, dsetOk, dsetCancel, dsetAbandon, dsetClose, dsetIsOpen,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const n in API) root[n] = API[n]; }
})(typeof window !== 'undefined' ? window : null);
