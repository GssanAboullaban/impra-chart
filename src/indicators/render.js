// terminal/indicators/render.js — painting indicators on the chart canvas, as TradingView
// draws them: plots in every plot type, fills (between plots / levels, two-colour, gradient),
// levels (hlines), pivot lines with labels, an indicator pane's price scale, legend rows with
// their hover buttons (👁 ⚙ 🗑 ⋯) and the pane buttons (↑ ↓ collapse 🗑).
//
// G (geometry of the region being painted): { xOf(j) → x of bar j, yOf(v) → y, j0, j1 (the
// bars to paint, absolute indices), left, right, top, bottom, barW }.
//
// Loaded by trading.html as <script src="/terminal/indicators/render.js"> (globals) and
// by tests as require('../terminal/indicators/render.js').
(function (root) {
  const load = (p) => (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(p) : root;
  const K = load('./catalog.js');
  const D = load('./model.js');
  const CAT = K.IND_CATALOG;
  const ok = Number.isFinite;
  const IND_DASH = (s) => (s === 'dashed' ? [5, 4] : s === 'dot' ? [1.5, 3] : []);
  // A colour without its see-through part: text and scale tags must stay readable (Volume's columns are 25%).
  const indSolid = (c) => (/^#[0-9a-f]{8}$/i.test(c || '') ? c.slice(0, 7) : c);
  // A colour at `a` × its own opacity ('#rrggbb' / '#rrggbbaa' → rgba()).
  function indAlpha(c, a) {
    const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c || '');
    if (!m) return c;
    const n = parseInt(m[1], 16), o = m[2] ? parseInt(m[2], 16) / 255 : 1;
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + +(o * a).toFixed(3) + ')';
  }

  // ── one end of a fill: a plot (with its offset), a level, or a fixed value ──
  function endOf(study, res, ref) {
    const [k, v] = ref.split(':'), def = CAT[study.id];
    if (k === 'v') { const x = +v; return { at: () => x, flat: true }; }
    if (k === 'b') {
      const i = def.bands.findIndex((b) => b.id === v), b = study.bands[i];
      return { at: () => b.value, flat: true, band: b };
    }
    const i = def.plots.findIndex((p) => p.id === v);
    return { at: (j) => D.indValueAt(study, res, i, j), flat: false, plot: i };
  }
  // Polygons between two ends, one per run of bars where both exist and the colour holds.
  function paintFill(ctx, G, study, res, k) {
    const f = CAT[study.id].fills[k], st = study.fills[k];
    const A = endOf(study, res, f.a), B = endOf(study, res, f.b);
    if (A.band && !A.band.visible) return;
    if (B.band && !B.band.visible) return;
    if (A.flat && B.flat) {   // two levels: one band across the pane
      const y1 = G.yOf(A.at()), y2 = G.yOf(B.at());
      ctx.fillStyle = st.color;
      ctx.fillRect(G.left, Math.min(y1, y2), G.right - G.left, Math.abs(y2 - y1));
      return;
    }
    if (f.gradient) {
      const g = f.gradient, yT = G.yOf(g.top), yB = G.yOf(g.bottom);
      ctx.save();
      ctx.beginPath(); ctx.rect(G.left, Math.min(yT, yB), G.right - G.left, Math.abs(yB - yT)); ctx.clip();
      const grad = ctx.createLinearGradient(0, yT, 0, yB);
      grad.addColorStop(0, g.topColor); grad.addColorStop(1, g.bottomColor);
      ctx.fillStyle = grad;
      runs(G, A, B, () => 0, (pts) => poly(ctx, pts));
      ctx.restore();
      return;
    }
    const two = !!st.color2;
    const colorAt = two ? (j) => (A.at(j) >= B.at(j) ? 0 : 1) : () => 0;
    runs(G, A, B, colorAt, (pts, c) => { ctx.fillStyle = c ? st.color2 : st.color; poly(ctx, pts); });
  }
  // Walk the bars; emit [{x, ya, yb}] runs where both ends exist and the colour holds.
  // A run shares its last point with the next one, so a two-colour fill has no seam.
  function runs(G, A, B, colorAt, emit) {
    let pts = [], col = -1;
    for (let j = G.j0; j <= G.j1; j++) {
      const a = A.at(j), b = B.at(j);
      if (!ok(a) || !ok(b)) { if (pts.length > 1) emit(pts, col); pts = []; col = -1; continue; }
      const c = colorAt(j), p = { x: G.xOf(j), ya: G.yOf(a), yb: G.yOf(b) };
      if (col !== -1 && c !== col) { pts.push(p); if (pts.length > 1) emit(pts, col); pts = [p]; col = c; continue; }
      col = c; pts.push(p);
    }
    if (pts.length > 1) emit(pts, col);
  }
  function poly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].ya);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].ya);
    for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i].x, pts[i].yb);
    ctx.closePath(); ctx.fill();
  }

  // ── a level (hline) across the region ──
  function paintBand(ctx, G, b) {
    const y = Math.round(G.yOf(b.value)) + 0.5;
    if (y < G.top - 1 || y > G.bottom + 1) return;
    ctx.strokeStyle = b.color; ctx.lineWidth = b.width; ctx.setLineDash(IND_DASH(b.style));
    ctx.beginPath(); ctx.moveTo(G.left, y); ctx.lineTo(G.right, y); ctx.stroke();
    ctx.setLineDash([]);
  }

  // ── a plot in its plot type ──
  function paintPlot(ctx, G, study, res, k) {
    const ps = study.plots[k], type = ps.type, multi = !!(ps.colors && res.colors && res.colors[CAT[study.id].plots[k].id]);
    const at = (j) => D.indValueAt(study, res, k, j);
    const colAt = (j) => (multi ? D.indColorAt(study, res, k, j) : ps.color);
    const base = G.yOf(0);
    ctx.lineWidth = ps.width; ctx.setLineDash([]);
    if (type === 'columns' || type === 'histogram') {
      const w = type === 'columns' ? Math.max(1, Math.round(G.barW * 0.7)) : Math.max(1, ps.width);
      // Grouped by colour, one fillRect per bar on whole pixels — the browser's fast path,
      // as the candles are painted. One path of 1,000 anti-aliased rects made a pan crawl
      // (measured 2026-10-13: 137 of 174 frames over 25 ms on a 1,000-bar MACD).
      const byColor = new Map();
      for (let j = G.j0; j <= G.j1; j++) {
        const v = at(j);
        if (!ok(v)) continue;
        const c = colAt(j), x = G.xOf(j), y = G.yOf(v);
        if (!byColor.has(c)) byColor.set(c, []);
        const top = Math.round(Math.min(y, base)), bot = Math.round(Math.max(y, base));
        byColor.get(c).push(Math.round(x - w / 2), top, Math.max(1, bot - top));
      }
      for (const [c, r] of byColor) {
        ctx.fillStyle = c;
        for (let i = 0; i < r.length; i += 3) ctx.fillRect(r[i], r[i + 1], w, r[i + 2]);
      }
      return;
    }
    if (type === 'cross' || type === 'circles') {
      const r = type === 'cross' ? 2 + ps.width : 1.5 + ps.width * 0.75;
      ctx.lineWidth = Math.max(1, ps.width * 0.75);
      for (let j = G.j0; j <= G.j1; j++) {
        const v = at(j);
        if (!ok(v)) continue;
        const x = G.xOf(j), y = G.yOf(v), c = colAt(j);
        ctx.beginPath();
        if (type === 'cross') { ctx.strokeStyle = c; ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke(); }
        else { ctx.fillStyle = c; ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
      }
      return;
    }
    // Lines (line · line with breaks · step · area). Only "Line with breaks" stops at an na gap.
    const bridge = type !== 'linebr';
    const step = type === 'step';
    const segs = [];
    let cur = [];
    for (let j = G.j0; j <= G.j1; j++) {
      const v = at(j);
      if (!ok(v)) { if (!bridge && cur.length) { segs.push(cur); cur = []; } continue; }
      cur.push({ x: G.xOf(j), y: G.yOf(v), j });
    }
    if (cur.length) segs.push(cur);
    ctx.setLineDash(IND_DASH(ps.style));
    // A one-colour line drops the points that sit within a third of a pixel of the straight
    // line through their neighbours: the same picture, a fraction of the segments to rasterise
    // (a smooth EMA over 1,000 bars keeps a few hundred).
    // Packed bars (under 3px each): half a pixel. Joins: bevel on a 1px line (the same look, less to
    // rasterise — measured on a 1,000-bar pan), round on a thicker one.
    if (!multi && !step) for (let i = 0; i < segs.length; i++) segs[i] = indSimplify(segs[i], G.barW < 3 ? 0.5 : 0.35);
    ctx.lineJoin = ps.width > 1 ? 'round' : 'bevel';
    for (const s of segs) {
      if (type === 'area' && s.length > 1) {
        const yBase = Math.min(G.bottom, Math.max(G.top, base));
        ctx.fillStyle = indAlpha(multi ? colAt(s[0].j) : ps.color, 0.2);
        ctx.beginPath(); ctx.moveTo(s[0].x, yBase);
        for (const p of s) ctx.lineTo(p.x, p.y);
        ctx.lineTo(s[s.length - 1].x, yBase); ctx.closePath(); ctx.fill();
      }
      if (s.length === 1) {   // a lone point still shows
        ctx.fillStyle = colAt(s[0].j); ctx.fillRect(s[0].x - ps.width / 2, s[0].y - ps.width / 2, ps.width, ps.width);
        continue;
      }
      if (!multi) {
        ctx.strokeStyle = ps.color; ctx.beginPath(); ctx.moveTo(s[0].x, s[0].y);
        for (let i = 1; i < s.length; i++) { if (step) ctx.lineTo(s[i].x, s[i - 1].y); ctx.lineTo(s[i].x, s[i].y); }
        ctx.stroke();
      } else {
        for (let i = 1; i < s.length; i++) {
          ctx.strokeStyle = colAt(s[i].j); ctx.beginPath(); ctx.moveTo(s[i - 1].x, s[i - 1].y);
          if (step) ctx.lineTo(s[i].x, s[i - 1].y);
          ctx.lineTo(s[i].x, s[i].y); ctx.stroke();
        }
      }
    }
    ctx.setLineDash([]); ctx.lineJoin = 'miter';   // the canvas default, for whatever the chart draws next
  }

  // Douglas–Peucker: keep the first and last point, and every point further than `eps` px
  // from the line the kept points draw. Iterative (a stack), O(n log n).
  function indSimplify(pts, eps) {
    const n = pts.length;
    if (n < 3) return pts;
    const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
    const stack = [0, n - 1], e2 = eps * eps;
    while (stack.length) {
      const b = stack.pop(), a = stack.pop();
      const ax = pts[a].x, ay = pts[a].y, dx = pts[b].x - ax, dy = pts[b].y - ay, L2 = dx * dx + dy * dy;
      let far = -1, best = e2;
      for (let i = a + 1; i < b; i++) {
        const px = pts[i].x - ax, py = pts[i].y - ay;
        let d2;
        if (L2 === 0) d2 = px * px + py * py;
        else { const c = px * dy - py * dx; d2 = c * c / L2; }
        if (d2 > best) { best = d2; far = i; }
      }
      if (far > 0) { keep[far] = 1; stack.push(a, far, far, b); }
    }
    const out = [];
    for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i]);
    return out;
  }

  // ── pivots: a line per level over each period, labelled "P (1.08422)" ──
  function paintPivots(ctx, G, study, res, fmt) {
    if (!res || !res.pivots) return;
    const o = study.options, rows = { P: 0, R1: 1, S1: 1, R2: 2, S2: 2, R3: 3, S3: 3, R4: 4, S4: 4, R5: 5, S5: 5 };
    ctx.font = '11px Segoe UI'; ctx.textBaseline = 'alphabetic';
    for (const p of res.pivots) {
      if (p.to < G.j0 || p.from > G.j1) continue;
      const x1 = G.xOf(p.from) - G.barW / 2, x2 = G.xOf(p.to) + G.barW / 2;
      for (const name of K.IND_PIVOT_LEVELS) {
        const v = p.levels[name];
        if (!ok(v)) continue;
        const st = study.plots[rows[name]];
        if (!st || !st.visible) continue;
        const y = Math.round(G.yOf(v)) + 0.5;
        if (y < G.top - 1 || y > G.bottom + 1) continue;
        ctx.strokeStyle = st.color; ctx.lineWidth = st.width; ctx.setLineDash(IND_DASH(st.style));
        ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); ctx.setLineDash([]);
        if (o.showLabels || o.showPrices) {
          const t = (o.showLabels ? name : '') + (o.showPrices ? (o.showLabels ? ' (' + fmt(v) + ')' : fmt(v)) : '');
          ctx.fillStyle = st.color;
          if (o.labelsPos === 'Right') { ctx.textAlign = 'right'; ctx.fillText(t, x2 - 2, y - 3); }
          else { ctx.textAlign = 'left'; ctx.fillText(t, x1 + 2, y - 3); }
        }
      }
    }
    ctx.textAlign = 'left';
  }

  // An indicator on its own scale inside the price area (Volume): 0 at the bottom, the tallest value
  // over bars [j0, j1] at `ownScale` of the height. → G with that yOf; null for one on the price scale.
  function indOwnScaleG(G, study, res, j0, j1) {
    const def = CAT[study.id];
    if (!def.ownScale || !res) return null;
    let mx = 0;
    def.plots.forEach((p, k) => {
      if (!D.indPlotOn(study, k)) return;
      for (let j = j0; j <= j1; j++) { const v = D.indValueAt(study, res, k, j); if (v > mx) mx = v; }
    });
    if (!(mx > 0)) mx = 1;
    const bot = G.bottom, h = (G.bottom - G.top) * def.ownScale;
    return Object.assign({}, G, { yOf: (v) => bot - (v / mx) * h });
  }

  // Everything one indicator draws, back to front: fills, levels, plots.
  // fmt: the chart's price formatter (pivot price labels).
  function indPaintStudy(ctx, G, study, res, fmt) {
    if (!res || study.hidden) return;
    const def = CAT[study.id];
    if (def.kind === 'pivots') { paintPivots(ctx, G, study, res, fmt || String); return; }
    def.fills.forEach((f, k) => { if (D.indFillOn(study, k)) paintFill(ctx, G, study, res, k); });
    study.bands.forEach((b) => { if (b.visible) paintBand(ctx, G, b); });
    def.plots.forEach((p, k) => { if (D.indPlotOn(study, k)) paintPlot(ctx, G, study, res, k); });
  }

  // ── an indicator pane's price scale ──
  // The smallest round step (1 · 2 · 2.5 · 5 × 10ⁿ) whose labels fit: at most one per 22px.
  function indNiceTicks(lo, hi, px) {
    if (!(hi > lo) || !(px > 0)) return [];
    const max = Math.max(2, Math.floor(px / 22));
    const ticks = (step) => { const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toFixed(12) || 0); return out; };
    let mag = Math.pow(10, Math.floor(Math.log10((hi - lo) / max)) - 1);
    // Within the first decade that fits, the step that gives the most labels (24–78 → 25 50 75, not 40 60).
    for (let guard = 0; guard < 8; guard++, mag *= 10) {
      let best = null;
      for (const s of [1, 2, 2.5, 5]) { const t = ticks(s * mag); if (t.length <= max && (!best || t.length > best.length)) best = t; }
      if (best) return best;
    }
    return [];
  }

  // ── icons for the legend / pane buttons (16 × 16, centred on cx, cy) ──
  function indIcon(ctx, kind, cx, cy, color) {
    ctx.save();
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.2; ctx.setLineDash([]);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    switch (kind) {
      case 'eye': case 'eyeOff':
        ctx.moveTo(cx - 6, cy); ctx.quadraticCurveTo(cx, cy - 6, cx + 6, cy); ctx.quadraticCurveTo(cx, cy + 6, cx - 6, cy); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, 1.8, 0, Math.PI * 2); ctx.fill();
        if (kind === 'eyeOff') { ctx.beginPath(); ctx.moveTo(cx - 5, cy + 5); ctx.lineTo(cx + 5, cy - 5); ctx.stroke(); }
        break;
      case 'gear':
        ctx.arc(cx, cy, 3.2, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 4.4, cy + Math.sin(a) * 4.4); ctx.lineTo(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6); ctx.stroke();
        }
        break;
      case 'trash':
        ctx.moveTo(cx - 5, cy - 4); ctx.lineTo(cx + 5, cy - 4); ctx.moveTo(cx - 2, cy - 4); ctx.lineTo(cx - 2, cy - 6); ctx.lineTo(cx + 2, cy - 6); ctx.lineTo(cx + 2, cy - 4);
        ctx.moveTo(cx - 4, cy - 4); ctx.lineTo(cx - 3.3, cy + 6); ctx.lineTo(cx + 3.3, cy + 6); ctx.lineTo(cx + 4, cy - 4);
        ctx.moveTo(cx - 1, cy - 1.5); ctx.lineTo(cx - 1, cy + 3.5); ctx.moveTo(cx + 1, cy - 1.5); ctx.lineTo(cx + 1, cy + 3.5);
        ctx.stroke();
        break;
      case 'more':
        for (const dx of [-4.5, 0, 4.5]) { ctx.beginPath(); ctx.arc(cx + dx, cy, 1.4, 0, Math.PI * 2); ctx.fill(); }
        break;
      case 'up': case 'down': {
        const s = kind === 'up' ? -1 : 1;
        ctx.moveTo(cx, cy - 5 * s); ctx.lineTo(cx, cy + 5 * s); ctx.moveTo(cx - 4, cy + s); ctx.lineTo(cx, cy + 5 * s); ctx.lineTo(cx + 4, cy + s); ctx.stroke();
        break;
      }
      case 'collapse': ctx.moveTo(cx - 5, cy + 2); ctx.lineTo(cx, cy - 3); ctx.lineTo(cx + 5, cy + 2); ctx.stroke(); break;
      case 'expand': ctx.moveTo(cx - 5, cy - 2); ctx.lineTo(cx, cy + 3); ctx.lineTo(cx + 5, cy - 2); ctx.stroke(); break;
    }
    ctx.restore();
  }

  // ── a legend row: title · [👁 ⚙ 🗑 ⋯ on hover] · values ──
  // row: { title, values: [{ text, color }], hidden, buttons: bool (this chart takes clicks) }
  // o: { hover: { x, y }, bg (Status line → Background colour or null), font }
  // Returns { w, h, hovered, hits: [{ act, x, y, w, h }] } — the page turns hits into clicks.
  const TITLE = '#B2B5BE', TITLE_HOVER = '#D1D4DC', DIM = '#787B8699', BTN = '#B2B5BE';
  const LEGEND_BTNS = ['eye', 'gear', 'trash', 'more'];
  function indPaintLegendRow(ctx, x, y, row, o) {
    o = o || {};
    ctx.font = o.font || '12px Segoe UI'; ctx.textAlign = 'left'; ctx.setLineDash([]);
    const H = 18, gap = 6;
    const parts = [];
    if (row.title) parts.push({ text: row.title, color: row.hidden ? DIM : TITLE, title: true });
    const vals = row.hidden ? [] : (row.values || []);
    let tw = 0;
    for (const p of parts) tw += ctx.measureText(p.text).width + gap;
    let vw = 0;
    for (const v of vals) vw += ctx.measureText(v.text).width + gap;
    const btnW = row.buttons ? LEGEND_BTNS.length * 20 + 4 : 0;
    const hv = o.hover;
    const wRest = tw + vw;
    const hovered = !!(row.buttons && hv && hv.x >= x - 4 && hv.x <= x + wRest + btnW + 4 && hv.y >= y && hv.y <= y + H);
    const w = wRest + (hovered ? btnW : 0);
    if (hovered) { ctx.fillStyle = 'rgba(255,255,255,.06)'; roundRect(ctx, x - 4, y, w + 6, H, 3); }
    else if (o.bg && (parts.length || vals.length)) { ctx.fillStyle = o.bg; roundRect(ctx, x - 4, y, w + 4, H, 3); }
    let cx = x;
    const ty = y + 13;
    for (const p of parts) { ctx.fillStyle = hovered && !row.hidden ? TITLE_HOVER : p.color; ctx.fillText(p.text, cx, ty); cx += ctx.measureText(p.text).width + gap; }
    const hits = [];
    if (hovered) {
      for (const b of LEGEND_BTNS) {
        const kind = b === 'eye' && row.hidden ? 'eyeOff' : b;
        const over = hv.x >= cx && hv.x < cx + 18 && hv.y >= y && hv.y <= y + H;
        if (over) { ctx.fillStyle = 'rgba(255,255,255,.1)'; roundRect(ctx, cx, y + 1, 18, 16, 3); }
        indIcon(ctx, kind, cx + 9, y + 9, over ? '#fff' : BTN);
        hits.push({ act: b, x: cx, y, w: 18, h: H });
        cx += 20;
      }
      cx += 4;
    }
    ctx.font = o.font || '12px Segoe UI';
    // Values in their plot's colour, solid: a see-through plot (Volume's columns) would be unreadable text.
    for (const v of vals) { ctx.fillStyle = indSolid(v.color); ctx.fillText(v.text, cx, ty); cx += ctx.measureText(v.text).width + gap; }
    return { w, h: H, hovered, hits };
  }
  function roundRect(ctx, x, y, w, h, r) {
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); } else ctx.fillRect(x, y, w, h);
  }

  // ── pane buttons (top right of a pane, on hover): ↑ ↓ collapse/expand 🗑 ──
  // o: { right (x of the right edge), y, canUp, canDown, collapsed, hover }
  function indPaintPaneButtons(ctx, o) {
    const btns = [];
    if (o.canUp) btns.push({ act: 'up', icon: 'up', tip: 'Move pane up' });
    if (o.canDown) btns.push({ act: 'down', icon: 'down', tip: 'Move pane down' });
    btns.push({ act: 'collapse', icon: o.collapsed ? 'expand' : 'collapse', tip: o.collapsed ? 'Expand pane' : 'Collapse pane' });
    btns.push({ act: 'delete', icon: 'trash', tip: 'Delete pane' });
    const w = btns.length * 22 + 4, x0 = o.right - w - 6, y0 = o.y + 3;
    ctx.fillStyle = 'rgba(30,34,45,.92)'; roundRect(ctx, x0, y0, w, 22, 4);
    const hits = [];
    let x = x0 + 2;
    for (const b of btns) {
      const over = o.hover && o.hover.x >= x && o.hover.x < x + 22 && o.hover.y >= y0 && o.hover.y <= y0 + 22;
      if (over) { ctx.fillStyle = 'rgba(255,255,255,.12)'; roundRect(ctx, x, y0 + 1, 22, 20, 3); }
      indIcon(ctx, b.icon, x + 11, y0 + 11, over ? '#fff' : BTN);
      hits.push({ act: b.act, tip: b.tip, x, y: y0, w: 22, h: 22 });
      x += 22;
    }
    return hits;
  }

  const API = { IND_DASH, indAlpha, indSolid, indSimplify, indOwnScaleG, indPaintStudy, indNiceTicks, indIcon, indPaintLegendRow, indPaintPaneButtons, IND_LEGEND_BTNS: LEGEND_BTNS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) { for (const k in API) root[k] = API[k]; }
})(typeof window !== 'undefined' ? window : null);
