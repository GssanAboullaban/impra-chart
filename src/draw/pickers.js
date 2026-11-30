// terminal/draw/pickers.js — the pickers every drawing-settings control uses:
// colour (TradingView's grid + your own colours + opacity), line (thickness +
// style) and a plain menu. Used by the settings window AND the drawing's
// floating toolbar, so there is one picker everywhere.
//
// Loaded by trading.html as <script src="/terminal/draw/pickers.js"> (globals)
// and by tests as require('../terminal/draw/pickers.js') — the UMD tail of shared/.
(function (root) {
  const DSET_GREYS = ['#ffffff', '#d1d4dc', '#b2b5be', '#9598a1', '#787b86', '#5d606b', '#434651', '#2a2e39', '#131722', '#000000'];
  const DSET_HUES = ['#f23645', '#ff9800', '#ffeb3b', '#4caf50', '#089981', '#00bcd4', '#2962ff', '#673ab7', '#9c27b0', '#e91e63'];
  // Shade rows, lightest first: a negative mix goes toward white, positive toward black.
  const DSET_SHADES = [-0.8, -0.6, -0.4, -0.2, 0, 0.25, 0.5];
  const DSET_WIDTHS = [1, 2, 3, 4];
  const DSET_STYLES = ['solid', 'dashed', 'dot'];
  const DSET_FONT_SIZES = [10, 11, 12, 14, 16, 20, 24, 28, 32, 40];
  const DSET_CUSTOM_KEY = 'nx.draw.customColors';
  const DSET_CUSTOM_MAX = 20;

  function hex2(n) { return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0'); }
  function dsetMix(hex, t) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const f = t < 0 ? 255 : 0, k = Math.abs(t);
    r += (f - r) * k; g += (f - g) * k; b += (f - b) * k;
    return '#' + hex2(r) + hex2(g) + hex2(b);
  }
  function dsetPalette() {
    const out = DSET_GREYS.slice();
    for (const t of DSET_SHADES) for (const h of DSET_HUES) out.push(t === 0 ? h : dsetMix(h, t));
    return out;
  }
  // '#rgb' | '#rrggbb' | '#rrggbbaa' → { hex: '#rrggbb', opacity: 0..100 }; anything else → null.
  function dsetColorParse(c) {
    if (typeof c !== 'string') return null;
    let s = c.trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(s)) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    if (/^#[0-9a-f]{6}$/.test(s)) return { hex: s, opacity: 100 };
    if (/^#[0-9a-f]{8}$/.test(s)) return { hex: s.slice(0, 7), opacity: Math.round(parseInt(s.slice(7), 16) / 2.55) };
    return null;
  }
  // Opaque stays '#rrggbb' (so every old colour reads exactly as before);
  // anything less becomes '#rrggbbaa'. NaN counts as opaque.
  function dsetColorJoin(hex, opacity) {
    const p = dsetColorParse(hex);
    const base = p ? p.hex : '#000000';
    const o = Math.max(0, Math.min(100, Math.round(Number(opacity))));
    if (!(o < 100)) return base;
    return base + hex2(o * 255 / 100);   // not o * 2.55: 50 * 2.55 = 127.4999… → 7f, not 80
  }
  function dsetCustomColors(storage) {
    try {
      const a = JSON.parse(storage.getItem(DSET_CUSTOM_KEY) || '[]');
      return Array.isArray(a) ? a.filter((c) => dsetColorParse(c)) : [];
    } catch (_) { return []; }
  }
  function dsetAddCustomColor(storage, color) {
    const p = dsetColorParse(color);
    if (!p) return dsetCustomColors(storage);
    const list = [p.hex].concat(dsetCustomColors(storage).filter((c) => c.toLowerCase() !== p.hex)).slice(0, DSET_CUSTOM_MAX);
    try { storage.setItem(DSET_CUSTOM_KEY, JSON.stringify(list)); } catch (_) {}
    return list;
  }

  // ── DOM ─────────────────────────────────────────────────────────────────
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let _pop = null;   // the one open popover: { el, anchor, off, key, onClose, place }
  function dsetHost() { return (typeof root.overlayHost === 'function') ? root.overlayHost() : root.document.body; }
  function dsetPopoverOpen() { return !!_pop; }
  // What opened the popover that is open (null when none): lets a toolbar close only its own.
  function dsetPopoverAnchor() { return _pop ? _pop.anchor : null; }
  function dsetClosePopover() {
    if (!_pop) return;
    const p = _pop; _pop = null;
    root.document.removeEventListener('mousedown', p.off, true);
    root.document.removeEventListener('keydown', p.key, true);
    p.el.remove();
    if (p.onClose) p.onClose();
  }
  // A floating panel under `anchor`, kept on screen (full-screen safe via
  // overlayHost). A press outside it, or Esc, closes it.
  function dsetOpenPopover(anchor, cls, onClose) {
    dsetClosePopover();
    const doc = root.document;
    const el = doc.createElement('div');
    el.className = 'dset-pop ' + (cls || '');
    el.addEventListener('mousedown', (e) => e.stopPropagation());   // never reaches the chart
    dsetHost().appendChild(el);
    const place = () => {
      const r = anchor.getBoundingClientRect(), pr = el.getBoundingClientRect();
      let x = r.left, y = r.bottom + 4;
      if (x + pr.width > root.innerWidth - 8) x = root.innerWidth - pr.width - 8;
      if (y + pr.height > root.innerHeight - 8) y = r.top - pr.height - 4;
      el.style.left = Math.max(8, x) + 'px';
      el.style.top = Math.max(8, y) + 'px';
    };
    const off = (e) => { if (!el.contains(e.target) && !(anchor.contains && anchor.contains(e.target))) dsetClosePopover(); };
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dsetClosePopover(); } };
    doc.addEventListener('mousedown', off, true);
    doc.addEventListener('keydown', key, true);
    _pop = { el, anchor, off, key, onClose, place };
    return _pop;
  }
  const toggled = (anchor) => { if (_pop && _pop.anchor === anchor) { dsetClosePopover(); return true; } return false; };

  // `line` (optional, Chart Settings' crosshair): { width, style, onLine(v) } adds
  // TradingView's Thickness + Line style rows under Opacity. Drawings pass none.
  function dsetOpenColorPicker(anchor, value, onChange, line) {
    if (toggled(anchor)) return;
    const pop = dsetOpenPopover(anchor, 'dset-pop-color');
    const storage = root.localStorage;
    let cur = dsetColorParse(value) || { hex: '#ffffff', opacity: 100 };
    const cell = (c) => '<button type="button" class="dset-cell' + (c === cur.hex ? ' on' : '') + '" data-c="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>';
    const render = () => {
      pop.el.innerHTML =
        '<div class="dset-pal">' + dsetPalette().map(cell).join('') + '</div>' +
        '<div class="dset-custom">' + dsetCustomColors(storage).map(cell).join('') +
          '<label class="dset-add" title="Add your own colour">+<input type="color" value="' + cur.hex + '"></label></div>' +
        '<div class="dset-op-lbl">Opacity</div>' +
        '<div class="dset-op"><input type="range" min="0" max="100" step="1" value="' + cur.opacity + '"><span>' + cur.opacity + '%</span></div>' +
        (line ? '<div class="dset-op-lbl">Thickness</div>' +
          DSET_WIDTHS.map((w) => '<button type="button" class="dset-row' + (w === line.width ? ' on' : '') + '" data-w="' + w + '"><span class="dset-ln" style="border-top:' + w + 'px solid currentColor"></span></button>').join('') +
          '<div class="dset-op-lbl">Line style</div>' +
          DSET_STYLES.map((s) => '<button type="button" class="dset-row' + (s === line.style ? ' on' : '') + '" data-s="' + s + '"><span class="dset-ln" style="border-top:2px ' + (s === 'dot' ? 'dotted' : s) + ' currentColor"></span></button>').join('') : '');
      pop.place();
    };
    render();
    pop.el.addEventListener('click', (e) => {
      const r = line && e.target.closest('.dset-row');
      if (r) {
        if (r.hasAttribute('data-w')) { line.width = Number(r.getAttribute('data-w')); line.onLine({ width: line.width }); }
        else { line.style = r.getAttribute('data-s'); line.onLine({ style: line.style }); }
        render();
        return;
      }
      const b = e.target.closest('.dset-cell'); if (!b) return;
      cur = { hex: b.getAttribute('data-c'), opacity: cur.opacity };
      pop.el.querySelectorAll('.dset-cell').forEach((x) => x.classList.toggle('on', x.getAttribute('data-c') === cur.hex));
      onChange(dsetColorJoin(cur.hex, cur.opacity));
    });
    pop.el.addEventListener('input', (e) => {
      if (e.target.type !== 'range') return;
      cur = { hex: cur.hex, opacity: Number(e.target.value) };
      e.target.nextElementSibling.textContent = cur.opacity + '%';
      onChange(dsetColorJoin(cur.hex, cur.opacity));
    });
    pop.el.addEventListener('change', (e) => {
      if (e.target.type !== 'color') return;
      dsetAddCustomColor(storage, e.target.value);
      cur = { hex: e.target.value.toLowerCase(), opacity: cur.opacity };
      onChange(dsetColorJoin(cur.hex, cur.opacity));
      render();
    });
  }

  function dsetOpenLinePicker(anchor, value, onChange) {
    if (toggled(anchor)) return;
    const pop = dsetOpenPopover(anchor, 'dset-pop-line');
    const cur = { width: value.width, style: value.style };
    const css = (s) => (s === 'dot' ? 'dotted' : s);
    const render = () => {
      pop.el.innerHTML = '<div class="dset-pop-lbl">Thickness</div>' +
        DSET_WIDTHS.map((w) => '<button type="button" class="dset-row' + (w === cur.width ? ' on' : '') + '" data-w="' + w + '"><span class="dset-ln" style="border-top:' + w + 'px solid currentColor"></span></button>').join('') +
        '<div class="dset-pop-lbl">Line style</div>' +
        DSET_STYLES.map((s) => '<button type="button" class="dset-row' + (s === cur.style ? ' on' : '') + '" data-s="' + s + '"><span class="dset-ln" style="border-top:2px ' + css(s) + ' currentColor"></span></button>').join('');
      pop.place();
    };
    render();
    pop.el.addEventListener('click', (e) => {
      const b = e.target.closest('.dset-row'); if (!b) return;
      if (b.hasAttribute('data-w')) { cur.width = Number(b.getAttribute('data-w')); onChange({ width: cur.width }); }
      else { cur.style = b.getAttribute('data-s'); onChange({ style: cur.style }); }
      render();
    });
  }

  // items: [{ label, on?, onClick, onDelete? } | { divider: true }]
  function dsetOpenMenu(anchor, items, cls) {
    if (toggled(anchor)) return null;
    const pop = dsetOpenPopover(anchor, 'dset-pop-menu ' + (cls || ''));
    // it.onStar (Chart Settings templates): a ★ that makes the row my default; filled when it.starred.
    pop.el.innerHTML = items.map((it, i) => it.divider ? '<hr>' :
      '<div class="dset-mi' + (it.on ? ' on' : '') + '" data-i="' + i + '"><span>' + esc(it.label) + '</span>' +
        ((it.onStar || it.onDelete) ? '<span class="dset-mi-acts">' +
          (it.onStar ? '<button type="button" class="dset-mi-star' + (it.starred ? ' on' : '') + '" data-s="' + i + '" aria-pressed="' + !!it.starred +
            '" aria-label="Set as my default" title="' + (it.starred ? 'My default' : 'Set as my default') + '">' + (it.starred ? '★' : '☆') + '</button>' : '') +
          (it.onDelete ? '<button type="button" class="dset-mi-x" data-x="' + i + '" aria-label="Delete">✕</button>' : '') + '</span>' : '') + '</div>').join('');
    pop.place();
    pop.el.addEventListener('click', (e) => {
      const x = e.target.closest('[data-x]');
      if (x) { const it = items[Number(x.getAttribute('data-x'))]; dsetClosePopover(); it.onDelete(); return; }
      const st = e.target.closest('[data-s]');
      if (st) { const it = items[Number(st.getAttribute('data-s'))]; dsetClosePopover(); it.onStar(); return; }
      const row = e.target.closest('.dset-mi'); if (!row) return;
      const it = items[Number(row.getAttribute('data-i'))];
      dsetClosePopover(); it.onClick();
    });
    return pop;
  }

  const API = {
    DSET_GREYS, DSET_HUES, DSET_SHADES, DSET_WIDTHS, DSET_STYLES, DSET_FONT_SIZES, DSET_CUSTOM_KEY,
    dsetPalette, dsetColorParse, dsetColorJoin, dsetCustomColors, dsetAddCustomColor,
    dsetOpenPopover, dsetClosePopover, dsetPopoverOpen, dsetPopoverAnchor, dsetOpenColorPicker, dsetOpenLinePicker, dsetOpenMenu,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const n in API) root[n] = API[n]; }
})(typeof window !== 'undefined' ? window : null);
