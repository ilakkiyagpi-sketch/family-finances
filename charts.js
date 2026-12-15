/* Family finances app · charts drawn as plain SVG. Tap a mark once to see its value, tap again for its entries. */
'use strict';
(function (FF) {
  const { el, svgEl, money, short } = FF;
  const C = FF.charts = {};

  /* a value label pinned above the chart; second tap on the same mark opens it */
  const tapper = (host) => {
    const pin = el('div', 'pin'); pin.hidden = true; const box = el('div'); pin.append(box); host.append(pin);
    let cur = null;
    return (id, label, open) => { if (cur === id && open) { open(); return; } cur = id; box.textContent = label + (open ? '  ·  tap again for entries' : ''); pin.hidden = false; };
  };
  const niceMax = (v) => { if (!v || v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };

  /* Monthly bars. o: {months, series:[name], val(m,s), color(s), grouped, sel, line:{label,val(m),fmt,color}, onOpen(m,s), H} */
  C.bars = (host, o) => {
    host.replaceChildren(); host.classList.add('chart');
    const W = Math.max(280, host.clientWidth || 320), H = o.H || 210, mt = 26, mb = 22, ml = 40, mr = o.line ? 40 : 6;
    const data = o.months.map((m) => { const r = { m }; let t = 0; o.series.forEach((s) => { r[s] = o.val(m, s) || 0; t += r[s]; }); r.t = t; return r; });
    const max = niceMax(o.grouped ? Math.max(0, ...data.map((d) => Math.max(0, ...o.series.map((s) => d[s])))) : Math.max(0, ...data.map((d) => d.t)));
    const y = (v) => H - mb - (v / max) * (H - mb - mt);
    const step = (W - ml - mr) / Math.max(1, data.length), bw = Math.max(3, step * (o.grouped ? 0.8 : 0.62));
    const svg = svgEl('svg', { width: W, height: H, role: 'img', 'aria-label': o.aria || 'Bar chart' });
    for (let i = 0; i <= 4; i++) { const v = max * i / 4, yy = y(v); svg.append(svgEl('line', { x1: ml, x2: W - mr, y1: yy, y2: yy, class: 'gridl' })); const t = svgEl('text', { x: ml - 5, y: yy + 3.5, 'text-anchor': 'end', class: 'ax' }); t.textContent = short(v); svg.append(t); }
    const tap = tapper(host);
    const skip = step < 22 ? Math.ceil(22 / step) : 1;
    data.forEach((d, i) => {
      const x0 = ml + i * step + (step - bw) / 2;
      if (o.sel === d.m) svg.append(svgEl('rect', { x: ml + i * step, y: mt - 6, width: step, height: H - mb - mt + 6, rx: 4, fill: 'currentColor', opacity: .06 }));
      if (i % skip === 0) { const t = svgEl('text', { x: ml + i * step + step / 2, y: H - 6, 'text-anchor': 'middle', class: 'ax' }); const multi = o.months.length > 12; t.textContent = FF.MS[+d.m.slice(5, 7) - 1] + (multi ? " '" + d.m.slice(2, 4) : ''); svg.append(t); }
      let acc = 0;
      o.series.forEach((s, j) => {
        const v = d[s]; if (!v) return;
        let rx, ry, rh, rw;
        if (o.grouped) { rw = bw / o.series.length; rx = x0 + j * rw; ry = y(v); rh = y(0) - ry; rw -= 1; }
        else { rw = bw; rx = x0; ry = y(acc + v); rh = y(acc) - y(acc + v); acc += v; }
        const r = svgEl('rect', { x: rx, y: ry, width: Math.max(1, rw), height: Math.max(.5, rh), rx: o.grouped ? 2 : 1.5, fill: o.color(s) });
        r.style.cursor = 'pointer';
        r.addEventListener('click', () => tap(d.m + s, FF.monLabel(d.m) + (o.series.length > 1 ? ' · ' + s : '') + ': ' + money(v) + (!o.grouped && o.series.length > 1 ? ' (total ' + money(d.t) + ')' : '') + (o.line ? ' · ' + o.line.label + ' ' + (o.line.fmt || money)(o.line.val(d.m)) : ''), o.onOpen ? () => o.onOpen(d.m, s) : null));
        svg.append(r);
      });
    });
    if (o.line) {
      const lv = data.map((d) => o.line.val(d.m) || 0); const lmax = niceMax(Math.max(...lv, 0));
      const y2 = (v) => H - mb - (v / lmax) * (H - mb - mt);
      for (let i = 0; i <= 4; i++) { const t = svgEl('text', { x: W - mr + 4, y: y2(lmax * i / 4) + 3.5, class: 'ax' }); t.textContent = (o.line.fmt || short)(Math.round(lmax * i / 4 * 10) / 10); svg.append(t); }
      const pts = data.map((d, i) => [ml + i * step + step / 2, y2(lv[i])]);
      svg.append(svgEl('path', { d: 'M' + pts.map((p) => p.join(',')).join('L'), fill: 'none', stroke: o.line.color || 'currentColor', 'stroke-width': 2 }));
      pts.forEach((p) => svg.append(svgEl('circle', { cx: p[0], cy: p[1], r: 3, fill: o.line.color || 'currentColor' })));
    }
    host.append(svg);
    const lg = el('div', 'legend');
    o.series.forEach((s) => { const sp = el('span'); const i = el('i'); i.style.background = o.color(s); sp.append(i, document.createTextNode(s)); lg.append(sp); });
    if (o.line) { const sp = el('span'); const i = el('i'); i.style.background = o.line.color || 'currentColor'; i.style.height = '3px'; sp.append(i, document.createTextNode(o.line.label)); lg.append(sp); }
    host.append(lg);
  };

  /* ranked horizontal bars. items: [{label, value, note, color, onOpen, cls}] */
  C.hbars = (host, items, empty) => {
    host.replaceChildren();
    if (!items.length) { host.append(el('div', 'empty', empty || 'Nothing in this period')); return; }
    const max = Math.max(...items.map((d) => d.max || d.value), 1);
    const list = el('div', 'hb');
    items.forEach((it) => {
      const b = el('button', 'hb-row' + (it.cls ? ' ' + it.cls : '')); b.type = 'button';
      const top = el('span', 'hb-top'); const l = el('span', 'hb-l', it.label); const v = el('span', 'hb-v', money(it.value)); if (it.note) v.append(el('small', '', it.note));
      top.append(l, v);
      const tr = el('span', 'track'); const f = el('span', 'fill'); f.style.width = Math.max(0.8, Math.abs(it.value) / max * 100) + '%'; f.style.background = it.color || 'var(--c0)'; tr.append(f);
      b.append(top, tr); if (it.onOpen) b.onclick = it.onOpen; list.append(b);
    });
    host.append(list);
  };

  /* donut with a list beside it. o: {title, total, slices:[{label,value,color,onOpen}]} */
  C.donut = (host, o) => {
    const box = el('div', 'donut'); box.append(el('div', 'h', o.title));
    const S = 140, R = S / 2, r0 = R - 24; const total = o.slices.reduce((t, s) => t + s.value, 0) || 1;
    const svg = svgEl('svg', { width: S, height: S, viewBox: `0 0 ${S} ${S}` }); let a = -Math.PI / 2;
    const tap = tapper(box);
    o.slices.forEach((s) => {
      const da = s.value / total * Math.PI * 2; if (da <= 0) return; const a2 = a + Math.min(da, Math.PI * 2 - 1e-4);
      const p = (ang, rr) => [R + rr * Math.cos(ang), R + rr * Math.sin(ang)]; const lg = da > Math.PI ? 1 : 0;
      const [x1, y1] = p(a, R - 2), [x2, y2] = p(a2, R - 2), [x3, y3] = p(a2, r0), [x4, y4] = p(a, r0);
      const path = svgEl('path', { d: `M${x1},${y1}A${R - 2},${R - 2} 0 ${lg} 1 ${x2},${y2}L${x3},${y3}A${r0},${r0} 0 ${lg} 0 ${x4},${y4}Z`, fill: s.color, stroke: 'var(--panel)', 'stroke-width': 1 });
      path.style.cursor = 'pointer'; path.addEventListener('click', () => tap(s.label, s.label + ': ' + money(s.value) + ' · ' + FF.pct(s.value / total * 100), s.onOpen));
      svg.append(path); a = a2;
    });
    const t1 = svgEl('text', { x: R, y: R + 2, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 650, fill: 'currentColor' }); t1.textContent = short(o.total); svg.append(t1);
    const t2 = svgEl('text', { x: R, y: R + 16, 'text-anchor': 'middle', class: 'ax' }); t2.textContent = 'total'; svg.append(t2);
    box.append(svg);
    const dl = el('div', 'dl');
    o.slices.forEach((s) => { const b = el('button'); b.type = 'button'; const i = el('i', 'dot'); i.style.background = s.color; b.append(i, el('span', 'l', s.label), el('span', 'v', short(s.value))); b.onclick = s.onOpen; dl.append(b); });
    box.append(dl); host.append(box);
  };

  /* squarified treemap: groups [{name, color, children:[{name, value, onOpen}]}] */
  C.treemap = (host, groups, onGroup) => {
    host.replaceChildren(); host.classList.add('chart');
    const W = Math.max(280, host.clientWidth || 320), H = W < 500 ? 380 : 340;
    const svg = svgEl('svg', { width: W, height: H }); const tap = tapper(host);
    const squarify = (items, x, y, w, h) => {
      const out = []; let rest = items.filter((d) => d.value > 0).slice().sort((a, b) => b.value - a.value);
      const total = rest.reduce((t, d) => t + d.value, 0); if (!total) return out; const scale = (w * h) / total;
      while (rest.length) {
        const short_ = Math.min(w, h); let row = [], best = Infinity;
        for (const d of rest) { const tr = row.concat(d); const s = tr.reduce((t, q) => t + q.value * scale, 0); const mx = Math.max(...tr.map((q) => q.value * scale)), mn = Math.min(...tr.map((q) => q.value * scale)); const worst = Math.max(short_ * short_ * mx / (s * s), (s * s) / (short_ * short_ * mn)); if (worst > best) break; best = worst; row = tr; }
        const s = row.reduce((t, q) => t + q.value * scale, 0); const thick = s / short_; let off = 0;
        row.forEach((d) => { const len = d.value * scale / thick; if (w >= h) out.push({ d, x, y: y + off, w: thick, h: len }); else out.push({ d, x: x + off, y, w: len, h: thick }); off += len; });
        if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
        rest = rest.slice(row.length);
      }
      return out;
    };
    const gs = groups.map((g) => Object.assign({}, g, { value: g.children.reduce((t, c) => t + c.value, 0) }));
    squarify(gs, 0, 0, W, H).forEach((gb) => {
      const g = gb.d; const pad = 2, head = gb.h > 34 && gb.w > 50 ? 16 : 2;
      const bg = svgEl('rect', { x: gb.x + 1, y: gb.y + 1, width: Math.max(0, gb.w - 2), height: Math.max(0, gb.h - 2), rx: 4, fill: g.color, opacity: .2 });
      bg.style.cursor = 'pointer'; bg.addEventListener('click', () => tap('g' + g.name, g.name + ': ' + money(g.value), () => onGroup(g))); svg.append(bg);
      if (head > 2) { const t = svgEl('text', { x: gb.x + 6, y: gb.y + 13, 'font-size': 11, 'font-weight': 650, fill: 'currentColor' }); t.textContent = fit(g.name + ' · ' + short(g.value), gb.w - 10); t.style.pointerEvents = 'none'; svg.append(t); }
      squarify(g.children, gb.x + pad, gb.y + head + pad / 2, Math.max(0, gb.w - pad * 2), Math.max(0, gb.h - head - pad * 1.5)).forEach((cb) => {
        const c = cb.d; const r = svgEl('rect', { x: cb.x + 1, y: cb.y + 1, width: Math.max(0, cb.w - 2), height: Math.max(0, cb.h - 2), rx: 3, fill: g.color });
        r.style.cursor = 'pointer'; r.addEventListener('click', () => tap(g.name + c.name, g.name + ' › ' + c.name + ': ' + money(c.value), c.onOpen)); svg.append(r);
        if (cb.w > 48 && cb.h > 28) { const t = svgEl('text', { x: cb.x + 5, y: cb.y + 14, 'font-size': 10.5, fill: '#fff', 'font-weight': 600 }); t.textContent = fit(c.name, cb.w - 8); t.style.pointerEvents = 'none'; svg.append(t); const t2 = svgEl('text', { x: cb.x + 5, y: cb.y + 26, 'font-size': 10.5, fill: '#fff' }); t2.textContent = short(c.value); t2.style.pointerEvents = 'none'; svg.append(t2); }
      });
    });
    host.append(svg);
  };
  const fit = (s, w) => { const n = Math.floor(w / 6.3); return s.length > n ? (n > 3 ? s.slice(0, n - 1) + '…' : '') : s; };

  /* day calendar: one month as a grid, or a year as a heat strip */
  C.calendar = (host, byDay, months, onDay) => {
    host.replaceChildren(); host.classList.add('chart');
    const W = Math.max(280, host.clientWidth || 320); const vals = Object.values(byDay); const max = Math.max(1, ...vals);
    const tap = tapper(host); const op = (v) => (v ? 0.2 + 0.8 * Math.sqrt(v / max) : 1);
    const fill = (v) => (v ? 'var(--c1)' : 'var(--fill)');
    if (months.length === 1) {
      const [y, m] = months[0].split('-').map(Number); const first = (new Date(y, m - 1, 1).getDay() + 6) % 7; const n = new Date(y, m, 0).getDate();
      const gap = 4, cs = Math.floor((W - gap * 6) / 7), ch = Math.max(36, Math.min(54, cs * .75)); const rows = Math.ceil((first + n) / 7);
      const svg = svgEl('svg', { width: W, height: 18 + rows * (ch + gap) });
      ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((d, i) => { const t = svgEl('text', { x: i * (cs + gap) + 4, y: 11, class: 'ax' }); t.textContent = d; svg.append(t); });
      for (let i = 0; i < n; i++) {
        const pos = first + i, iso = months[0] + '-' + String(i + 1).padStart(2, '0'), v = byDay[iso] || 0;
        const gx = (pos % 7) * (cs + gap), gy = 18 + Math.floor(pos / 7) * (ch + gap);
        const r = svgEl('rect', { x: gx, y: gy, width: cs, height: ch, rx: 6, fill: fill(v), opacity: op(v) }); r.style.cursor = 'pointer';
        r.addEventListener('click', () => tap(iso, FF.dayLabel(iso) + ': ' + money(v), v ? () => onDay(iso) : null)); svg.append(r);
        const t = svgEl('text', { x: gx + 5, y: gy + 13, 'font-size': 10, fill: 'currentColor' }); t.textContent = i + 1; t.style.pointerEvents = 'none'; svg.append(t);
        if (v && cs > 40) { const t2 = svgEl('text', { x: gx + cs - 4, y: gy + ch - 6, 'text-anchor': 'end', 'font-size': 9.5, fill: 'currentColor' }); t2.textContent = short(v); t2.style.pointerEvents = 'none'; svg.append(t2); }
      }
      host.append(svg); return;
    }
    const years = FF.uniq(months.map((m) => m.slice(0, 4)));
    years.forEach((yy) => {
      const y = +yy, start = new Date(y, 0, 1), off = (start.getDay() + 6) % 7, n = Math.round((new Date(y + 1, 0, 1) - start) / 864e5);
      const cs = Math.max(4, Math.floor((W - 6) / 54) - 1), gap = 1;
      if (years.length > 1) host.append(el('div', 'ax', yy));
      const svg = svgEl('svg', { width: W, height: 14 + 7 * (cs + gap) });
      for (let i = 0; i < n; i++) {
        const dt = new Date(y, 0, 1 + i), iso = FF.iso(dt), pos = off + i, v = byDay[iso] || 0;
        if (dt.getDate() === 1) { const t = svgEl('text', { x: Math.floor(pos / 7) * (cs + gap), y: 9, class: 'ax' }); t.textContent = FF.MS[dt.getMonth()].slice(0, 1); svg.append(t); }
        const r = svgEl('rect', { x: Math.floor(pos / 7) * (cs + gap), y: 14 + (pos % 7) * (cs + gap), width: cs, height: cs, rx: 1.5, fill: fill(v), opacity: op(v) });
        r.addEventListener('click', () => tap(iso, FF.dayLabel(iso) + ': ' + money(v), v ? () => onDay(iso) : null)); svg.append(r);
      }
      host.append(svg);
    });
  };

  /* paid by × for whom grid */
  C.matrix = (host, rows, open) => {
    host.replaceChildren();
    if (!rows.length) { host.append(el('div', 'empty', 'Nothing in this period')); return; }
    const payers = FF.groupSum(rows, (r) => r.paidBy).map((g) => g.key), whoms = FF.groupSum(rows, (r) => r.forWhom).map((g) => g.key);
    const cell = {}; rows.forEach((r) => { const k = r.paidBy + '|' + r.forWhom; cell[k] = (cell[k] || 0) + r.amount; });
    const max = Math.max(1, ...Object.values(cell));
    const wrap = el('div', 'scrollx'); const t = el('table', 'mx'); const hr = el('tr'); hr.append(el('th', '', 'Paid by ↓ / for →')); whoms.forEach((w) => hr.append(el('th', '', w))); hr.append(el('th', '', 'Total')); t.append(hr);
    const mk = (v, color, opacity, fn) => { const td = el('td'); const b = el('button'); b.type = 'button'; b.textContent = v ? short(v) : '–'; if (v) { b.style.background = `color-mix(in srgb, ${color} ${Math.round(opacity * 100)}%, transparent)`; b.onclick = fn; } td.append(b); return td; };
    payers.concat(['__all']).forEach((p) => {
      const tr = el('tr'); tr.append(el('th', '', p === '__all' ? 'Total' : p));
      whoms.forEach((w) => { const v = p === '__all' ? FF.sum(rows.filter((r) => r.forWhom === w), 'amount') : cell[p + '|' + w]; tr.append(mk(v, 'var(--c1)', p === '__all' ? .1 : .12 + .7 * Math.sqrt((v || 0) / max), () => open(p === '__all' ? null : p, w))); });
      const tv = p === '__all' ? FF.sum(rows, 'amount') : FF.sum(rows.filter((r) => r.paidBy === p), 'amount'); tr.append(mk(tv, 'var(--c0)', .12, () => open(p === '__all' ? null : p, null)));
      t.append(tr);
    });
    wrap.append(t); host.append(wrap);
  };
})(window.FF);
