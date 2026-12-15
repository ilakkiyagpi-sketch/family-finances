/* Family finances app · screens, drill-down lists, filters and period picker */
'use strict';
(function (FF) {
  const { el, money, short, pct, charts: C } = FF;
  const V = FF.views = {};
  const card = (title, note) => { const c = el('section', 'card'); if (title) { const h = el('div', 'row'); h.append(el('h3', '', title)); c.append(h); c.head = h; } if (note) c.append(el('p', 'note', note)); return c; };
  const host = () => el('div');
  const tile = (k, v, opts) => { const o = opts || {}; const b = el('button', 'tile' + (o.big ? ' big' : '')); b.type = 'button'; if (o.color) b.style.setProperty('--tc', o.color); b.append(el('span', 'k', k)); const vv = el('span', 'v' + (o.wrap ? ' wrap' : '')); if (v instanceof Node) vv.append(v); else vv.textContent = v; b.append(vv); if (o.d) { const d = el('span', 'd'); if (o.d instanceof Node) d.append(o.d); else d.textContent = o.d; b.append(d); } if (o.onOpen) b.onclick = o.onOpen; return b; };
  const change = (cur, prev, good) => { if (!prev) return ''; const ch = (cur - prev) / prev * 100; const s = el('span'); s.append(document.createTextNode((ch >= 0 ? '▲ ' : '▼ ') + pct(Math.abs(ch)) + ' vs ')); return { pctTxt: (ch >= 0 ? '▲ ' : '▼ ') + pct(Math.abs(ch)), cls: (ch >= 0) === good ? 'down' : 'up' }; };
  const kindColor = { exp: 'var(--c1)', sav: 'var(--c2)', inc: 'var(--c0)' };
  const trendSel = () => (FF.F.period.mode === 'month' ? FF.F.period.year + '-' + FF.F.period.month : null);
  const breakdown = (c, rows, options, colorDomain, openTitle) => {
    const seg = el('select', 'sel inline'); options.forEach(([k, l]) => seg.append(new Option(l, k))); c.head.append(seg);
    const h = host(); c.append(h);
    const draw = () => { const k = seg.value; const g = FF.groupSum(rows, (r) => r[k] || '(blank)'); const tot = FF.sum(rows, 'amount') || 1; C.hbars(h, g.slice(0, 15).map((x) => ({ label: x.key, value: x.value, note: pct(x.value / tot * 100) + ' · ' + x.n, color: colorDomain ? FF.color(colorDomain, x.key) : 'var(--c0)', onOpen: () => FF.openList(openTitle + ' · ' + x.key, x.rows) }))); if (g.length > 15) h.append(el('div', 'empty', '+ ' + (g.length - 15) + ' more – use Filters to narrow down')); };
    seg.onchange = draw; draw();
  };

  /* ---------------------------------------------------------------- HOME */
  V.home = (m) => {
    const exp = FF.rows('exp', true), sav = FF.rows('sav', true), inc = FF.rows('income', true);
    const E = FF.sum(exp, 'amount'), S = FF.sum(sav, 'amount'), I = FF.sum(inc, 'amount');
    const pp = FF.prevPeriod(); const pE = pp ? FF.sum(FF.inPeriod(FF.rows('exp'), pp), 'amount') : 0, pS = pp ? FF.sum(FF.inPeriod(FF.rows('sav'), pp), 'amount') : 0, pI = pp ? FF.sum(FF.inPeriod(FF.rows('income'), pp), 'amount') : 0;
    if (!FF.connected()) { const b = el('div', 'banner info'); b.append('Not connected to your sheet yet. ', Object.assign(el('button', 'link', 'Open Settings'), { onclick: () => FF.openSettings() }), ' to connect, or try the demo there.'); m.append(b); }
    if (FF.outbox.length) { const b = el('div', 'banner'); b.textContent = FF.outbox.length + (FF.outbox.length === 1 ? ' entry is' : ' entries are') + ' waiting to be sent to the sheet. They go automatically when you are online.'; m.append(b); }
    /* One summary card: what's left in hand, where the income went, then the three totals. */
    const left = I - E - S, label = FF.periodLabel();
    const hero = el('section', 'hero');
    const top = el('button', 'hero-top'); top.type = 'button'; top.onclick = () => FF.openList('Everything · ' + label, inc.concat(exp, sav));
    top.append(el('span', 'hk', (left >= 0 ? 'Left in hand' : 'Spent more than came in') + ' · ' + label), el('span', 'hv ' + (left >= 0 ? 'good' : 'bad'), money(Math.abs(left))));
    const base = Math.max(I, E + S) || 1, bar = el('span', 'hbar');
    [[E, kindColor.exp], [S, kindColor.sav], [Math.max(0, left), 'transparent']].forEach(([v, c]) => { if (v > 0) { const p = el('i'); p.style.cssText = 'flex:' + v / base + ';background:' + c; bar.append(p); } });
    if (!bar.children.length) bar.classList.add('empty');
    top.append(bar, el('span', 'hn', I ? pct((E + S) / I * 100) + ' of income used' : (E + S ? 'No income recorded for ' + label : 'Nothing recorded for ' + label + ' yet')));
    hero.append(top);
    const grid = el('div', 'hgrid');
    const cell = (k, v, prev, good, color, rows, title) => {
      const b = el('button', 'hc'); b.type = 'button'; b.style.setProperty('--tc', color); b.onclick = () => FF.openList(title + ' · ' + label, rows);
      b.append(el('span', 'k', k), el('span', 'v', money(v)));
      if (pp && prev) { const c = change(v, prev, good); const s = el('span', 'd ' + c.cls, c.pctTxt); s.title = 'vs ' + FF.periodLabel(pp) + ' (' + short(prev) + ')'; b.append(s); }
      else if (pp) b.append(el('span', 'd', '–'));
      return b;
    };
    grid.append(cell('Income', I, pI, true, kindColor.inc, inc, 'Income'), cell('Spent', E, pE, false, kindColor.exp, exp, 'Expenditure'), cell('Saved', S, pS, true, kindColor.sav, sav, 'Savings & deposits'));
    hero.append(grid);
    if (pp) hero.append(el('p', 'hfoot', '▲▼ compared with ' + FF.periodLabel(pp)));
    m.append(hero);
    const c1 = card('Month by month', 'Tap a bar for its value, again for its entries.'); const h1 = host(); c1.append(h1); m.append(c1);
    const months = FF.trendMonths(); const allE = FF.rows('exp'), allS = FF.rows('sav'), allI = FF.rows('income');
    const by = (rows) => { const o = {}; rows.forEach((r) => { o[r.ym] = (o[r.ym] || 0) + r.amount; }); return o; };
    const mI = by(allI), mE = by(allE), mS = by(allS);
    requestAnimationFrame(() => C.bars(h1, { H: innerWidth < 600 ? 170 : 210, months, series: ['Income', 'Expenditure', 'Savings & deposits'], grouped: true, sel: trendSel(), val: (mm, s) => (s === 'Income' ? mI : s === 'Expenditure' ? mE : mS)[mm] || 0, color: (s) => (s === 'Income' ? kindColor.inc : s === 'Expenditure' ? kindColor.exp : kindColor.sav), onOpen: (mm, s) => FF.openList(s + ' · ' + FF.monLabel(mm), (s === 'Income' ? allI : s === 'Expenditure' ? allE : allS).filter((r) => r.ym === mm)) }));
    const c2 = card('Where the money went', FF.periodLabel() + ' · top categories'); const h2 = host(); c2.append(h2); m.append(c2);
    const tot = E || 1; C.hbars(h2, FF.groupSum(exp, (r) => r.category).slice(0, 6).map((g) => ({ label: g.key, value: g.value, note: pct(g.value / tot * 100), color: FF.color('cat', g.key), onOpen: () => FF.openList(g.key + ' · ' + FF.periodLabel(), g.rows) })), 'No expenditure in ' + FF.periodLabel());
    const more = el('button', 'link', 'All categories ›'); more.onclick = () => FF.go('categories'); c2.append(more);
    const c3 = card('Latest entries'); const all = inc.concat(exp, sav).sort(FF.byNewest).slice(0, 6); c3.append(FF.entryList(all, false)); const al = el('button', 'link', 'All entries ›'); al.onclick = () => FF.go('entries'); c3.append(al); m.append(c3);
  };

  /* ---------------------------------------------------------------- SPEND */
  V.spend = (m) => {
    const exp = FF.rows('exp', true); const E = FF.sum(exp, 'amount');
    const ts = el('div', 'tiles'); ts.append(tile('Total expenditure', money(E), { big: true, color: 'var(--fg)', d: FF.periodLabel() + ' · ' + exp.length + ' entries', onOpen: () => FF.openList('Expenditure · ' + FF.periodLabel(), exp) }));
    FF.groupSum(exp, (r) => r.paidBy).forEach((g) => ts.append(tile('Paid by ' + g.key, money(g.value), { color: FF.color('payer', g.key), d: pct(g.value / (E || 1) * 100) + ' of spending', onOpen: () => FF.openList('Paid by ' + g.key + ' · ' + FF.periodLabel(), g.rows) })));
    m.append(ts);
    const all = FF.rows('exp'); const months = FF.trendMonths(); const payers = FF.groupSum(all.filter((r) => months.includes(r.ym)), (r) => r.paidBy).map((g) => g.key);
    const c1 = card('Expenditure each month, by who paid'); const h1 = host(); c1.append(h1); m.append(c1);
    const cell = {}; all.forEach((r) => { const k = r.ym + '|' + r.paidBy; cell[k] = (cell[k] || 0) + r.amount; });
    requestAnimationFrame(() => C.bars(h1, { months, series: payers, sel: trendSel(), val: (mm, s) => cell[mm + '|' + s] || 0, color: (s) => FF.color('payer', s), onOpen: (mm, s) => FF.openList('Paid by ' + s + ' · ' + FF.monLabel(mm), all.filter((r) => r.ym === mm && r.paidBy === s)) }));
    const c2 = card('Everything spent', FF.periodLabel() + '. Each box is a sub-group, grouped by category.'); const h2 = host(); c2.append(h2); m.append(c2);
    const groups = FF.groupSum(exp, (r) => r.category).map((g) => ({ name: g.key, color: FF.color('cat', g.key), rows: g.rows, children: FF.groupSum(g.rows, (r) => r.subgroup).map((s) => ({ name: s.key, value: s.value, onOpen: () => FF.openList(g.key + ' › ' + s.key, s.rows) })) }));
    if (groups.length) requestAnimationFrame(() => C.treemap(h2, groups, (g) => FF.openList(g.name + ' · ' + FF.periodLabel(), g.rows))); else h2.append(el('div', 'empty', 'No expenditure in ' + FF.periodLabel()));
    const c3 = card('Break it down', 'Pick any column of the Log to rank by'); m.append(c3);
    breakdown(c3, exp, [['shop', 'Shop'], ['item', 'Item'], ['subgroup', 'Sub-group'], ['mode', 'Payment mode'], ['paidFrom', 'Paid from'], ['shopType', 'Shop type'], ['forWhom', 'For whom'], ['type', 'Type'], ['paidBy', 'Paid by']], null, 'Spent');
    const c4 = card("Each person's spending mix", FF.periodLabel()); const h4 = el('div', 'donuts'); c4.append(h4); m.append(c4);
    FF.groupSum(exp, (r) => r.paidBy).forEach((p) => C.donut(h4, { title: p.key, total: p.value, slices: FF.groupSum(p.rows, (r) => r.category).map((g) => ({ label: g.key, value: g.value, color: FF.color('cat', g.key), onOpen: () => FF.openList(p.key + ' · ' + g.key, g.rows) })) }));
    if (!exp.length) h4.append(el('div', 'empty', 'Nothing here'));
    const c5 = card('Day by day', 'Darker days had more expenditure. Tap a day.'); const h5 = host(); c5.append(h5); m.append(c5);
    const byDay = {}; exp.forEach((r) => { byDay[r.date] = (byDay[r.date] || 0) + r.amount; });
    const p = FF.F.period; const calMonths = p.mode === 'month' ? [p.year + '-' + p.month] : FF.trendMonths();
    requestAnimationFrame(() => C.calendar(h5, byDay, calMonths, (iso) => FF.openList('Spent on ' + FF.dayLabel(iso), exp.filter((r) => r.date === iso))));
  };

  /* ---------------------------------------------------------------- CATEGORIES */
  FF.openTree = FF.openTree || new Set();
  V.categories = (m) => {
    const exp = FF.rows('exp', true); const E = FF.sum(exp, 'amount') || 1;
    const c1 = card('Detailed breakdown', FF.periodLabel() + '. Tap a row to open its sub-groups and items; tap an item for its entries.'); const tree = el('div', 'hb tree'); c1.append(tree); m.append(c1);
    const draw = () => {
      tree.replaceChildren(); const cats = FF.groupSum(exp, (r) => r.category); const max = cats[0] ? cats[0].value : 1;
      if (!cats.length) { tree.append(el('div', 'empty', 'No expenditure in ' + FF.periodLabel())); return; }
      const row = (lvl, label, g, of, color, key, onOpen) => { const open = FF.openTree.has(key); const it = { label: (key ? (open ? '▾ ' : '▸ ') : '· ') + label, value: g.value, note: pct(g.value / of * 100) + ' · ' + g.n, color, max: lvl ? of : max }; const h = el('div'); C.hbars(h, [Object.assign(it, { cls: 'lvl' + lvl, onOpen: key ? () => { if (open) FF.openTree.delete(key); else FF.openTree.add(key); draw(); } : onOpen })]); tree.append(h.firstChild.firstChild); if (key) { const b = el('button', 'link', 'entries ›'); b.style.cssText = 'font-size:12px;align-self:flex-end;margin:-4px 6px 2px'; b.onclick = onOpen; tree.append(b); } };
      cats.forEach((c) => {
        const col = FF.color('cat', c.key), ck = 'c|' + c.key;
        row(0, c.key, c, E, col, ck, () => FF.openList(c.key + ' · ' + FF.periodLabel(), c.rows));
        if (!FF.openTree.has(ck)) return;
        FF.groupSum(c.rows, (r) => r.subgroup).forEach((s) => {
          const sk = 's|' + c.key + '|' + s.key; row(1, s.key, s, c.value, col, sk, () => FF.openList(c.key + ' › ' + s.key, s.rows));
          if (!FF.openTree.has(sk)) return;
          FF.groupSum(s.rows, (r) => r.item).forEach((i) => row(2, i.key, i, s.value, col, null, () => FF.openList(c.key + ' › ' + s.key + ' › ' + i.key, i.rows)));
        });
      });
    };
    draw();
    const all = FF.rows('exp'); const months = FF.trendMonths(); const cats = FF.groupSum(all.filter((r) => months.includes(r.ym)), (r) => r.category).map((g) => g.key);
    const c2 = card('How one category moves', 'Bars: spent each month. Line: its share of that month’s expenditure.'); const sel = el('select', 'sel inline'); cats.forEach((c) => sel.append(new Option(c, c))); if (FF._trendCat && cats.includes(FF._trendCat)) sel.value = FF._trendCat; c2.head.append(sel); const h2 = host(); c2.append(h2); m.append(c2);
    const drawT = () => { const cat = sel.value; FF._trendCat = cat; if (!cat) { h2.replaceChildren(el('div', 'empty', 'Nothing here')); return; } const tot = {}, one = {}; all.forEach((r) => { tot[r.ym] = (tot[r.ym] || 0) + r.amount; if (r.category === cat) one[r.ym] = (one[r.ym] || 0) + r.amount; }); C.bars(h2, { months, series: [cat], sel: trendSel(), val: (mm) => one[mm] || 0, color: () => FF.color('cat', cat), line: { label: '% of month', val: (mm) => (tot[mm] ? Math.round((one[mm] || 0) / tot[mm] * 1000) / 10 : 0), fmt: (v) => v + '%', color: 'var(--fg)' }, onOpen: (mm) => FF.openList(cat + ' · ' + FF.monLabel(mm), all.filter((r) => r.ym === mm && r.category === cat)) }); };
    sel.onchange = drawT; requestAnimationFrame(drawT);
  };

  /* ---------------------------------------------------------------- INCOME */
  V.income = (m) => {
    const inc = FF.rows('income', true); const I = FF.sum(inc, 'amount');
    const ts = el('div', 'tiles'); ts.append(tile('Total income', money(I), { big: true, color: 'var(--fg)', d: FF.periodLabel(), onOpen: () => FF.openList('Income · ' + FF.periodLabel(), inc) }));
    FF.groupSum(inc, (r) => r.earner).forEach((g) => ts.append(tile(g.key, money(g.value), { color: FF.color('earner', g.key), d: pct(g.value / (I || 1) * 100) + ' of income', onOpen: () => FF.openList(g.key + ' · income', g.rows) })));
    m.append(ts);
    const all = FF.rows('income'); const months = FF.trendMonths(); const earners = FF.groupSum(all, (r) => r.earner).map((g) => g.key);
    const cell = {}; all.forEach((r) => { const k = r.ym + '|' + r.earner; cell[k] = (cell[k] || 0) + r.amount; });
    const c1 = card('Combined income each month'); const h1 = host(); c1.append(h1); m.append(c1);
    requestAnimationFrame(() => C.bars(h1, { months, series: earners, sel: trendSel(), val: (mm, s) => cell[mm + '|' + s] || 0, color: (s) => FF.color('earner', s), onOpen: (mm, s) => FF.openList(s + ' · ' + FF.monLabel(mm), all.filter((r) => r.ym === mm && r.earner === s)) }));
    const c2 = card('Where the income came from', FF.periodLabel()); m.append(c2);
    breakdown(c2, inc, [['from', 'Received from'], ['source', 'Income source'], ['creditedTo', 'Credited to'], ['earner', 'Earner']], 'src', 'Income');
    const c3 = card("Each earner's income mix", FF.periodLabel()); const h3 = el('div', 'donuts'); c3.append(h3); m.append(c3);
    FF.groupSum(inc, (r) => r.earner).forEach((p) => C.donut(h3, { title: p.key, total: p.value, slices: FF.groupSum(p.rows, (r) => r.from).map((g) => ({ label: g.key, value: g.value, color: FF.color('src', g.key), onOpen: () => FF.openList(p.key + ' · ' + g.key, g.rows) })) }));
    if (!inc.length) h3.append(el('div', 'empty', 'No income in ' + FF.periodLabel()));
    m.append(el('p', 'lead', 'Money from or for Ilakkiya Appa or Ilakkiya Amma is external debt, not income, so it is left out here, as on the dashboard.'));
  };

  /* ---------------------------------------------------------------- SAVINGS */
  V.savings = (m) => {
    const sav = FF.rows('sav', true); const S = FF.sum(sav, 'amount');
    const ts = el('div', 'tiles'); ts.append(tile('Total saved & deposited', money(S), { big: true, color: 'var(--fg)', d: FF.periodLabel(), onOpen: () => FF.openList('Savings & deposits · ' + FF.periodLabel(), sav) }));
    FF.groupSum(sav, (r) => r.dest).forEach((g) => ts.append(tile(g.key, money(g.value), { color: 'var(--c2)', d: FF.uniq(g.rows.map((r) => r.type)).join(', ') + ' · ' + g.n, onOpen: () => FF.openList(g.key, g.rows) })));
    m.append(ts);
    const all = FF.rows('sav'); const months = FF.trendMonths(); const cell = {}; all.forEach((r) => { const k = r.ym + '|' + r.type; cell[k] = (cell[k] || 0) + r.amount; });
    const run = {}; let acc = 0; months.forEach((mm) => { acc += (cell[mm + '|Savings'] || 0) + (cell[mm + '|Deposit'] || 0); run[mm] = acc; });
    const c1 = card('Put away each month, and the running total'); const h1 = host(); c1.append(h1); m.append(c1);
    const types = ['Savings', 'Deposit'].filter((t) => all.some((r) => r.type === t));
    requestAnimationFrame(() => C.bars(h1, { months, series: types, sel: trendSel(), val: (mm, s) => cell[mm + '|' + s] || 0, color: (s) => (s === 'Savings' ? 'var(--c2)' : 'var(--c5)'), line: { label: 'Saved so far', val: (mm) => run[mm], color: 'var(--fg)', fmt: short }, onOpen: (mm, s) => FF.openList(s + ' · ' + FF.monLabel(mm), all.filter((r) => r.ym === mm && r.type === s)) }));
    const c2 = card('Where it went', FF.periodLabel()); m.append(c2);
    breakdown(c2, sav, [['dest', 'Shop or account'], ['item', 'Item'], ['type', 'Type'], ['paidBy', 'Paid by'], ['paidFrom', 'Paid from'], ['forWhom', 'For whom']], null, 'Saved');
  };

  /* ---------------------------------------------------------------- PEOPLE */
  V.people = (m) => {
    const exp = FF.rows('exp', true);
    const c1 = card('Paid by × for whom', FF.periodLabel() + '. Darker cells hold more. Tap a cell for its entries.'); const h1 = host(); c1.append(h1); m.append(c1);
    C.matrix(h1, exp, (p, w) => FF.openList((p || 'Everyone') + ' paid' + (w ? ' for ' + w : ''), exp.filter((r) => (!p || r.paidBy === p) && (!w || r.forWhom === w))));
    const payers = FF.groupSum(exp, (r) => r.paidBy).map((g) => g.key);
    const c2 = card("One person's spending"); const sel = el('select', 'sel inline'); payers.forEach((p) => sel.append(new Option(p, p))); if (payers.includes(FF.cfg.me)) sel.value = FF.cfg.me; c2.head.append(sel); const a = host(), b = host(); c2.append(el('div', 'note', 'What they paid for'), a, el('div', 'note', 'Who they paid for'), b); m.append(c2);
    const draw = () => { const p = sel.value; const rows = exp.filter((r) => r.paidBy === p); const tot = FF.sum(rows, 'amount') || 1; C.hbars(a, FF.groupSum(rows, (r) => r.category).map((g) => ({ label: g.key, value: g.value, note: pct(g.value / tot * 100), color: FF.color('cat', g.key), onOpen: () => FF.openList(p + ' · ' + g.key, g.rows) }))); C.hbars(b, FF.groupSum(rows, (r) => r.forWhom).map((g) => ({ label: g.key, value: g.value, note: g.n + ' entries', color: FF.color('payer', g.key), onOpen: () => FF.openList(p + ' paid for ' + g.key, g.rows) }))); };
    sel.onchange = draw; draw();
  };

  /* ---------------------------------------------------------------- DEBTS (Borrow & Lend) */
  const cf = {}; FF.cfmt = (v, c) => { if (v == null || isNaN(v)) return '—'; c = c || 'INR'; const k = c; try { if (!cf[k]) cf[k] = new Intl.NumberFormat(c === 'INR' ? 'en-IN' : 'en-GB', { style: 'currency', currency: c, minimumFractionDigits: 0, maximumFractionDigits: 2 }); return cf[k].format(v); } catch (e) { return c + ' ' + v; } };
  const multi = (rows, field) => { const g = {}; rows.forEach((r) => { g[r.currency] = (g[r.currency] || 0) + (r[field] || 0); }); const ks = Object.keys(g).filter((k) => Math.abs(g[k]) > 0.004).sort((a, b) => (a === 'INR' ? -1 : b === 'INR' ? 1 : a.localeCompare(b))); return ks.length ? ks.map((k) => FF.cfmt(Math.round(g[k] * 100) / 100, k)).join(' + ') : FF.cfmt(0, 'INR'); };
  V.debts = (m) => {
    const bl = FF.D.bl; m.append(el('p', 'lead', 'From the Borrow & Lend tab. Balances are all time. Direct debt is borrowed for one’s own use; indirect debt is borrowed to lend on to friends. Rupees and pounds are never added together.'));
    if (!bl.length) { m.append(el('div', 'empty', 'No rows in the Borrow & Lend tab yet')); return; }
    const owes = bl.filter((r) => r.dir === 'owes'), owed = bl.filter((r) => r.dir === 'owed');
    const ts = el('div', 'tiles');
    ts.append(tile('Family direct debt', multi(owes.filter((r) => r.forClass === 'Own use'), 'effect'), { wrap: true, color: 'var(--direct)', onOpen: () => FF.openBL('Family direct debt', owes.filter((r) => r.forClass === 'Own use')) }));
    ts.append(tile('Lent out to friends', multi(owed, 'effect'), { wrap: true, color: 'var(--lent)', onOpen: () => FF.openBL('Lent to friends', owed) }));
    FF.uniq(bl.map((r) => r.owner)).filter((o) => o !== '(not set)').forEach((o) => {
      const d = owes.filter((r) => r.owner === o && r.forClass === 'Own use'), i = owes.filter((r) => r.owner === o && r.forClass === 'For others'), w = owed.filter((r) => r.owner === o);
      ts.append(tile(o + '’s direct debt', multi(d, 'effect'), { wrap: true, color: 'var(--direct)', onOpen: () => FF.openBL(o + '’s direct debt', d) }));
      if (i.length) ts.append(tile(o + '’s indirect debt', multi(i, 'effect'), { wrap: true, color: 'var(--indirect)', onOpen: () => FF.openBL(o + '’s indirect debt', i) }));
      const net = w.map((r) => ({ currency: r.currency, v: r.effect || 0 })).concat(d.concat(i).map((r) => ({ currency: r.currency, v: -(r.effect || 0) })));
      ts.append(tile(o + '’s net position', multi(net, 'v'), { wrap: true, color: 'var(--accent)', d: 'Owed to ' + o + ' minus what ' + o + ' owes', onOpen: () => FF.openBL(o + ' · every row', bl.filter((r) => r.owner === o)) }));
    });
    m.append(ts);
    const c1 = card('Debt by person', 'Who the family owes, loan by loan. Tap a lender.'); const h1 = host(); c1.append(h1); m.append(c1);
    const people = FF.groupSum(owes, (r) => r.owner + ' → ' + r.person, (r) => (r.currency === 'INR' ? r.effect || 0 : 0));
    C.hbars(h1, people.filter((g) => Math.abs(multiNum(g.rows)) > 0.004 || g.rows.length).map((g) => ({ label: g.key, value: g.value, note: multi(g.rows.filter((r) => r.currency !== 'INR'), 'effect').replace(/^₹0$/, ''), color: g.rows.some((r) => r.forClass === 'Own use') ? 'var(--direct)' : 'var(--indirect)', onOpen: () => FF.openLoans(g.key, g.rows) })), 'No debt recorded');
    const c2 = card('Lent to whom', 'Money out with friends right now. Tap a friend.'); const h2 = host(); c2.append(h2); m.append(c2);
    C.hbars(h2, FF.groupSum(owed, (r) => r.person, (r) => (r.currency === 'INR' ? r.effect || 0 : 0)).map((g) => ({ label: g.key, value: g.value, note: 'funded by ' + FF.uniq(g.rows.map((r) => r.fundedByEff)).join(', '), color: 'var(--lent)', onOpen: () => FF.openLoans('Lent to ' + g.key, g.rows) })), 'No lending recorded');
    const ind = owes.filter((r) => r.forClass === 'For others');
    if (ind.length) { const c3 = card('Borrowed to lend on', 'Indirect debt, by who it was for'); const h3 = host(); c3.append(h3); m.append(c3); C.hbars(h3, FF.groupSum(ind, (r) => r.borrowedForEff, (r) => (r.currency === 'INR' ? r.effect || 0 : 0)).map((g) => ({ label: g.key, value: g.value, color: 'var(--indirect)', onOpen: () => FF.openLoans('Borrowed for ' + g.key, g.rows) }))); }
  };
  const multiNum = (rows) => rows.reduce((t, r) => t + (r.effect || 0), 0);
  FF.openLoans = (title, rows) => FF.openSheet(title, (b) => {
    b.append(el('div', 'lead', 'Outstanding: ' + multi(rows, 'effect')));
    const loans = FF.groupSum(rows, (r) => r.loanName + '|' + r.currency, (r) => r.effect || 0);
    loans.forEach((l) => { const [name, cur] = l.key.split('|'); const t = tile(name, FF.cfmt(l.value, cur), { color: l.rows[0].forClass === 'For others' ? 'var(--indirect)' : l.rows[0].dir === 'owed' ? 'var(--lent)' : 'var(--direct)', d: 'Added ' + FF.cfmt(FF.sum(l.rows.filter((r) => r.effect > 0), 'effect'), cur) + ' · repaid ' + FF.cfmt(-FF.sum(l.rows.filter((r) => r.effect < 0), 'effect'), cur) + ' · ' + l.n + ' rows', onOpen: () => FF.openBL(name, l.rows) }); b.append(t); });
  }, true);
  FF.openBL = (title, rows) => FF.openSheet(title, (b) => {
    b.append(el('div', 'lead', rows.length + ' rows · outstanding ' + multi(rows, 'effect')));
    const list = el('div', 'card list'); rows.slice().sort((a, c) => a.row - c.row).forEach((r) => { const e = el('button', 'ent'); e.type = 'button'; const ic = el('span', 'ic', r.effect < 0 ? '↩' : '→'); ic.style.background = r.effect < 0 ? 'var(--ok)' : r.dir === 'owed' ? 'var(--lent)' : 'var(--direct)'; const amt = el('span', 'amt', (r.effect > 0 ? '+' : r.effect < 0 ? '−' : '') + FF.cfmt(Math.abs(r.effect || 0), r.currency)); e.append(ic, el('span', 'a', r.type + ' · ' + r.person), amt, el('span', 'b', r.id + ' · ' + FF.dayLabel(r.date) + ' · ' + r.loanName + (r.purpose ? ' · ' + r.purpose : '')), el('span', 'sub', 'bal ' + FF.cfmt(r.runBal, r.currency))); e.onclick = () => FF.openDetail(r); list.append(e); });
    b.append(list);
  }, true);

  /* ---------------------------------------------------------------- ENTRIES */
  FF.byNewest = (a, b) => (b.date < a.date ? -1 : b.date > a.date ? 1 : (b.row || 1e9) - (a.row || 1e9));
  V.entries = (m) => {
    const exp = FF.rows('exp', true), sav = FF.rows('sav', true), inc = FF.rows('income', true);
    const seg = el('div', 'seg full'); const kinds = [['all', 'All'], ['exp', 'Spend'], ['sav', 'Savings'], ['inc', 'Income']]; FF._ek = FF._ek || 'all';
    kinds.forEach(([k, l]) => { const b = el('button', '', l); b.setAttribute('aria-pressed', String(FF._ek === k)); b.onclick = () => { FF._ek = k; FF.render(); }; seg.append(b); });
    m.append(seg);
    const rows = (FF._ek === 'all' ? inc.concat(exp, sav) : FF._ek === 'exp' ? exp : FF._ek === 'sav' ? sav : inc).sort(FF.byNewest);
    const s = el('div', 'row'); s.append(el('div', 'lead', rows.length + ' entries · ' + FF.periodLabel())); const dl = el('button', 'chip small', '⬇ CSV'); dl.onclick = () => FF.downloadCSV(rows); s.append(dl); m.append(s);
    const sums = el('div', 'tiles'); sums.append(tile('Income', money(FF.sum(rows.filter((r) => r.kind === 'inc'), 'amount')), { color: kindColor.inc }), tile('Spent', money(FF.sum(rows.filter((r) => r.kind === 'exp'), 'amount')), { color: kindColor.exp }), tile('Saved', money(FF.sum(rows.filter((r) => r.kind === 'sav'), 'amount')), { color: kindColor.sav })); m.append(sums);
    const c = el('section', 'card'); c.append(FF.entryList(rows, true)); m.append(c);
  };
  FF.entryList = (rows, byDay, limit) => {
    const wrap = el('div', 'list'); const max = limit || 400; let last = null;
    if (!rows.length) { wrap.append(el('div', 'empty', 'No entries match')); return wrap; }
    const dayTot = {}; if (byDay) rows.forEach((r) => { if (r.kind === 'exp') dayTot[r.date] = (dayTot[r.date] || 0) + r.amount; });
    rows.slice(0, max).forEach((r) => {
      if (byDay && r.date !== last) { last = r.date; const h = el('div', 'day-h'); h.append(el('span', '', FF.dayLabel(r.date)), el('span', '', dayTot[r.date] ? 'spent ' + money(dayTot[r.date]) : '')); wrap.append(h); }
      wrap.append(FF.entryRow(r));
    });
    if (rows.length > max) wrap.append(el('div', 'empty', 'Showing the newest ' + max + ' of ' + rows.length + '. Narrow with Filters, or download the CSV.'));
    return wrap;
  };
  FF.entryRow = (r) => {
    const e = el('button', 'ent'); e.type = 'button'; const inc = r.kind === 'inc';
    const label = inc ? (r.from) : (r.item !== '(none)' ? r.item : r.subgroup); const ic = el('span', 'ic', (inc ? r.earner : r.category).slice(0, 1)); ic.style.background = inc ? FF.color('earner', r.earner) : r.kind === 'sav' ? 'var(--c2)' : FF.color('cat', r.category);
    const a = el('span', 'a', label); if (r.pending) a.append(el('span', 'pending', 'not sent'));
    const sub = inc ? [r.earner, r.source, r.creditedTo] : [r.kind === 'sav' ? r.type : r.category, r.shop, r.paidBy + (r.forWhom && r.forWhom !== 'Family' && r.forWhom !== '(blank)' ? ' for ' + r.forWhom : ''), r.mode];
    e.append(ic, a, el('span', 'amt' + (inc ? ' in' : ''), (inc ? '+' : '') + money(r.amount)), el('span', 'b', sub.filter(Boolean).join(' · ')), el('span', 'sub', FF.dayLabel(r.date).replace(/ \d{4}$/, '')));
    e.onclick = () => FF.openDetail(r); return e;
  };
  FF.downloadCSV = (rows) => {
    const cols = ['date', 'kind', 'type', 'category', 'subgroup', 'item', 'qty', 'unit', 'amount', 'shop', 'shopType', 'forWhom', 'paidBy', 'mode', 'paidFrom', 'earner', 'source', 'receivedFrom', 'creditedTo', 'notes', 'row'];
    const q = (v) => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const csv = '﻿' + cols.join(',') + '\n' + rows.map((r) => cols.map((c) => q(r[c])).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'family-finances-' + FF.todayIso() + '.csv'; a.click();
  };

  /* ---------------------------------------------------------------- MORE */
  V.more = (m) => {
    const items = [['categories', 'Categories & trends', 'Category → sub-group → item', '<path d="M3 20h18"/><path d="M6 16V9"/><path d="M11 16V5"/><path d="M16 16v-4"/>'], ['savings', 'Savings & deposits', 'Monthly and running total', '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M3 11h18"/><path d="M8 4h8"/>'], ['people', 'Who spent, for whom', 'Paid by × for whom', '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/>'], ['debts', 'Borrowing & lending', 'Debts, loans and friends', '<path d="M4 8h13"/><path d="m13 4 4 4-4 4"/><path d="M20 16H7"/><path d="m11 12-4 4 4 4"/>'], ['entries', 'All entries', 'Search, filter, export', '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>'], ['settings', 'Settings & backup', 'Sheet link, voice, e-mail backup', '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>']];
    const g = el('div', 'menu');
    items.forEach(([k, t, s, ic]) => { const b = el('button'); b.type = 'button'; b.innerHTML = '<svg viewBox="0 0 24 24">' + ic + '</svg>'; b.append(document.createTextNode(t), el('span', '', s)); b.onclick = () => (k === 'settings' ? FF.openSettings() : FF.go(k)); g.append(b); });
    m.append(g);
  };

  /* ---------------------------------------------------------------- drill-down sheets */
  FF.openList = (title, rows) => FF.openSheet(title, (b) => {
    rows = rows.slice().sort(FF.byNewest);
    const tot = FF.sum(rows, 'amount'); b.append(el('div', 'lead', rows.length + (rows.length === 1 ? ' entry' : ' entries') + ' · ' + money(tot)));
    const c = el('div', 'card'); c.append(FF.entryList(rows, true, 300)); b.append(c);
  }, !!FF._sheetOpen);
  FF.openDetail = (r) => FF.openSheet(r.src === 'bl' ? r.id : r.src === 'income' ? 'Income entry' : (r.kind === 'sav' ? 'Savings entry' : 'Expense entry'), (b) => {
    const dl = el('dl', 'kv card'); const add = (k, v) => { if (v == null || v === '' || v === '(blank)' || v === '(none)') return; dl.append(el('dt', '', k), el('dd', '', String(v))); };
    if (r.src === 'bl') { add('Date', FF.dayLabel(r.date)); add('Type', r.type); add('Side', r.side); add('Person', r.person); add('Relationship', r.rel); add('Loan', r.loanName + ' (' + r.loanKey + ')'); add('Purpose', r.purpose); add('Amount', FF.cfmt(r.amount, r.currency)); add('Balance effect', FF.cfmt(r.effect, r.currency)); add('Loan balance after', FF.cfmt(r.runBal, r.currency)); add('Funded by', r.fundedByEff); add('Borrowed for', r.dir === 'owes' ? r.borrowedForEff : ''); add('Linked loan', r.linked); add('Sent from', r.from); add('Sent to', r.to); add('Mode', r.mode); add('Notes', r.notes); add('Sheet row', r.row); b.append(dl); return; }
    add('Amount', money(r.amount)); add('Date', FF.dayLabel(r.date));
    if (r.src === 'income') { add('Earner', r.earner); add('Source', r.source); add('Received from', r.receivedFrom); add('Credited to', r.creditedTo); }
    else { add('Type', r.type); add('Category', r.category); add('Sub-group', r.subgroup); add('Item', r.item); add('Qty', [r.qty, r.unit].filter(Boolean).join(' ')); add('Shop', r.shop); add('Shop type', r.shopType); add('For whom', r.forWhom); add('Paid by', r.paidBy); add('Payment mode', r.mode); add('Paid from', r.paidFrom); add('Bill ID', r.billId); }
    add('Notes', r.notes); add('Sheet row', r.row || 'not sent yet');
    b.append(dl);
    const btns = el('div', 'btns'); const ed = el('button', 'btn sec', 'Edit'); ed.onclick = () => FF.openEditor(r); const del = el('button', 'btn danger', 'Delete');
    let armed = false; del.onclick = async () => {
      if (!armed) { armed = true; del.textContent = 'Tap again to delete'; setTimeout(() => { armed = false; del.textContent = 'Delete'; }, 3000); return; }
      del.disabled = true;
      try { if (r.pending) { FF.outbox = FF.outbox.filter((o) => o.id !== r.pending); FF.saveOutbox(); } else await FF.api('delete', { tab: r.src === 'income' ? 'Income' : 'Log', row: r.row, expect: r.raw.slice(0, 8) }); FF.toast('Deleted'); FF.closeSheet(); await FF.refresh(true); } catch (e) { if (FF.staleRow(e)) return; FF.toast(e.message, 5000); del.disabled = false; }
    };
    btns.append(ed, del); b.append(btns);
  }, true);

  /* ---------------------------------------------------------------- period + filters */
  FF.openPeriod = () => FF.openSheet('Period', (b) => {
    const p = Object.assign({}, FF.F.period); const ty = String(new Date().getFullYear()), tm = String(new Date().getMonth() + 1).padStart(2, '0');
    const set = (np) => { FF.F.period = np; FF.saveF(); FF.closeSheet(); FF.render(); };
    const quick = el('div', 'tiles');
    const lm = new Date(+ty, +tm - 2, 1);
    [['This month', { mode: 'month', year: ty, month: tm }], ['Last month', { mode: 'month', year: String(lm.getFullYear()), month: String(lm.getMonth() + 1).padStart(2, '0') }], ['This year', { mode: 'year', year: ty }], ['Last year', { mode: 'year', year: String(+ty - 1) }], ['Last 30 days', { mode: 'range', from: FF.iso(new Date(Date.now() - 29 * 864e5)), to: FF.todayIso() }], ['All time', { mode: 'all' }]].forEach(([l, np]) => { const t = tile(l, '', { onOpen: () => set(np) }); t.querySelector('.v').remove(); t.querySelector('.k').style.cssText = 'font-size:15px;color:var(--fg);font-weight:600'; quick.append(t); });
    b.append(quick);
    const c = el('div', 'card'); c.append(el('h3', '', 'Pick a month or year'));
    const years = FF.D ? FF.D.years : [ty]; const ys = el('select', 'sel'); years.forEach((y) => ys.append(new Option(y, y))); ys.value = p.year || ty;
    const ms = el('select', 'sel'); ms.append(new Option('Whole year', 'all')); FF.ML.forEach((n, i) => ms.append(new Option(n, String(i + 1).padStart(2, '0')))); ms.value = p.mode === 'month' ? p.month : 'all';
    const g = el('div', 'fgrid'); g.style.marginTop = '10px'; g.append(ms, ys); c.append(g);
    const go = el('button', 'btn', 'Show'); go.style.marginTop = '10px'; go.onclick = () => set(ms.value === 'all' ? { mode: 'year', year: ys.value } : { mode: 'month', year: ys.value, month: ms.value }); c.append(go); b.append(c);
    const c2 = el('div', 'card'); c2.append(el('h3', '', 'Or any date range'));
    const f = Object.assign(el('input', 'inp'), { type: 'date', value: p.from || FF.iso(new Date(+ty, 0, 1)) }), t = Object.assign(el('input', 'inp'), { type: 'date', value: p.to || FF.todayIso() });
    const g2 = el('div', 'fgrid'); g2.style.marginTop = '10px'; g2.append(f, t); c2.append(g2);
    const go2 = el('button', 'btn', 'Show range'); go2.style.marginTop = '10px'; go2.onclick = () => set({ mode: 'range', from: f.value, to: t.value }); c2.append(go2); b.append(c2);
  });
  FF.openFilters = () => FF.openSheet('Filters', (b) => {
    const top = el('div', 'fgrid');
    const q = Object.assign(el('input', 'inp wide'), { type: 'search', placeholder: 'Search items, shops, notes…', value: FF.F.q || '' }); q.className = 'inp wide'; q.oninput = () => { FF.F.q = q.value; FF.saveF(); counts(); };
    const lo = Object.assign(el('input', 'inp'), { type: 'number', inputMode: 'decimal', placeholder: 'Min ₹', value: FF.F.min || '' }); lo.oninput = () => { FF.F.min = lo.value; FF.saveF(); counts(); };
    const hi = Object.assign(el('input', 'inp'), { type: 'number', inputMode: 'decimal', placeholder: 'Max ₹', value: FF.F.max || '' }); hi.oninput = () => { FF.F.max = hi.value; FF.saveF(); counts(); };
    const qw = el('div', 'wide'); qw.append(q); top.append(qw, lo, hi); b.append(top);
    const res = el('div', 'banner info'); b.append(res);
    const counts = () => { const e = FF.rows('exp', true), s = FF.rows('sav', true), i = FF.rows('income', true); res.textContent = FF.periodLabel() + ': ' + e.length + ' spends (' + money(FF.sum(e, 'amount')) + ') · ' + s.length + ' savings (' + money(FF.sum(s, 'amount')) + ') · ' + i.length + ' income (' + money(FF.sum(i, 'amount')) + ')'; };
    const group = (title, list) => {
      b.append(el('h3', '', title));
      list.forEach(([k, label]) => {
        const vals = FF.facetValues(k); if (!vals.length) return;
        const f = el('div', 'facet'); const h = el('h4'); h.append(el('span', '', label)); const sel = FF.F.facets[k] || [];
        if (sel.length) { const clr = el('button', 'link', 'clear'); clr.style.fontSize = '12px'; clr.onclick = () => { FF.F.facets[k] = []; FF.saveF(); FF.openFilters(); }; h.append(clr); }
        f.append(h); const chips = el('div', 'chips');
        vals.forEach((v) => { const c = el('button', 'chip small' + (sel.includes(v.key) ? ' on' : '')); c.type = 'button'; c.append(document.createTextNode(v.key + ' '), el('small', '', v.n ? short(v.value) : '·')); c.onclick = () => { const cur = FF.F.facets[k] || []; FF.F.facets[k] = cur.includes(v.key) ? cur.filter((x) => x !== v.key) : cur.concat([v.key]); FF.saveF(); c.classList.toggle('on'); counts(); }; chips.append(c); });
        f.append(chips); b.append(f);
      });
    };
    group('Spending & savings', FF.LOG_FACETS); group('Income', FF.INC_FACETS);
    b.append(el('p', 'note', 'Pick as many values as you like. Values in one row are “any of”; different rows must all match. Spending filters do not hide income and the other way round. Amounts in grey are for ' + FF.periodLabel() + '.'));
    const btns = el('div', 'btns'); const rs = el('button', 'btn sec', 'Reset all'); rs.onclick = () => { FF.F.facets = {}; FF.F.q = ''; FF.F.min = ''; FF.F.max = ''; FF.saveF(); FF.closeSheet(); FF.render(); }; const ok = el('button', 'btn', 'Show results'); ok.onclick = () => { FF.closeSheet(); FF.render(); }; btns.append(rs, ok); b.append(btns);
    counts();
  });
  FF.drawFilterBar = () => {
    document.getElementById('periodBtn').textContent = FF.periodLabel();
    const box = document.getElementById('activeFilters'); box.replaceChildren(); let n = 0;
    const chip = (label, drop) => { const c = el('button', 'chip small on'); c.type = 'button'; c.append(document.createTextNode(label), el('span', 'x', ' ✕')); c.onclick = () => { drop(); FF.saveF(); FF.render(); }; box.append(c); n++; };
    if (FF.F.q) chip('“' + FF.F.q + '”', () => { FF.F.q = ''; });
    if (FF.F.min) chip('≥ ₹' + FF.F.min, () => { FF.F.min = ''; }); if (FF.F.max) chip('≤ ₹' + FF.F.max, () => { FF.F.max = ''; });
    FF.activeFacets().forEach((k) => FF.F.facets[k].forEach((v) => chip(v, () => { FF.F.facets[k] = FF.F.facets[k].filter((x) => x !== v); })));
    const cnt = document.getElementById('filterCount'); cnt.hidden = !n; cnt.textContent = n;
  };
})(window.FF);
