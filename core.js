/* Family finances app · core: helpers, storage, sheet API, parsing, filters */
'use strict';
const FF = window.FF = {};

/* ---------------- helpers ---------------- */
FF.MS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
FF.ML = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const inr0 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
FF.money = (v) => (v == null || isNaN(v)) ? '—' : (Math.abs(v - Math.round(v)) < 0.005 ? inr0.format(Math.round(v)) : inr2.format(v));
FF.short = (v) => { const a = Math.abs(v), s = v < 0 ? '−' : ''; if (a >= 1e7) return s + '₹' + (a / 1e7).toFixed(1).replace(/\.0$/, '') + 'Cr'; if (a >= 1e5) return s + '₹' + (a / 1e5).toFixed(1).replace(/\.0$/, '') + 'L'; if (a >= 1e3) return s + '₹' + (a / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'k'; return s + '₹' + Math.round(a); };
FF.pct = (v) => (v == null || !isFinite(v)) ? '' : (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10) + '%';
FF.el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
FF.svgEl = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); return e; };
FF.iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
FF.todayIso = () => FF.iso(new Date());
FF.sheetDate = (iso) => { const [y, m, d] = iso.split('-'); return d + '-' + FF.MS[+m - 1] + '-' + y; };
FF.dayLabel = (iso) => { if (!iso) return 'Date not known'; const [y, m, d] = iso.split('-'); return (+d) + ' ' + FF.MS[+m - 1] + ' ' + y; };
FF.monLabel = (ym) => FF.MS[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4);
FF.uniq = (a) => [...new Set(a)];
FF.sum = (rows, f) => rows.reduce((t, r) => t + (typeof f === 'function' ? f(r) : r[f] || 0), 0);
FF.groupSum = (rows, keyFn, valFn) => { const m = new Map(); rows.forEach((r) => { const k = keyFn(r); const o = m.get(k) || { key: k, value: 0, n: 0, rows: [] }; o.value += valFn ? valFn(r) : r.amount || 0; o.n++; o.rows.push(r); m.set(k, o); }); return [...m.values()].sort((a, b) => b.value - a.value); };
FF.palette = ['var(--c0)','var(--c1)','var(--c2)','var(--c3)','var(--c4)','var(--c5)','var(--c6)','var(--c7)','var(--c8)','var(--c9)'];
FF.cmap = {};
FF.color = (domain, name) => { const m = FF.cmap[domain] || (FF.cmap[domain] = new Map()); if (!m.has(name)) m.set(name, FF.palette[m.size % FF.palette.length]); return m.get(name); };
FF.toast = (msg, ms) => { const t = document.getElementById('toast'); t.textContent = msg; t.hidden = false; clearTimeout(FF._tt); FF._tt = setTimeout(() => { t.hidden = true; }, ms || 2600); };
const num = (s) => { const t = String(s == null ? '' : s).trim(); if (!t) return null; const n = parseFloat(t.replace(/[^0-9.\-]/g, '')); return isNaN(n) ? null : n; };
const txt = (s) => String(s == null ? '' : s).trim();
const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const toIso = (s) => { const p = txt(s).split('-'); const m = MON[p[1]]; return m && p[2] ? p[2] + '-' + String(m).padStart(2, '0') + '-' + String(p[0]).padStart(2, '0') : ''; };

