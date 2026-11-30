// terminal/indicators/dialog.js — TradingView's Indicators window: a search box, the left
// list (Personal → Favorites · Built-in → Technicals) and the indicators A–Z. Hover a row
// for its ☆ (favourite); click a row to add it to the selected chart — the window stays
// open, as on TradingView (a phone closes it, so the chart shows). Arrow keys + Enter work.
// Also the ▾ beside the toolbar's Indicators button: a menu of your favourites.
//
// 🔴 indAdd, indToolbarSync and overlayHost are top-level functions of trading.html:
// bare names, typeof-guarded.
(function (root) {
  const load = (p) => (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(p) : root;
  const K = load('./catalog.js');
  const D = load('./model.js');
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const SECTIONS = [
    { head: 'PERSONAL', items: [{ id: 'favorites', label: 'Favorites', icon: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>' }] },
    { head: 'BUILT-IN', items: [{ id: 'technicals', label: 'Technicals', icon: '<path d="M3 17l5-6 4 4 4-7 5 9"/><path d="M3 21h18"/>' }] },
  ];

  // ── pure: what the list shows ──
  // A search looks through every indicator; otherwise the chosen section.
  function indDialogItems(query, section, favs) {
    const fav = new Set(favs || []);
    const q = String(query || '').trim();
    let list = q ? D.indSearch(q) : K.IND_LIST.slice();
    if (!q && section === 'favorites') list = list.filter((d) => fav.has(d.id));
    return list.map((d) => ({ id: d.id, name: d.name, short: d.short, fav: fav.has(d.id) }));
  }

  // ── DOM ─────────────────────────────────────────────────────────────────
  let S = null;   // { el, scrim, section, query, items, cur, keyFn }
  const doc = () => root.document;
  const store = () => { try { return root.localStorage; } catch (_) { return null; } };
  const narrow = () => !!(root.matchMedia && root.matchMedia('(max-width: 900px)').matches);
  function indDialogIsOpen() { return !!S; }

  function indDialogOpen() {
    const el = doc().getElementById('indDialog'), scrim = doc().getElementById('indDialogScrim');
    if (!el || !scrim) return false;
    if (S) return true;
    S = { el, scrim, section: 'technicals', query: '', items: [], cur: 0, keyFn: key };
    el.className = 'indd' + (narrow() ? ' indd-full' : '');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Indicators');
    el.innerHTML =
      '<div class="indd-hd"><span class="indd-title">Indicators</span>' +
        '<button type="button" class="indd-x" data-act="close" aria-label="Close">✕</button></div>' +
      '<div class="indd-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>' +
        '<input type="text" class="indd-q" placeholder="Search" aria-label="Search indicators" autocomplete="off" spellcheck="false"></div>' +
      '<div class="indd-mid"><nav class="indd-nav"></nav><div class="indd-main">' +
        '<div class="indd-colhd">SCRIPT NAME</div><div class="indd-list" role="listbox" aria-label="Indicators"></div></div></div>';
    if (!el._inddWired) { wire(el); el._inddWired = true; }
    renderNav();
    renderList();
    scrim.style.display = '';
    el.style.display = '';
    doc().addEventListener('keydown', S.keyFn, true);
    if (!narrow()) { const q = el.querySelector('.indd-q'); if (q) q.focus(); }
    return true;
  }
  function indDialogClose() {
    if (!S) return;
    const s = S; S = null;
    doc().removeEventListener('keydown', s.keyFn, true);
    s.el.style.display = 'none';
    s.scrim.style.display = 'none';
    const btn = doc().getElementById('indBtn');
    if (btn && btn.focus && !narrow()) btn.focus();
  }
  function renderNav() {
    S.el.querySelector('.indd-nav').innerHTML = SECTIONS.map((sec) =>
      '<div class="indd-nav-hd">' + sec.head + '</div>' + sec.items.map((it) =>
        '<button type="button" class="indd-nav-it' + (it.id === S.section && !S.query ? ' on' : '') + '" data-sec="' + it.id + '">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true">' + it.icon + '</svg>' + esc(it.label) + '</button>').join('')).join('');
  }
  function renderList() {
    S.items = indDialogItems(S.query, S.section, typeof D.indFavorites === 'function' ? D.indFavorites(store()) : []);
    if (S.cur >= S.items.length) S.cur = Math.max(0, S.items.length - 1);
    const list = S.el.querySelector('.indd-list');
    if (!S.items.length) {
      list.innerHTML = '<div class="indd-empty">' + (S.query
        ? 'No indicators match "' + esc(S.query) + '"'
        : 'Your favorite indicators show here. Hover any indicator in Technicals and press ☆ to add it.') + '</div>';
      return;
    }
    list.innerHTML = S.items.map((it, i) =>
      '<div class="indd-row' + (i === S.cur ? ' cur' : '') + '" role="option" aria-selected="' + (i === S.cur) + '" data-id="' + it.id + '" data-i="' + i + '">' +
        '<button type="button" class="indd-star' + (it.fav ? ' on' : '') + '" data-star="' + it.id + '" aria-pressed="' + it.fav + '" aria-label="' +
          (it.fav ? 'Remove from favorites' : 'Add to favorites') + '" title="' + (it.fav ? 'Remove from favorites' : 'Add to favorites') + '">' + (it.fav ? '★' : '☆') + '</button>' +
        '<span class="indd-name">' + esc(it.name) + '</span></div>').join('');
  }
  function add(id) {
    if (typeof indAdd === 'function') indAdd(id);
    flash(id);
    if (narrow()) indDialogClose();
  }
  // TradingView briefly marks the row it added.
  function flash(id) {
    if (!S) return;
    const row = S.el.querySelector('.indd-row[data-id="' + id + '"]');
    if (!row) return;
    row.classList.add('added');
    setTimeout(() => row.classList.remove('added'), 600);
  }
  function setCur(i) {
    if (!S || !S.items.length) return;
    S.cur = Math.max(0, Math.min(S.items.length - 1, i));
    S.el.querySelectorAll('.indd-row').forEach((r) => {
      const on = Number(r.getAttribute('data-i')) === S.cur;
      r.classList.toggle('cur', on); r.setAttribute('aria-selected', String(on));
      if (on && r.scrollIntoView) r.scrollIntoView({ block: 'nearest' });
    });
  }
  function wire(el) {
    el.addEventListener('mousedown', (e) => e.stopPropagation());   // presses inside never reach the chart
    el.addEventListener('click', (e) => {
      if (!S) return;
      if (e.target.closest('[data-act="close"]')) return indDialogClose();
      const star = e.target.closest('[data-star]');
      if (star) {
        D.indToggleFavorite(store(), star.getAttribute('data-star'));
        renderList();
        if (typeof indToolbarSync === 'function') indToolbarSync();
        return;
      }
      const sec = e.target.closest('[data-sec]');
      if (sec) {
        S.section = sec.getAttribute('data-sec');
        S.query = ''; S.cur = 0;
        el.querySelector('.indd-q').value = '';
        renderNav(); renderList();
        return;
      }
      const row = e.target.closest('.indd-row');
      if (row) { setCur(Number(row.getAttribute('data-i'))); add(row.getAttribute('data-id')); }
    });
    el.addEventListener('mousemove', (e) => {
      const row = S && e.target.closest('.indd-row');
      if (row && Number(row.getAttribute('data-i')) !== S.cur) setCur(Number(row.getAttribute('data-i')));
    });
    el.addEventListener('input', (e) => {
      if (!S || !e.target.classList.contains('indd-q')) return;
      S.query = e.target.value; S.cur = 0;
      renderNav(); renderList();
    });
    const scrim = doc().getElementById('indDialogScrim');
    if (scrim) scrim.addEventListener('mousedown', (e) => { e.stopPropagation(); indDialogClose(); });
  }
  // Esc closes; ↑ ↓ move; Enter adds. Every other key goes to the search box.
  function key(e) {
    if (!S) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); indDialogClose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); setCur(S.cur + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); setCur(S.cur - 1); }
    else if (e.key === 'Enter' && S.items[S.cur]) { e.preventDefault(); e.stopPropagation(); add(S.items[S.cur].id); }
  }

  // The ▾ beside Indicators: the favourites, one click adds.
  function indFavMenuOpen(btn) {
    const P = root;
    const favs = D.indFavorites(store());
    if (!favs.length || typeof P.dsetOpenMenu !== 'function') return;
    P.dsetOpenMenu(btn, favs.map((id) => ({ label: K.IND_CATALOG[id].name, onClick: () => { if (typeof indAdd === 'function') indAdd(id); } })), 'ind-fav-menu');
  }

  const API = { indDialogItems, indDialogOpen, indDialogClose, indDialogIsOpen, indFavMenuOpen };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const k in API) root[k] = API[k]; }
})(typeof window !== 'undefined' ? window : null);
