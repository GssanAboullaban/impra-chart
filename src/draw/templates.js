// terminal/draw/templates.js — drawing templates: save a drawing's look under a
// name, apply it later, and TradingView's "Apply Default Drawing Template".
// A template is the LOOK only — never the position, the words, the lock or the id.
//
// Loaded by trading.html as <script src="/terminal/draw/templates.js"> (globals)
// and by tests as require('../terminal/draw/templates.js').
(function (root) {
  const load = (p) => (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(p) : root;
  const P = load('./pickers.js');
  const DSET_TPL_PREFIX = 'nx.draw.tpl.';
  const DSET_TPL_MAX = 50;
  const DSET_NOT_STYLE = ['id', 'type', 'v', 'points', 'locked', 'createdAt', 'text', 'labelText'];
  const clone = (v) => JSON.parse(JSON.stringify(v));

  function dsetStyleOf(d) {
    const out = {};
    for (const k of Object.keys(d)) if (!DSET_NOT_STYLE.includes(k) && d[k] !== undefined) out[k] = clone(d[k]);
    return out;
  }
  function dsetApplyStyle(d, style) {
    if (!style || typeof style !== 'object') return false;
    for (const k of Object.keys(style)) if (!DSET_NOT_STYLE.includes(k) && style[k] !== undefined) d[k] = clone(style[k]);
    return true;
  }
  function dsetTplKey(tool) { return DSET_TPL_PREFIX + tool; }
  function dsetTplList(storage, tool) {
    try {
      const a = JSON.parse(storage.getItem(dsetTplKey(tool)) || '[]');
      return Array.isArray(a) ? a.filter((t) => t && typeof t.name === 'string' && t.style && typeof t.style === 'object') : [];
    } catch (_) { return []; }
  }
  function dsetTplWrite(storage, tool, list) {
    try { storage.setItem(dsetTplKey(tool), JSON.stringify(list)); } catch (_) {}
    return list;
  }
  function dsetTplSave(storage, tool, name, d) {
    const n = String(name == null ? '' : name).trim();
    if (!n) return null;
    const rest = dsetTplList(storage, tool).filter((t) => t.name.toLowerCase() !== n.toLowerCase());
    return dsetTplWrite(storage, tool, [{ name: n, style: dsetStyleOf(d) }].concat(rest).slice(0, DSET_TPL_MAX));
  }
  function dsetTplDelete(storage, tool, name) {
    return dsetTplWrite(storage, tool, dsetTplList(storage, tool).filter((t) => t.name !== name));
  }
  // What "Apply Default Drawing Template" applies: your saved default, else the factory look.
  function dsetDefaultStyle(tool, loadDefault, factory) {
    return (loadDefault && loadDefault(tool)) || (factory && factory[tool]) || null;
  }

  // ── DOM ─────────────────────────────────────────────────────────────────
  // The Template menu, shared by the settings window and the floating toolbar.
  // hooks: { apply(style), loadDefault(tool), saveDefault(tool, style), factory }
  function dsetTplOpenMenu(anchor, d, hooks) {
    const storage = root.localStorage;
    const items = [
      { label: 'Save Drawing Template As…', onClick: () => dsetTplAskName(anchor, d) },
      { label: 'Apply Default Drawing Template', onClick: () => { const s = dsetDefaultStyle(d.type, hooks.loadDefault, hooks.factory); if (s) hooks.apply(s); } },
      { label: 'Save As Default', onClick: () => hooks.saveDefault(d.type, dsetStyleOf(d)) },
    ];
    const saved = dsetTplList(storage, d.type);
    if (saved.length) items.push({ divider: true });
    for (const t of saved) items.push({ label: t.name, onClick: () => hooks.apply(t.style), onDelete: () => dsetTplDelete(storage, d.type, t.name) });
    return P.dsetOpenMenu(anchor, items, 'dset-pop-tpl');
  }
  function dsetTplAskName(anchor, d) {
    const storage = root.localStorage;
    const pop = P.dsetOpenPopover(anchor, 'dset-pop-name');
    pop.el.innerHTML = '<div class="dset-pop-lbl">Template name</div><input class="dset-in" maxlength="40" aria-label="Template name">' +
      '<div class="dset-pop-btns"><button type="button" class="dset-btn ghost" data-a="x">Cancel</button><button type="button" class="dset-btn ok" data-a="ok">Save</button></div>';
    pop.place();
    const input = pop.el.querySelector('input');
    input.focus();
    const save = () => { if (dsetTplSave(storage, d.type, input.value, d)) P.dsetClosePopover(); else input.focus(); };
    pop.el.addEventListener('click', (e) => {
      const a = e.target.getAttribute && e.target.getAttribute('data-a');
      if (a === 'ok') save(); else if (a === 'x') P.dsetClosePopover();
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); save(); } });
  }

  const API = {
    DSET_TPL_PREFIX, DSET_NOT_STYLE,
    dsetStyleOf, dsetApplyStyle, dsetTplList, dsetTplSave, dsetTplDelete, dsetDefaultStyle,
    dsetTplOpenMenu,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const n in API) root[n] = API[n]; }
})(typeof window !== 'undefined' ? window : null);