/* ---------------- local storage ---------------- */
const LS = { get: (k, d) => { try { const v = localStorage.getItem('ff.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem('ff.' + k, JSON.stringify(v)); } catch (e) { FF.toast('Phone storage is full'); } } };
FF.LS = LS;
const guessDevice = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? (/Mobile/.test(u) ? 'Android phone' : 'Android tablet') : 'Computer'; };
FF.cfg = Object.assign({ url: '', key: '', session: '', email: '', name: '', picture: '', owner: false, me: 'Naren', lang: 'en-IN', demo: false, device: '' }, LS.get('cfg', {}));
// The sheet's web-app link can be built into the app (config.js) so new phones only need to sign in.
if (window.FF_CONFIG && FF_CONFIG.scriptUrl && FF_CONFIG.scriptUrl !== FF.cfg.builtUrl) {
  // A new built-in link (e.g. the sheet moved to another Google account): phones on the old link switch over.
  // Sign-ins carry over, because the moved sheet keeps its script and its list of signed-in phones.
  if (!FF.cfg.url || FF.cfg.url === FF.cfg.builtUrl || !FF.cfg.builtUrl) FF.cfg.url = FF_CONFIG.scriptUrl;
  FF.cfg.builtUrl = FF_CONFIG.scriptUrl; LS.set('cfg', FF.cfg);
}
if (!FF.cfg.device) FF.cfg.device = guessDevice();
FF.saveCfg = () => LS.set('cfg', FF.cfg);
FF.outbox = LS.get('outbox', []);
FF.saveOutbox = () => LS.set('outbox', FF.outbox);

/* ---------------- talking to the sheet ---------------- */
FF.connected = () => FF.cfg.demo || !!(FF.cfg.url && (FF.cfg.session || FF.cfg.key));
const OPEN_ACTIONS = ['config', 'login'];
FF.api = async (action, payload) => {
  if (FF.cfg.demo) return FF.demoApi(action, payload || {});
  if (!FF.cfg.url) throw new Error('Not connected to the sheet yet. Open Settings.');
  if (!OPEN_ACTIONS.includes(action) && !FF.cfg.session && !FF.cfg.key) throw new Error('Please sign in with Google in Settings.');
  if (['add', 'update', 'delete'].includes(action)) FF._selfWrite = true;
  const cred = FF.cfg.session ? { session: FF.cfg.session } : { key: FF.cfg.key };
  const res = await fetch(FF.cfg.url, { method: 'POST', body: JSON.stringify(Object.assign({ action, device: FF.cfg.me + ' · ' + FF.cfg.device }, cred, payload || {})), redirect: 'follow' });
  if (!res.ok) throw new Error('The sheet answered ' + res.status);
  const j = await res.json();
  if (!j.ok && j.signin && FF.cfg.session) { FF.cfg.session = ''; FF.cfg.owner = false; FF.saveCfg(); if (FF.signedOut) FF.signedOut(j.error); }
  if (!j.ok) throw new Error(j.error || 'The sheet refused');
  return j;
};

/* ---------------- turning sheet grids into rows (same rules as the dashboard) ---------------- */
FF.parseLog = (grid) => {
  const rows = [];
  for (let i = 1; i < (grid || []).length; i++) {
    const c = grid[i] || []; const date = toIso(c[0]); if (!date) continue;
    const type = txt(c[1]); const sav = type === 'Savings' || type === 'Deposit';
    const r = { src: 'log', row: i + 1, raw: c, date, ym: date.slice(0, 7), year: date.slice(0, 4), type, category: txt(c[2]) || 'Uncategorised', subgroup: txt(c[3]) || '(none)', item: txt(c[4]) || '(none)', qty: txt(c[5]), unit: txt(c[6]), amount: num(c[7]) || 0, shop: txt(c[8]), shopType: txt(c[9]), forWhom: txt(c[10]) || '(blank)', paidBy: txt(c[11]) || '(blank)', mode: txt(c[12]), paidFrom: txt(c[13]), billId: txt(c[14]), notes: txt(c[15]), kind: sav ? 'sav' : 'exp' };
    if (sav) { const raw = r.shop || r.item || '(none)'; r.dest = FF.destRename[raw] || raw; }
    rows.push(r);
  }
  return rows;
};
FF.destRename = { 'India Post (Magizh savings)': 'Paari PPF', 'PPF': 'Paari PPF', 'Via Naren (Srinarendiran)': 'Chennai House Deposit', 'Groww': 'Mutual funds' };
FF.external = /ilakkiya\s*(appa|amma)/i;
FF.parseIncome = (grid) => {
  const rows = [];
  for (let i = 1; i < (grid || []).length; i++) {
    const c = grid[i] || []; const date = toIso(c[0]); if (!date) continue;
    if ([c[1], c[3], c[4]].some((v) => FF.external.test(txt(v)))) continue; // external debt, not income
    rows.push({ src: 'income', row: i + 1, raw: c, date, ym: date.slice(0, 7), year: date.slice(0, 4), earner: txt(c[1]) || '(blank)', source: txt(c[2]), receivedFrom: txt(c[3]), creditedTo: txt(c[4]), amount: num(c[5]) || 0, notes: txt(c[6]), kind: 'inc', from: txt(c[3]) || txt(c[2]) || '(blank)' });
  }
  return rows;
};
FF.parseBL = (grid) => {
  const rows = [];
  for (let i = 1; i < (grid || []).length; i++) {
    const c = grid[i] || []; const id = txt(c[0]); const amount = num(c[9]);
    if (!id && amount == null) continue;
    const date = toIso(c[1]); const type = txt(c[2]), side = txt(c[3]);
    let owner = '', dir = '';
    const m1 = side.match(/^(.+?)\s+owes$/i), m2 = side.match(/^owed\s+to\s+(.+)$/i);
    if (m1) { owner = m1[1].trim(); dir = 'owes'; } else if (m2) { owner = m2[1].trim(); dir = 'owed'; }
    let effect = num(c[11]); if (effect == null && amount != null) effect = /^repaid/i.test(type) ? -amount : amount;
    rows.push({ src: 'bl', row: i + 1, raw: c, id: id || ('row ' + (i + 1)), date, year: date ? date.slice(0, 4) : '', type, side, owner: owner || '(not set)', dir, person: txt(c[4]) || '(not set)', rel: txt(c[5]), loanId: txt(c[6]), loanName: txt(c[7]) || txt(c[6]) || '(no loan name)', purpose: txt(c[8]), amount, currency: (txt(c[10]) || 'INR').toUpperCase(), effect, fundedBy: txt(c[12]), borrowedFor: txt(c[13]), linked: txt(c[14]), from: txt(c[15]), to: txt(c[16]), mode: txt(c[17]), notes: txt(c[18]) });
  }
  // ledger: inherit loan details, running balance, direct / indirect
  const r2 = (v) => Math.round(v * 100) / 100; const main = {};
  rows.forEach((r) => { const k = r.loanId || r.id; const m = main[k] || (main[k] = {}); if ((r.effect || 0) > 0) { if (!m.fundedBy && r.fundedBy) m.fundedBy = r.fundedBy; if (!m.borrowedFor && r.borrowedFor) m.borrowedFor = r.borrowedFor; if (!m.linked && r.linked) m.linked = r.linked; } });
  const run = {};
  return rows.sort((a, b) => a.row - b.row).map((r) => {
    const lk = r.loanId || r.id; const k = lk + '|' + r.currency; run[k] = (run[k] || 0) + (r.effect || 0);
    const m = main[lk] || {}; const fb = r.fundedBy || m.fundedBy || ''; const bf = r.borrowedFor || m.borrowedFor || '';
    const forClass = r.dir === 'owes' ? ((!bf || bf.toLowerCase() === r.owner.toLowerCase()) ? 'Own use' : 'For others') : '';
    return Object.assign(r, { loanKey: lk, fundedByEff: r.dir === 'owed' ? (fb || 'Not recorded') : '', borrowedForEff: r.dir === 'owes' ? (bf || r.owner) : '', forClass, linked: r.linked || m.linked || '', runBal: r2(run[k]) });
  });
};
FF.parseCatalog = (grid) => {
  const items = [];
  (grid || []).slice(1).forEach((c) => { if (txt(c[0])) items.push({ category: txt(c[0]), subgroup: txt(c[1]) || 'Unitemized', item: txt(c[2]) || 'Unitemized', type: txt(c[3]) || 'Spend' }); });
  return items;
};
FF.parseLists = (grid) => {
  const out = {}; const head = (grid || [])[0] || [];
  head.forEach((h, j) => { const k = txt(h); if (!k || /filter|check|^year$|^month$/i.test(k)) return; out[k] = (grid || []).slice(1).map((r) => txt(r[j])).filter((v) => v && v !== 'All'); });
  return out;
};

/* Everything the views need, rebuilt whenever new data arrives */
FF.build = (raw) => {
  const D = { raw };
  D.log = FF.parseLog(raw.log); D.income = FF.parseIncome(raw.income); D.bl = FF.parseBL(raw.bl);
  D.catalog = FF.parseCatalog(raw.categories); D.lists = FF.parseLists(raw.lists);
  // pending (not yet synced) entries show up immediately
  FF.outbox.forEach((o) => {
    if (o.tab === 'Log') { const r = FF.parseLog([[], o.values])[0]; if (r) { r.pending = o.id; r.row = null; D.log.push(r); } }
    if (o.tab === 'Income') { const r = FF.parseIncome([[], o.values])[0]; if (r) { r.pending = o.id; r.row = null; D.income.push(r); } }
    if (o.tab === 'Borrow & Lend') { /* shown after sync */ }
  });
  const L = D.lists, f = (k) => L[k] || [];
  D.people = FF.uniq([].concat(f('Paid by'), f('For whom'), D.log.map((r) => r.paidBy), D.log.map((r) => r.forWhom))).filter((x) => x && x !== '(blank)');
  D.earners = FF.uniq([].concat(f('Earner'), D.income.map((r) => r.earner))).filter((x) => x && x !== '(blank)');
  D.categories = FF.uniq([].concat(f('Category'), D.catalog.map((c) => c.category), D.log.map((r) => r.category)));
  D.types = FF.uniq([].concat(f('Type'), ['Spend', 'Savings', 'EMI', 'Insurance', 'Deposit'], D.log.map((r) => r.type))).filter(Boolean);
  D.modes = FF.uniq([].concat(f('Payment mode'), D.log.map((r) => r.mode))).filter(Boolean);
  D.shopTypes = FF.uniq([].concat(f('Shop type'), D.log.map((r) => r.shopType))).filter(Boolean);
  D.incomeSources = FF.uniq([].concat(f('Income source'), D.income.map((r) => r.source))).filter(Boolean);
  const freq = (vals) => { const m = {}; vals.filter(Boolean).forEach((v) => { m[v] = (m[v] || 0) + 1; }); return Object.keys(m).sort((a, b) => m[b] - m[a]); };
  D.shops = freq(D.log.map((r) => r.shop));
  D.accounts = freq(D.log.map((r) => r.paidFrom).concat(D.income.map((r) => r.creditedTo)));
  D.payers = freq(D.log.map((r) => r.paidBy)).filter((x) => x !== '(blank)');
  D.blPeople = freq(D.bl.map((r) => r.person));
  D.years = FF.uniq(D.log.map((r) => r.year).concat(D.income.map((r) => r.year), [String(new Date().getFullYear())])).sort().reverse();
  FF.D = D;
  // stable colours, biggest first
  const seed = (dom, rows, key) => FF.groupSum(rows, (r) => r[key]).forEach((g) => FF.color(dom, g.key));
  seed('cat', D.log.filter((r) => r.kind === 'exp'), 'category'); seed('payer', D.log.filter((r) => r.kind === 'exp'), 'paidBy'); seed('earner', D.income, 'earner'); seed('src', D.income, 'from');
  return D;
};

/* ---------------- filters ---------------- */
const now = new Date();
FF.F = Object.assign({ period: { mode: 'month', year: String(now.getFullYear()), month: String(now.getMonth() + 1).padStart(2, '0') }, facets: {}, q: '', min: '', max: '' }, LS.get('filters', {}));
FF.saveF = () => LS.set('filters', FF.F);
FF.LOG_FACETS = [['type', 'Type'], ['category', 'Category'], ['subgroup', 'Sub-group'], ['item', 'Item'], ['shop', 'Shop'], ['shopType', 'Shop type'], ['paidBy', 'Paid by'], ['forWhom', 'For whom'], ['mode', 'Payment mode'], ['paidFrom', 'Paid from']];
FF.INC_FACETS = [['earner', 'Earner'], ['source', 'Income source'], ['receivedFrom', 'Received from'], ['creditedTo', 'Credited to']];
FF.activeFacets = () => Object.keys(FF.F.facets).filter((k) => (FF.F.facets[k] || []).length);
FF.periodRange = (p) => {
  p = p || FF.F.period;
  if (p.mode === 'month') { const last = new Date(+p.year, +p.month, 0).getDate(); return [p.year + '-' + p.month + '-01', p.year + '-' + p.month + '-' + String(last).padStart(2, '0')]; }
  if (p.mode === 'year') return [p.year + '-01-01', p.year + '-12-31'];
  if (p.mode === 'range') return [p.from || '0000-01-01', p.to || '9999-12-31'];
  return ['0000-01-01', '9999-12-31'];
};
FF.periodLabel = (p) => {
  p = p || FF.F.period;
  if (p.mode === 'month') return FF.ML[+p.month - 1] + ' ' + p.year;
  if (p.mode === 'year') return 'Year ' + p.year;
  if (p.mode === 'range') return FF.dayLabel(p.from) + ' – ' + FF.dayLabel(p.to);
  return 'All time';
};
FF.prevPeriod = (p) => {
  p = p || FF.F.period;
  if (p.mode === 'month') { const d = new Date(+p.year, +p.month - 2, 1); return { mode: 'month', year: String(d.getFullYear()), month: String(d.getMonth() + 1).padStart(2, '0') }; }
  if (p.mode === 'year') return { mode: 'year', year: String(+p.year - 1) };
  return null;
};
/* months shown on trend charts: the year around the period, or every month on record */
FF.trendMonths = () => {
  const p = FF.F.period; let from, to;
  if (p.mode === 'month' || p.mode === 'year') { from = p.year + '-01'; to = p.year + '-12'; const cur = FF.todayIso().slice(0, 7); if (to > cur && from <= cur) to = cur; }
  else { const all = FF.D.log.map((r) => r.ym).concat(FF.D.income.map((r) => r.ym)).sort(); if (p.mode === 'range') { from = (p.from || all[0] || '').slice(0, 7); to = (p.to || all[all.length - 1] || '').slice(0, 7); } else { from = all[0]; to = all[all.length - 1]; } }
  const out = []; if (!from || !to) return out;
  let [y, m] = from.split('-').map(Number); const [ty, tm] = to.split('-').map(Number);
  while (y < ty || (y === ty && m <= tm)) { out.push(y + '-' + String(m).padStart(2, '0')); m++; if (m > 12) { m = 1; y++; } if (out.length > 240) break; }
  return out;
};
const matchFacets = (r, keys) => keys.every(([k]) => { const sel = FF.F.facets[k]; if (!sel || !sel.length) return true; return sel.includes(r[k]); });
const matchText = (r) => { const q = (FF.F.q || '').trim().toLowerCase(); if (!q) return true; return [r.item, r.category, r.subgroup, r.shop, r.notes, r.paidBy, r.forWhom, r.paidFrom, r.mode, r.earner, r.source, r.receivedFrom, r.creditedTo, r.type].some((v) => v && String(v).toLowerCase().includes(q)); };
const matchAmt = (r) => { const lo = num(FF.F.min), hi = num(FF.F.max); return (lo == null || r.amount >= lo) && (hi == null || r.amount <= hi); };
/* rows after every filter except the period (for trends) and with it (for figures) */
FF.rows = (src, withPeriod) => {
  const D = FF.D; if (!D) return [];
  const list = src === 'income' ? D.income : D.log.filter((r) => src === 'log' || r.kind === src);
  const keys = src === 'income' ? FF.INC_FACETS : FF.LOG_FACETS;
  const [a, b] = FF.periodRange();
  return list.filter((r) => matchFacets(r, keys) && matchText(r) && matchAmt(r) && (!withPeriod || (r.date >= a && r.date <= b)));
};
FF.inPeriod = (rows, p) => { const [a, b] = FF.periodRange(p); return rows.filter((r) => r.date >= a && r.date <= b); };
FF.facetValues = (key) => {
  const D = FF.D; const inc = FF.INC_FACETS.some(([k]) => k === key);
  const base = inc ? D.income : D.log; const [a, b] = FF.periodRange();
  const g = FF.groupSum(base.filter((r) => r.date >= a && r.date <= b), (r) => r[key]);
  const seen = new Set(g.map((x) => x.key));
  base.forEach((r) => { if (r[key] && !seen.has(r[key])) { seen.add(r[key]); g.push({ key: r[key], value: 0, n: 0 }); } });
  return g.filter((x) => x.key !== '' && x.key != null);
};

/* ---------------- demo data (used before the sheet is connected) ---------------- */
FF.demoGrids = () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const cat = [['Groceries & Home Food', 'Vegetables & Greens', 'Vegetables (mixed)', [60, 400], 'Local shop / kadai', 'Petty vendor'], ['Groceries & Home Food', 'Milk & Dairy', 'Milk', [30, 90], 'Local shop / kadai', 'Aavin'], ['Groceries & Home Food', 'Rice & Grains', 'Ponni rice', [600, 1500], 'Supermarket', 'Reliance Smart'], ['Food – Outside & Delivery', 'Online Delivery', 'Food delivery order', [180, 900], 'Food delivery', 'Swiggy'], ['Fuel', 'Petrol', 'Petrol – bike', [200, 600], 'Fuel station', 'Indian Oil'], ['Health & Medical', 'Prescription Medicines', 'Prescription medicine', [120, 1800], 'Pharmacy', 'Apollo Pharmacy'], ['Utilities & Bills', 'Electricity', 'EB bill', [900, 2600], 'Utility / government', 'TNEB'], ['Utilities & Bills', 'Telecom & TV', 'Mobile recharge', [239, 719], 'Service provider', 'Jio'], ['Baby & Child', 'Diapering', 'Diapers', [499, 1299], 'Online marketplace', 'Amazon'], ['Travel & Commute', 'Local', 'Auto', [60, 250], 'Travel / transport', 'Auto'], ['Entertainment, Leisure & Trips', 'Outings', 'Movie ticket', [300, 900], 'Other', 'PVR INOX'], ['Pooja & Religious', 'Pooja Items', 'Flowers (malli)', [40, 150], 'Street vendor', 'Flower vendor']];
  const accounts = { Naren: ['Naren – HDFC', 'Naren – SBI'], Ilakkiya: ['Ilakkiya – IOB', 'Ilakkiya – UBI'] };
  const log = [['Date', 'Type', 'Category', 'Sub-group', 'Item', 'Qty', 'Unit', 'Amount (₹)', 'Shop', 'Shop type', 'For whom', 'Paid by', 'Payment mode', 'Paid from', 'Bill ID', 'Notes']];
  const inc = [['Date', 'Earner', 'Source', 'Received from', 'Credited to', 'Amount (₹)', 'Notes']];
  const fmt = (n) => '₹' + n.toLocaleString('en-IN') + '.';
  const end = new Date(); let d = new Date(end.getFullYear() - 1, 0, 1);
  while (d <= end) {
    const ds = FF.sheetDate(FF.iso(d));
    const n = Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) { const c = pick(cat); const who = rnd() < .55 ? 'Ilakkiya' : 'Naren'; const amt = Math.round(c[3][0] + rnd() * (c[3][1] - c[3][0])); log.push([ds, 'Spend', c[0], c[1], c[2], '', '', fmt(amt), c[5], c[4], rnd() < .15 ? 'Paari' : 'Family', who, rnd() < .8 ? 'UPI' : 'Cash', pick(accounts[who]), '', 'demo']); }
    if (d.getDate() === 1) {
      log.push([ds, 'Savings', 'Financial Commitments', 'Savings & Investments', 'Mutual fund SIP', '', '', fmt(10000), 'Groww', 'Bank / financial', 'Family', 'Naren', 'Auto-debit', 'Naren – HDFC', '', 'demo']);
      log.push([ds, 'Deposit', 'Financial Commitments', 'Savings & Investments', 'PPF', '', '', fmt(5000), 'PPF', 'Bank / financial', 'Paari', 'Ilakkiya', 'Net banking', 'Ilakkiya – IOB', '', 'demo']);
      log.push([ds, 'EMI', 'Financial Commitments', 'Loans', 'Home loan EMI', '', '', fmt(18500), 'HDFC Bank', 'Bank / financial', 'Family', 'Naren', 'Auto-debit', 'Naren – HDFC', '', 'demo']);
      inc.push([ds, 'Naren', 'Salary', 'Employer Ltd', 'Naren – HDFC', fmt(85000), 'demo']);
      inc.push([ds, 'Ilakkiya', 'Salary', 'School', 'Ilakkiya – IOB', fmt(42000), 'demo']);
      if (rnd() < .5) inc.push([ds, 'Naren', 'Freelance / consulting', 'Cactus', 'Naren – SBI', fmt(Math.round(2000 + rnd() * 8000)), 'demo']);
    }
    d.setDate(d.getDate() + 1);
  }
  const bl = [['Entry ID', 'Date', 'Type', 'Side', 'Person', 'Relationship', 'Loan ID', 'Loan name', 'Purpose', 'Amount', 'Currency', 'Balance effect', 'Funded by', 'Borrowed for', 'Linked loan ID', 'Sent from', 'Sent to / paid to', 'Mode', 'Notes'],
    ['BL-001', '', 'Borrowed', 'Naren owes', 'Amma', 'Family', 'AMMA-EDU', 'Education loan', 'Education', '500,000.00', 'INR', '', '', 'Naren', '', '', '', '', 'demo'],
    ['BL-002', '10-Mar-2026', 'Repaid', 'Naren owes', 'Amma', 'Family', 'AMMA-EDU', 'Education loan', 'Education', '50,000.00', 'INR', '', '', '', '', '', '', 'UPI', 'demo'],
    ['BL-003', '02-Apr-2026', 'Borrowed', 'Naren owes', 'Appa', 'Family', 'APPA-K1', 'Borrowed for Kumar', 'Help Kumar', '80,000.00', 'INR', '', '', 'Kumar', 'LENT-K1', '', '', 'UPI', 'demo'],
    ['BL-004', '03-Apr-2026', 'Lent', 'Owed to Naren', 'Kumar', 'Friend', 'LENT-K1', 'Lent to Kumar', 'Help Kumar', '80,000.00', 'INR', '', 'Appa', '', 'APPA-K1', '', '', 'UPI', 'demo'],
    ['BL-005', '20-Sep-2026', 'Repaid', 'Owed to Naren', 'Kumar', 'Friend', 'LENT-K1', 'Lent to Kumar', 'Help Kumar', '30,000.00', 'INR', '', '', '', '', '', '', 'UPI', 'demo']];
  const categories = [['Category', 'Sub-group', 'Item', 'Default type']].concat(cat.map((c) => [c[0], c[1], c[2], 'Spend']));
  const lists = [['Type', 'Category', 'For whom', 'Paid by', 'Payment mode', 'Shop type', 'Income source', 'Earner'], ['Spend', 'Groceries & Home Food', 'Naren', 'Naren', 'UPI', 'Supermarket', 'Salary', 'Naren'], ['Savings', 'Fuel', 'Ilakkiya', 'Ilakkiya', 'Cash', 'Pharmacy', 'Freelance / consulting', 'Ilakkiya'], ['EMI', 'Health & Medical', 'Paari', '', 'Credit card', 'Food delivery', 'Interest', ''], ['Insurance', '', 'Family', '', 'Debit card', '', 'Bonus', ''], ['Deposit', '', '', '', 'Net banking', '', 'Other', '']];
  return { log, income: inc, bl, categories, lists };
};
FF.demoApi = async (action, p) => {
  let g = LS.get('demo', null); if (!g) { g = FF.demoGrids(); LS.set('demo', g); }
  const tabKey = { Log: 'log', Income: 'income', 'Borrow & Lend': 'bl' };
  await new Promise((r) => setTimeout(r, 250));
  const bump = () => LS.set('demoV', (LS.get('demoV', 0) || 0) + 1);
  if (action === 'version') return { ok: true, v: String(LS.get('demoV', 0)) };
  if (action === 'data' || action === 'ping') return Object.assign({ ok: true, fetchedAt: new Date().toISOString(), backupTo: 'you@gmail.com (demo)', v: String(LS.get('demoV', 0)) }, g);
  if (action === 'config') return { ok: true, sheet: 'Demo sheet', clientId: '' };
  if (action === 'members') return { ok: true, owner: 'you@gmail.com', members: LS.get('demoMembers', ['family.member@gmail.com']) };
  if (action === 'addMember') { const m = LS.get('demoMembers', ['family.member@gmail.com']); if (!m.includes(p.email)) m.push(String(p.email).toLowerCase()); LS.set('demoMembers', m); return { ok: true, members: m }; }
  if (action === 'removeMember') { const m = LS.get('demoMembers', ['family.member@gmail.com']).filter((x) => x !== p.email); LS.set('demoMembers', m); return { ok: true, members: m }; }
  if (action === 'devices') return { ok: true, devices: [{ id: 'a1', email: 'you@gmail.com', name: 'You', device: FF.cfg.device, since: Date.now() - 864e5 * 3, lastSeen: Date.now(), thisDevice: true }, { id: 'b2', email: 'family.member@gmail.com', name: 'Family member', device: 'Android phone', since: Date.now() - 864e5 * 9, lastSeen: Date.now() - 36e5 * 5, thisDevice: false }] };
  if (action === 'signOutDevice' || action === 'logout') return { ok: true };
  if (action === 'scan') return { ok: true, photo: 'https://drive.google.com/file/d/demo-bill/view', text: 'RELIANCE SMART\nTAX INVOICE\nGSTIN 33AAACR1234F1Z5\nBill No: RS/4471/2026\nDate: ' + FF.iso(new Date()).split('-').reverse().join('/') + '  Time 18:42\nTOOR DAL 1KG 1 x 165.00 165.00\nAMUL MILK 500ML 2 x 30.00 60.00\nONION 1.2KG 54.00\nSub Total 279.00\nCGST 2.5% 3.10\nSGST 2.5% 3.10\nRound off -0.20\nGrand Total Rs. 285.00\nPaid by UPI (PhonePe)\nYou saved Rs. 21.00\nThank you, visit again' };
  if (action === 'history') return { ok: true, file: 'https://docs.google.com/spreadsheets/d/demo-backup/edit', items: [
    { line: 41, what: 'Deleted', tab: 'Log', row: 812, by: 'you@gmail.com · Android phone', when: '2026-12-14 19:02:11', values: ['14-Dec-2026', 'Spend', 'Groceries & Home Food', 'Vegetables & Greens', 'Tomato', '1', 'kg', '40', 'Uzhavar Sandhai'], putBack: '' },
    { line: 37, what: 'Edited', tab: 'Income', row: 30, by: 'family.member@gmail.com · Android phone', when: '2026-12-12 09:15:40', values: ['30-Nov-2026', 'Ilakkiya', 'Salary', 'Employer', 'IOB', '85000'], putBack: '' },
    { line: 22, what: 'Deleted', tab: 'Log', row: 790, by: 'you@gmail.com · Computer', when: '2026-12-10 21:40:03', values: ['10-Dec-2026', 'Spend', 'Fuel', 'Petrol', 'Petrol – bike', '', '', '500', 'Indian Oil'], putBack: '2026-12-11 08:00:00' }] };
  if (action === 'putBack') return { ok: true };
  if (action === 'snapshot') return { ok: true, url: 'https://docs.google.com/spreadsheets/d/demo-backup/edit' };
  if (['add', 'update', 'delete'].includes(action)) bump();
  if (action === 'add') { const seen = LS.get('demoIds', []); const keep = p.rows.filter((_, i) => !(p.ids && seen.includes(p.ids[i]))); LS.set('demoIds', seen.concat(p.ids || []).slice(-500)); p.rows = keep; const t = g[tabKey[p.tab]]; const start = t.length + 1; p.rows.forEach((r) => t.push(r.map((v, i) => (typeof v === 'number' ? (p.tab === 'Borrow & Lend' ? v.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '₹' + v.toLocaleString('en-IN') + '.') : v)))); LS.set('demo', g); return { ok: true, rows: p.rows.map((_, i) => start + i) }; }
  if (action === 'update') { const t = g[tabKey[p.tab]]; t[p.row - 1] = p.values.map((v) => (typeof v === 'number' ? '₹' + v.toLocaleString('en-IN') + '.' : v)); LS.set('demo', g); return { ok: true }; }
  if (action === 'delete') { const t = g[tabKey[p.tab]]; t.splice(p.row - 1, 1); LS.set('demo', g); return { ok: true }; }
  if (action === 'backup') return { ok: true, sentTo: 'you@gmail.com (demo – nothing sent)' };
  if (action === 'setBackupTo') return { ok: true, backupTo: p.email };
  return { ok: false, error: 'unknown' };
};
