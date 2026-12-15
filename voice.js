/* Family finances app · voice entry: speech → words → sheet rows, with a review form before saving */
'use strict';
(function (FF) {
  const { el, money } = FF;
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const UNITS = { kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg', g: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g', l: 'L', ltr: 'L', litre: 'L', litres: 'L', liter: 'L', liters: 'L', ml: 'ml', packet: 'packet', packets: 'packet', pack: 'packet', packs: 'packet', pcs: 'pcs', piece: 'pcs', pieces: 'pcs', nos: 'pcs', dozen: 'dozen', box: 'box', boxes: 'box', bottle: 'bottle', bottles: 'bottle', bunch: 'bunch', bunches: 'bunch' };
  const STOP = new Set('i me my we our the a an of for on at in to from by and with paid pay spent spend bought buy got gave give rupees rupee rs inr bucks worth cost costs today yesterday via using through it this that some also was is for just about around approx total'.split(' '));
  /* everyday words → catalogue items (English, Tanglish, Tamil) */
  const SYN = { veggies: 'Vegetables (mixed)', vegetables: 'Vegetables (mixed)', vegetable: 'Vegetables (mixed)', kaikari: 'Vegetables (mixed)', kaai: 'Vegetables (mixed)', 'காய்கறி': 'Vegetables (mixed)', paal: 'Milk', 'பால்': 'Milk', thayir: 'Curd', curd: 'Curd', muttai: 'Eggs', egg: 'Eggs', 'முட்டை': 'Eggs', kozhi: 'Chicken', meen: 'Fish', arisi: 'Ponni rice', 'அரிசி': 'Ponni rice', rice: 'Ponni rice', eb: 'EB bill', electricity: 'EB bill', current: 'EB bill', cylinder: 'LPG cylinder', gas: 'LPG cylinder', recharge: 'Mobile recharge', wifi: 'Broadband', internet: 'Broadband', petrol: 'Petrol – bike', diesel: 'Diesel – car', swiggy: 'Food delivery order', zomato: 'Food delivery order', uber: 'Cab (Uber/Ola)', ola: 'Cab (Uber/Ola)', rapido: 'Bike taxi (Rapido)', metro: 'Chennai Metro', medicine: 'Prescription medicine', medicines: 'Prescription medicine', tablet: 'Prescription medicine', tablets: 'Prescription medicine', marunthu: 'Prescription medicine', doctor: 'Doctor consultation', diaper: 'Diapers', diapers: 'Diapers', maid: 'Maid salary', velaikari: 'Maid salary', flowers: 'Flowers (malli)', poo: 'Flowers (malli)', malli: 'Flowers (malli)', iron: 'Ironing (istri)', istri: 'Ironing (istri)', haircut: 'Haircut', saloon: 'Haircut', salon: 'Haircut', movie: 'Movie ticket', fastag: 'FASTag recharge', toll: 'Toll', parking: 'Parking', rent: 'Rent', school: 'School fees', fees: 'School fees', tuition: 'Tuition', tea: 'Tea', coffee: 'Coffee', snacks: 'Other snacks', biscuit: 'Biscuits', fruits: 'Other fruits', banana: 'Banana', water: 'Water can (20L)', can: 'Water can (20L)', oil: 'Sunflower oil', sugar: 'Sugar', dal: 'Toor dal', paruppu: 'Toor dal', atta: 'Atta', bread: 'Bread', batter: 'Idli/dosa batter', maavu: 'Idli/dosa batter', lunch: 'Lunch', dinner: 'Dinner', breakfast: 'Breakfast tiffin', tiffin: 'Breakfast tiffin', auto: 'Auto', bus: 'Bus ticket', train: 'Train ticket', flight: 'Flight ticket', toys: 'Toys', dress: 'Everyday wear', clothes: 'Everyday wear', saree: 'Silk saree', chappal: 'Footwear', shoes: 'Footwear', temple: 'Archanai', hundi: 'Hundi', gold: 'Gold' };
  const MODES = [[/\b(upi|gpay|g pay|google pay|phonepe|phone pe|paytm|bhim)\b/, 'UPI'], [/\bcredit card\b/, 'Credit card'], [/\b(debit card|atm card)\b/, 'Debit card'], [/\b(net ?banking|neft|imps|rtgs|bank transfer)\b/, 'Net banking'], [/\b(auto ?debit|standing instruction|autopay)\b/, 'Auto-debit'], [/\bcheque\b/, 'Cheque'], [/\bwallet\b/, 'Wallet'], [/\bcash\b/, 'Cash'], [/\bcard\b/, 'Debit card']];
  const INC_WORDS = /\b(salary|income|received|receive|got paid|credited|freelance|consulting|bonus|interest|dividend|refund|cashback|cash back|rent received|earned|invoice)\b/;
  const SAV_WORDS = /\b(saved|save|savings|deposit|deposited|invest|invested|investment|sip|mutual funds?|fixed deposit|recurring deposit|fd|rd|ppf|gold scheme|chit)\b/;
  const BL_WORDS = /\b(borrowed|borrow|lent|lend|loaned|repaid|repay|returned|gave back|paid back|loan from|loan to)\b/;
  const stem = (w) => w.toLowerCase().replace(/[^a-z0-9஀-௿]/g, '').replace(/(ies)$/, 'y').replace(/(es|s)$/, '');

  /* ---------- words to numbers: "fifteen hundred" → 1500, "2.5 lakh" → 250000, "2k" → 2000 ---------- */
  const SMALL = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const MULT = { hundred: 100, thousand: 1000, k: 1000, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, lakh_: 1e5, crore: 1e7, crores: 1e7 };
  FF.normNumbers = (text) => {
    let t = ' ' + text.toLowerCase() + ' ';
    t = t.replace(/₹\s*/g, ' rs ').replace(/\brs\.?\s*(?=\d)/g, 'rs ').replace(/(\d),(?=\d)/g, '$1').replace(/(\d)\s*k\b/g, '$1 thousand').replace(/(\d)(st|nd|rd|th)\b/g, '$1th');
    const toks = t.split(/\s+/).filter(Boolean); const out = []; let total = 0, cur = 0, active = false, fromDigits = false;
    const flush = () => { if (active) out.push(String(Math.round((total + cur) * 100) / 100)); total = 0; cur = 0; active = false; fromDigits = false; };
    for (let i = 0; i < toks.length; i++) {
      const w = toks[i];
      if (/^\d+(\.\d+)?$/.test(w)) { if (active) flush(); cur = parseFloat(w); active = true; fromDigits = true; continue; }
      if (SMALL[w] != null && !(w === 'one' && !active && !(SMALL[toks[i + 1]] != null || MULT[toks[i + 1]]))) { if (fromDigits) flush(); cur += SMALL[w]; active = true; continue; }
      if (MULT[w] && active) { const m = MULT[w]; if (m === 100) cur = (cur || 1) * 100; else { total += (cur || 1) * m; cur = 0; } fromDigits = false; continue; }
      if (w === 'and' && active && (SMALL[toks[i + 1]] != null)) continue;
      if ((w === 'half') && active && /lakh|lac|crore|thousand/.test(toks[i + 1] || '')) { cur += 0.5; continue; }
      flush(); out.push(w);
    }
    flush();
    return out.join(' ');
  };

  /* ---------- dates ---------- */
  const parseDate = (t) => {
    const today = new Date(); today.setHours(12); let d = null, m;
    if (/\bday before yesterday\b/.test(t)) { d = new Date(today - 2 * 864e5); t = t.replace(/\bday before yesterday\b/, ' '); }
    else if (/\byesterday\b|\bnetru\b|நேற்று/.test(t)) { d = new Date(today - 864e5); t = t.replace(/\byesterday\b|\bnetru\b|நேற்று/, ' '); }
    else if (/\btoday\b|\binniki\b|இன்று/.test(t)) { d = today; t = t.replace(/\btoday\b|\binniki\b|இன்று/, ' '); }
    const mre = '(' + MONTHS.join('|') + ')[a-z]*';
    if (!d && (m = t.match(new RegExp('\\b(?:on\\s+)?(?:the\\s+)?(\\d{1,2})(?:th)?\\s+(?:of\\s+)?' + mre + '(?:\\s+(\\d{4}))?\\b')))) { d = new Date(m[3] ? +m[3] : today.getFullYear(), MONTHS.indexOf(m[2]), +m[1], 12); if (!m[3] && d > today) d.setFullYear(d.getFullYear() - 1); t = t.replace(m[0], ' '); }
    if (!d && (m = t.match(new RegExp('\\b(?:on\\s+)?' + mre + '\\s+(\\d{1,2})(?:th)?(?:\\s+(\\d{4}))?\\b')))) { d = new Date(m[3] ? +m[3] : today.getFullYear(), MONTHS.indexOf(m[1]), +m[2], 12); if (!m[3] && d > today) d.setFullYear(d.getFullYear() - 1); t = t.replace(m[0], ' '); }
    if (!d && (m = t.match(/\bon\s+(?:the\s+)?(\d{1,2})th\b/))) { d = new Date(today.getFullYear(), today.getMonth(), +m[1], 12); if (d > today) d.setMonth(d.getMonth() - 1); t = t.replace(m[0], ' '); }
    if (!d && (m = t.match(/\b(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\b/))) { let y = m[3] ? +m[3] : today.getFullYear(); if (y < 100) y += 2000; d = new Date(y, +m[2] - 1, +m[1], 12); t = t.replace(m[0], ' '); }
    if (!d && (m = t.match(new RegExp('\\b(last\\s+)?(' + DAYS.join('|') + ')\\b')))) { const want = DAYS.indexOf(m[2]); let back = (today.getDay() - want + 7) % 7; if (back === 0 && m[1]) back = 7; d = new Date(today - back * 864e5); t = t.replace(m[0], ' '); }
    return { date: d ? FF.iso(d) : null, rest: t };
  };

  /* ---------- the matching index, built from the Categories tab and everything already logged ---------- */
  let IDX = null, IDX_FOR = null;
  const index = () => {
    const D = FF.D; if (IDX && IDX_FOR === D) return IDX;
    const cands = new Map(); const add = (label, o, weight) => { const k = label.toLowerCase() + '|' + o.category + '|' + o.subgroup + '|' + o.item; const c = cands.get(k); if (c) { c.weight += weight; return; } const words = label.toLowerCase().split(/[^a-z0-9஀-௿]+/).map(stem).filter((w) => w.length > 1 && !STOP.has(w) && w !== 'unitemized' && w !== 'mixed' && w !== 'other'); if (!words.length) return; cands.set(k, Object.assign({ label, words, weight }, o)); };
    const catItems = {}; D.catalog.forEach((c) => { add(c.item, c, 1); (catItems[c.item.toLowerCase()] = catItems[c.item.toLowerCase()] || c); });
    const hist = {}; D.log.filter((r) => r.kind === 'exp').forEach((r) => { const k = r.category + '|' + r.subgroup + '|' + r.item; hist[k] = (hist[k] || 0) + 1; });
    Object.keys(hist).forEach((k) => { const [category, subgroup, item] = k.split('|'); if (item && item !== '(none)' && item !== 'Unitemized') add(item, { category, subgroup, item }, 1 + hist[k]); });
    // sub-groups and categories map to their most used item
    const best = (f) => { let b = null, n = -1; Object.keys(hist).forEach((k) => { const [c, s, i] = k.split('|'); if (f(c, s) && hist[k] > n) { n = hist[k]; b = { category: c, subgroup: s, item: i }; } }); return b; };
    FF.uniq(D.catalog.map((c) => c.category + '|' + c.subgroup)).forEach((cs) => { const [c, s] = cs.split('|'); if (s === 'Unitemized') return; const b = best((cc, ss) => cc === c && ss === s) || D.catalog.find((x) => x.category === c && x.subgroup === s); add(s, b, 0.5); });
    FF.uniq(D.catalog.map((c) => c.category)).forEach((c) => add(c.replace(/&/g, ' '), { category: c, subgroup: 'Unitemized', item: 'Unitemized' }, 0.3));
    const syn = {}; Object.keys(SYN).forEach((w) => { const it = catItems[SYN[w].toLowerCase()]; if (it) syn[stem(w)] = it; });
    // shop → what is usually bought there, and its shop type
    const shopUse = {}, shopType = {}; D.log.forEach((r) => { if (!r.shop) return; const s = r.shop.toLowerCase(); (shopUse[s] = shopUse[s] || {}); const k = r.category + '|' + r.subgroup + '|' + r.item + '|' + r.type; shopUse[s][k] = (shopUse[s][k] || 0) + 1; if (r.shopType) { (shopType[s] = shopType[s] || {}); shopType[s][r.shopType] = (shopType[s][r.shopType] || 0) + 1; } });
    const top = (o) => (o ? Object.keys(o).sort((a, b) => o[b] - o[a])[0] : null);
    const shops = D.shops.filter((s) => s.length >= 3 && !/^(petty|other|unknown)/i.test(s)).sort((a, b) => b.length - a.length);
    // savings destinations
    const dests = {}; D.log.filter((r) => r.kind === 'sav').forEach((r) => { const k = r.item + '|' + r.shop + '|' + r.type + '|' + r.subgroup + '|' + r.category; dests[k] = (dests[k] || 0) + 1; });
    IDX = { cands: [...cands.values()], syn, shopUse, shopType, top, shops, dests }; IDX_FOR = D; return IDX;
  };
  const words = (t) => t.split(/[^a-z0-9஀-௿]+/).filter(Boolean);
  const matchItem = (seg) => {
    const X = index(); const ws = words(seg).map(stem).filter((w) => w.length > 1 && !STOP.has(w)); if (!ws.length) return null;
    const has = (w) => ws.some((t) => t === w || (w.length >= 4 && t.length >= 4 && (t.startsWith(w) || w.startsWith(t))));
    let best = null, bs = 0;
    X.cands.forEach((c) => { let hit = 0, len = 0; c.words.forEach((w) => { len += w.length; if (has(w)) hit += w.length; }); if (!hit) return; const cov = hit / len; if (cov < 0.5 || hit < 3) return; const s = cov * hit * (1 + 0.15 * Math.log(1 + c.weight)); if (s > bs) { bs = s; best = c; } });
    for (const w of ws) { const s = X.syn[w]; if (s && (!best || bs < 8)) { const hist = X.cands.filter((c) => c.item === s.item).sort((a, b) => b.weight - a.weight)[0]; return hist || s; } }
    return best;
  };
  const findPerson = (t, list) => { const L = list.slice().sort((a, b) => b.length - a.length); for (const p of L) { if (new RegExp('\\b' + p.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t)) return p; } return null; };
  const peopleIn = (t, list) => { const found = []; let s = t; list.slice().sort((a, b) => b.length - a.length).forEach((p) => { const re = new RegExp('\\b' + p.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b'); const m = s.match(re); if (m) { found.push({ p, at: m.index }); s = s.replace(re, ' '.repeat(p.length)); } }); return found.sort((a, b) => a.at - b.at); };
  const commonFor = (rows, key, f) => { const c = {}; rows.filter(f).forEach((r) => { if (r[key]) c[r[key]] = (c[r[key]] || 0) + 1; }); return Object.keys(c).sort((a, b) => c[b] - c[a])[0] || ''; };
  const pickAccount = (t, owner, mode, src) => {
    const D = FF.D; const accts = D.accounts; const tokens = words(t);
    const hit = accts.filter((a) => words(a.toLowerCase()).some((w) => w.length >= 3 && tokens.includes(w) && !(owner && w === owner.toLowerCase()))); const mine = hit.filter((a) => !owner || a.toLowerCase().includes(owner.toLowerCase()));
    if (mine.length || hit.length) return (mine[0] || hit[0]);
    return src === 'income' ? commonFor(D.income, 'creditedTo', (r) => r.earner === owner) : (commonFor(D.log, 'paidFrom', (r) => r.paidBy === owner && (!mode || r.mode === mode)) || commonFor(D.log, 'paidFrom', (r) => r.paidBy === owner));
  };
  const titleCase = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());

  /* ---------- the parser ---------- */
  FF.parseSpeech = (raw, forceKind) => {
    const D = FF.D; const me = FF.cfg.me;
    let t = FF.normNumbers(raw).replace(/\b(i|me|myself)\b/g, ' ' + me.toLowerCase() + ' ').replace(/\bmy\b/g, ' ' + me.toLowerCase() + ' ');
    if (D.people.includes('Paari')) t = t.replace(/\b(baby|paapa|kutty|magizh)\b/g, ' paari ');
    const kind = forceKind && forceKind !== 'auto' ? forceKind : BL_WORDS.test(t) ? 'bl' : INC_WORDS.test(t) ? 'inc' : SAV_WORDS.test(t) ? 'sav' : 'exp';
    const dt = parseDate(t); t = dt.rest; const date = dt.date || FF.todayIso();
    let mode = ''; for (const [re, v] of MODES) { if (re.test(t)) { mode = v; break; } }
    const everyone = FF.uniq(D.people.concat(D.earners, D.blPeople, [me]));
    const ppl = peopleIn(t, everyone);
    let payer = me, forWhom = 'Family';
    ppl.forEach(({ p, at }) => { const before = t.slice(Math.max(0, at - 12), at); const after = t.slice(at + p.length, at + p.length + 10); if (/\bfor\s+$/.test(before)) forWhom = p; else if (/\b(by|from)\s+$/.test(before) || /^\s+(paid|spent|bought|gave|got)/.test(after) || at < 3) payer = p; });
    if (forWhom === payer && /\bfor\s+(him|her)self\b/.test(t)) forWhom = payer;
    const notes = raw.trim();

    if (kind === 'inc') {
      const amt = (t.match(/\d+(\.\d+)?/g) || []).map(Number).sort((a, b) => b - a)[0] || '';
      const earner = D.earners.includes(payer) ? payer : (findPerson(t, D.earners) || me);
      const src = D.incomeSources.find((s) => words(s.toLowerCase()).some((w) => w.length > 3 && t.includes(w))) || (/\b(freelance|consult|invoice)/.test(t) ? 'Freelance / consulting' : 'Salary');
      let from = ''; const fm = t.match(/\bfrom\s+([a-z][a-z ]{1,30}?)(?=\s+(?:on|to|into|in|credited|via|by|\d)|\s*$)/); if (fm && !findPerson(fm[1], everyone)) from = fm[1].trim();
      const knownFrom = FF.uniq(D.income.map((r) => r.receivedFrom)).filter(Boolean).find((x) => t.includes(x.toLowerCase())); from = knownFrom || (from ? titleCase(from) : commonFor(D.income, 'receivedFrom', (r) => r.earner === earner && r.source === src));
      return { kind, drafts: [{ kind, date, earner, source: src, receivedFrom: from, creditedTo: pickAccount(t, earner, '', 'income'), amount: amt, notes }] };
    }
    if (kind === 'bl') {
      const amt = (t.match(/\d+(\.\d+)?/g) || []).map(Number).sort((a, b) => b - a)[0] || '';
      const other = ppl.map((x) => x.p).find((p) => p !== me) || '';
      const owner = me; let type = 'Borrowed', side = owner + ' owes';
      if (/\b(lent|lend|loaned|loan to)\b/.test(t)) { type = 'Lent'; side = 'Owed to ' + owner; }
      if (/\b(repaid|repay|returned|gave back|paid back)\b/.test(t)) { type = 'Repaid'; const theyPaid = other && new RegExp('\\b' + other.toLowerCase() + '\\b[^.]{0,20}\\b(repaid|returned|gave back|paid back)').test(t); side = theyPaid ? 'Owed to ' + owner : owner + ' owes'; }
      const sideRows = D.bl.filter((r) => r.side === side && r.person === other);
      const loan = sideRows.length ? sideRows[sideRows.length - 1] : null;
      const types = FF.uniq(D.bl.map((r) => r.type)); const typeMatch = types.find((x) => x.toLowerCase().startsWith(type.toLowerCase())) || type;
      return { kind, drafts: [{ kind, id: nextBL(), date: dt.date || '', type: typeMatch, side, person: other ? titleCase(other) : '', rel: loan ? loan.rel : '', loanId: loan ? loan.loanKey : '', loanName: loan ? loan.loanName : '', purpose: '', amount: amt, currency: /\b(pound|pounds|gbp)\b/.test(t) ? 'GBP' : 'INR', fundedBy: '', borrowedFor: '', linked: loan ? loan.linked : '', from: '', to: '', mode, notes }] };
    }
    // spending and savings: maybe several items in one sentence
    let parts = t.split(/\s*(?:,|;|\band then\b|\balso\b|\bplus\b|\band\b)\s*/).filter((p) => p.trim());
    const hasAmt = (p) => /\d/.test(p.replace(/\d+(\.\d+)?\s*(kg|kgs|kilo|kilos|g|gm|gms|grams?|l|ltr|litres?|liters?|ml|packets?|packs?|pcs|pieces?|nos|dozen|box|boxes|bottles?|bunch(es)?)\b/g, ''));
    if (parts.filter(hasAmt).length >= 2) { const merged = []; parts.forEach((p) => { if (hasAmt(p) || !merged.length) merged.push(p); else merged[merged.length - 1] += ' ' + p; }); parts = merged; } else parts = [t];
    const X = index();
    const shopIn = (s) => X.shops.find((sh) => new RegExp('\\b' + sh.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(s));
    const globalShop = shopIn(t);
    const drafts = parts.map((seg) => {
      let qty = '', unit = ''; const qm = seg.match(/(\d+(?:\.\d+)?)\s*(kg|kgs|kilos?|kilograms?|g|gm|gms|grams?|l|ltr|litres?|liters?|ml|packets?|packs?|pcs|pieces?|nos|dozen|box|boxes|bottles?|bunch(?:es)?)\b/);
      let s = seg; if (qm) { qty = qm[1]; unit = UNITS[qm[2]] || qm[2]; s = s.replace(qm[0], ' '); }
      const nums = (s.match(/\d+(\.\d+)?/g) || []).map(Number); const rsm = s.match(/(\d+(?:\.\d+)?)\s*(rupees?|rs|bucks)\b/) || s.match(/\b(?:rs|for|of|worth|paid|spent|cost)\s+(\d+(?:\.\d+)?)/);
      const amount = rsm ? +rsm[1] : (nums.length ? nums[nums.length - 1] : '');
      let shop = shopIn(s) || (parts.length === 1 ? globalShop : '') || '';
      if (!shop) { const am = s.match(/\b(?:at|in|from)\s+([a-z][a-z0-9&' ]{1,24}?)(?=\s+(?:by|for|on|via|using|with|paid|through|and|\d)|\s*$)/); const bankWords = new Set(FF.D.accounts.flatMap((a) => words(a.toLowerCase())).filter((w) => !everyone.some((p) => p.toLowerCase() === w)));
        if (am && !findPerson(am[1], everyone) && !MODES.some(([re]) => re.test(am[1])) && !words(am[1]).some((w) => bankWords.has(w)) && !/^(the )?(shop|store|kadai)$/.test(am[1].trim())) shop = titleCase(am[1].trim()); }
      const sShop = shop ? s.replace(new RegExp(shop.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), ' ') : s;
      const clean = sShop.replace(/\d+(\.\d+)?/g, ' ');
      const d = { kind, date, type: kind === 'sav' ? 'Savings' : 'Spend', category: '', subgroup: '', item: '', qty, unit, amount, shop: shop || '', shopType: '', forWhom, paidBy: payer, mode, paidFrom: '', billId: '', notes: '🎤 ' + notes };
      if (/\bemi\b/.test(seg)) d.type = 'EMI'; if (/\binsurance|premium\b/.test(seg)) d.type = 'Insurance';
      if (kind === 'sav') {
        const keys = Object.keys(X.dests).sort((a, b) => X.dests[b] - X.dests[a]); const lowPeople = new Set(everyone.map((p) => p.toLowerCase()));
        const tw = words(s.replace(/\d+(\.\d+)?/g, ' ')).filter((w) => w.length > 2 && !STOP.has(w) && !lowPeople.has(w) && !/^(save|saved|savings|deposit|deposited|invest|invested|into|account)$/.test(w));
        const hit = keys.find((k) => { const [item, sh] = k.split('|'); const ws = words((item + ' ' + sh).toLowerCase()); return tw.some((w) => ws.includes(w)); });
        if (hit) { const [item, sh, type, sub, cat] = hit.split('|'); Object.assign(d, { item, shop: shop || sh, type, subgroup: sub, category: cat }); }
        else { Object.assign(d, { category: 'Financial Commitments', subgroup: 'Savings & Investments', item: tw.length ? titleCase(tw.slice(0, 3).join(' ')) : 'Savings', type: /\b(deposit|fd|rd|fixed|recurring)\b/.test(seg) ? 'Deposit' : 'Savings' }); if (!d.shop) d.shop = d.item; }
      } else {
        const it = matchItem(clean);
        if (it) Object.assign(d, { category: it.category, subgroup: it.subgroup, item: it.item });
        else if (shop && X.shopUse[shop.toLowerCase()]) { const [c, sg, i, ty] = X.top(X.shopUse[shop.toLowerCase()]).split('|'); Object.assign(d, { category: c, subgroup: sg, item: i }); if (ty && ty !== 'Savings' && ty !== 'Deposit') d.type = ty; }
        else { const left = words(clean).filter((w) => w.length > 2 && !STOP.has(w) && !findPerson(w, everyone)); Object.assign(d, { category: 'Miscellaneous', subgroup: 'Unitemized', item: left.length ? titleCase(left.slice(0, 3).join(' ')) : 'Unitemized' }); }
      }
      if (d.shop && X.shopType[d.shop.toLowerCase()]) d.shopType = X.top(X.shopType[d.shop.toLowerCase()]);
      if (!d.mode) d.mode = commonFor(D.log, 'mode', (r) => r.paidBy === d.paidBy) || 'UPI';
      d.paidFrom = pickAccount(t, d.paidBy, d.mode, 'log');
      return d;
    });
    return { kind, drafts };
  };
  const nextBL = () => { const n = FF.D.bl.map((r) => +(String(r.id).match(/(\d+)\s*$/) || [0, 0])[1]).reduce((a, b) => Math.max(a, b), 0); return 'BL-' + String(n + 1).padStart(3, '0'); };

  /* ---------- drafts ⇄ sheet rows ---------- */
  const toRow = (d) => {
    const n = (v) => { const x = parseFloat(String(v).replace(/[^0-9.\-]/g, '')); return isNaN(x) ? '' : x; };
    if (d.kind === 'inc') return { tab: 'Income', values: [FF.sheetDate(d.date), d.earner, d.source, d.receivedFrom, d.creditedTo, n(d.amount), d.notes] };
    if (d.kind === 'bl') return { tab: 'Borrow & Lend', values: [d.id, d.date ? FF.sheetDate(d.date) : '', d.type, d.side, d.person, d.rel, d.loanId, d.loanName, d.purpose, n(d.amount), d.currency || 'INR', '', d.fundedBy, d.borrowedFor, d.linked, d.from, d.to, d.mode, d.notes] };
    return { tab: 'Log', values: [FF.sheetDate(d.date), d.type, d.category, d.subgroup, d.item, d.qty, d.unit, n(d.amount), d.shop, d.shopType, d.forWhom, d.paidBy, d.mode, d.paidFrom, d.billId, d.notes] };
  };
  const fromRow = (r) => {
    if (r.src === 'income') return { kind: 'inc', date: r.date, earner: r.earner, source: r.source, receivedFrom: r.receivedFrom, creditedTo: r.creditedTo, amount: r.amount, notes: r.notes };
    const blank = (v) => (v === '(none)' || v === '(blank)' ? '' : v);
    return { kind: r.kind, date: r.date, type: r.type, category: r.category, subgroup: blank(r.subgroup), item: blank(r.item), qty: r.qty, unit: r.unit, amount: r.amount, shop: r.shop, shopType: r.shopType, forWhom: blank(r.forWhom), paidBy: blank(r.paidBy), mode: r.mode, paidFrom: r.paidFrom, billId: r.billId, notes: r.notes };
  };

  /* ---------- the form for one draft ---------- */
  let dlN = 0;
  const field = (label, d, key, opts) => {
    const o = opts || {}; const f = el('div', 'field' + (o.wide ? ' wide' : '')); f.append(el('label', '', label));
    let inp;
    if (o.select) { inp = el('select', 'sel'); FF.uniq([d[key]].concat(o.select)).filter((v) => v != null).forEach((v) => inp.append(new Option(v || '—', v))); inp.value = d[key] || ''; }
    else { inp = el('input', 'inp' + (o.cls ? ' ' + o.cls : '')); inp.type = o.type || 'text'; if (o.type === 'number') inp.inputMode = 'decimal'; inp.value = d[key] == null ? '' : d[key]; if (o.list) { const id = 'dl' + (++dlN); const dl = el('datalist'); dl.id = id; FF.uniq(typeof o.list === 'function' ? o.list() : o.list).filter(Boolean).slice(0, 400).forEach((v) => dl.append(new Option(v))); inp.setAttribute('list', id); f.append(dl); inp._dl = dl; } }
    inp.addEventListener('input', () => { d[key] = inp.value; if (o.on) o.on(inp.value); });
    inp.addEventListener('change', () => { d[key] = inp.value; if (o.on) o.on(inp.value, true); });
    f.append(inp); f.inp = inp; return f;
  };
  const draftForm = (d, onRemove, idx) => {
    const D = FF.D; const box = el('div', 'draft'); const h = el('div', 'draft-h');
    h.append(el('b', '', d.kind === 'inc' ? 'Income' : d.kind === 'bl' ? 'Borrow / lend' : d.kind === 'sav' ? 'Savings / deposit' : 'Expense' + (idx != null ? ' ' + (idx + 1) : '')));
    if (onRemove) { const x = el('button', 'link', 'Remove'); x.onclick = onRemove; h.append(x); }
    box.append(h);
    const g = el('div', 'fgrid'); box.append(g);
    g.append(field('Amount ₹', d, 'amount', { type: 'number', cls: 'amount-inp' }), field('Date', d, 'date', { type: 'date' }));
    if (d.kind === 'inc') {
      g.append(field('Earner', d, 'earner', { select: D.earners }), field('Source', d, 'source', { list: D.incomeSources }), field('Received from', d, 'receivedFrom', { list: () => D.income.map((r) => r.receivedFrom) }), field('Credited to', d, 'creditedTo', { list: D.accounts }), field('Notes', d, 'notes', { wide: true }));
      return box;
    }
    if (d.kind === 'bl') {
      const sides = FF.uniq(D.bl.map((r) => r.side).concat([FF.cfg.me + ' owes', 'Owed to ' + FF.cfg.me]));
      g.append(field('Entry ID', d, 'id'), field('Type', d, 'type', { list: FF.uniq(D.bl.map((r) => r.type).concat(['Borrowed', 'Lent', 'Repaid'])) }), field('Side', d, 'side', { select: sides }), field('Person', d, 'person', { list: D.blPeople }), field('Loan ID', d, 'loanId', { list: () => D.bl.map((r) => r.loanKey) }), field('Loan name', d, 'loanName', { list: () => D.bl.map((r) => r.loanName) }), field('Purpose', d, 'purpose'), field('Currency', d, 'currency', { select: ['INR', 'GBP', 'USD'] }), field('Funded by', d, 'fundedBy', { list: () => D.bl.map((r) => r.fundedBy) }), field('Borrowed for', d, 'borrowedFor', { list: D.blPeople }), field('Linked loan ID', d, 'linked'), field('Mode', d, 'mode', { list: D.modes }), field('Sent from', d, 'from'), field('Sent to / paid to', d, 'to'), field('Notes', d, 'notes', { wide: true }));
      return box;
    }
    const subs = () => D.catalog.filter((c) => !d.category || c.category === d.category).map((c) => c.subgroup).concat(D.log.filter((r) => r.category === d.category).map((r) => r.subgroup));
    const items = () => D.catalog.filter((c) => (!d.category || c.category === d.category) && (!d.subgroup || c.subgroup === d.subgroup)).map((c) => c.item).concat(D.log.filter((r) => (!d.category || r.category === d.category)).map((r) => r.item));
    const fi = field('Item', d, 'item', { list: () => D.catalog.map((c) => c.item).concat(D.log.map((r) => r.item)), on: (v, done) => { if (!done) return; const c = D.catalog.find((x) => x.item.toLowerCase() === v.toLowerCase()) || D.log.find((x) => x.item.toLowerCase() === v.toLowerCase()); if (c) { d.category = c.category; d.subgroup = c.subgroup; fc.inp.value = c.category; fs.inp.value = c.subgroup; } } });
    const fc = field('Category', d, 'category', { list: D.categories, on: () => refill(fs, subs()) });
    const fs = field('Sub-group', d, 'subgroup', { list: subs, on: () => refill(fi, items()) });
    const refill = (f, vals) => { if (!f.inp._dl) return; f.inp._dl.replaceChildren(...FF.uniq(vals).filter(Boolean).slice(0, 400).map((v) => new Option(v))); };
    const fsh = field('Shop', d, 'shop', { list: D.shops, on: (v, done) => { if (done && !d.shopType) { const st = commonFor(D.log, 'shopType', (r) => r.shop === v); if (st) { d.shopType = st; fst.inp.value = st; } } } });
    const fst = field('Shop type', d, 'shopType', { list: D.shopTypes });
    const fpb = field('Paid by', d, 'paidBy', { select: D.payers.concat(D.people) , on: (v, done) => { if (done) { d.paidFrom = commonFor(D.log, 'paidFrom', (r) => r.paidBy === v && r.mode === d.mode) || commonFor(D.log, 'paidFrom', (r) => r.paidBy === v) || d.paidFrom; fpf.inp.value = d.paidFrom; } } });
    const fpf = field('Paid from', d, 'paidFrom', { list: D.accounts });
    g.append(fi, field('Type', d, 'type', { select: D.types }), fc, fs, fsh, fst, field('For whom', d, 'forWhom', { select: D.people.concat(['Family']) }), fpb, field('Payment mode', d, 'mode', { select: D.modes }), fpf, field('Qty', d, 'qty', { type: 'text' }), field('Unit', d, 'unit', { list: ['kg', 'g', 'L', 'ml', 'packet', 'pcs', 'dozen', 'box', 'bottle', 'bunch'] }), field('Bill ID', d, 'billId'), field('Notes', d, 'notes', { wide: true }));
    return box;
  };

  /* ---------- speech recognition ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  // Inside the Android app the phone's own speech recogniser does the listening.
  FF.nativeHeard = (text) => { const cb = FF._nativeCb; FF._nativeCb = null; if (cb) cb(text || ''); };
  FF.listen = (btn, ta, onDone) => {
    if (window.AndroidApp && AndroidApp.listen) {
      const before = ta.value ? ta.value.trim() + ', ' : '';
      btn.classList.add('live');
      FF._nativeCb = (text) => { btn.classList.remove('live'); if (!text.trim()) return; ta.value = before + text.trim(); onDone(); };
      AndroidApp.listen(FF.cfg.lang || 'en-IN');
      return;
    }
    if (!SR) { ta.focus(); FF.toast('Voice typing is not built into this browser here. Tap the 🎤 on your keyboard instead.', 4500); return; }
    if (FF._rec) { FF._rec.stop(); return; }
    const rec = new SR(); FF._rec = rec; rec.lang = FF.cfg.lang || 'en-IN'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    const before = ta.value ? ta.value.trim() + ', ' : ''; let final = '';
    rec.onresult = (e) => { let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { if (e.results[i].isFinal) final += e.results[i][0].transcript; else interim += e.results[i][0].transcript; } ta.value = before + final + interim; };
    rec.onerror = (e) => { FF.toast(e.error === 'not-allowed' ? 'Allow the microphone for this app in your phone settings' : e.error === 'no-speech' ? 'Didn’t hear anything – try again' : 'Voice error: ' + e.error, 4000); };
    rec.onend = () => { FF._rec = null; btn.classList.remove('live'); if (final.trim()) onDone(); };
    btn.classList.add('live'); rec.start();
  };

  /* ---------- the Add sheet ---------- */
  FF.openAdd = (preset) => FF.openSheet('Add entry', (b) => {
    const st = { kind: (preset && preset.kind) || FF._lastKind || 'exp', drafts: preset && preset.drafts ? preset.drafts : [] };
    const seg = el('div', 'seg full'); [['exp', 'Expense'], ['sav', 'Savings'], ['inc', 'Income'], ['bl', 'Borrow/Lend']].forEach(([k, l]) => { const x = el('button', '', l); x.dataset.k = k; x.onclick = () => { st.kind = k; FF._lastKind = k; st.drafts = st.drafts.map((d) => (d.kind === k ? d : blank(k))); paint(); }; seg.append(x); }); b.append(seg);
    const zone = el('div', 'mic-zone'); const mic = el('button', 'mic'); mic.type = 'button'; mic.setAttribute('aria-label', 'Speak'); mic.innerHTML = '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/></svg>';
    const ta = el('textarea', 'inp'); ta.rows = 2; ta.placeholder = 'Tap the mic and speak, or type here…';
    const hint = el('div', 'hint'); hint.innerHTML = 'Say it like: <code>vegetables 240 at Reliance by UPI</code> · <code>milk 60 and bread 45 yesterday</code> · <code>Naren paid 1200 EB bill from HDFC</code> · <code>salary 85,000 from Employer</code> · <code>saved 10k in PPF for Paari</code> · <code>borrowed 50,000 from Amma</code>';
    const go = el('button', 'btn sec', 'Fill in from what I said'); go.style.width = '100%';
    const readBox = el('details', 'bill-text'); readBox.hidden = true;
    const photos = FF.photoRow ? FF.photoRow((d, text) => {
      st.kind = 'exp'; FF._lastKind = 'exp';
      const last = st.drafts[st.drafts.length - 1]; if (st.drafts.length && last && !last.amount && !last.item) st.drafts.pop();
      st.drafts.push(d); paint();
      readBox.hidden = !text; readBox.replaceChildren(el('summary', '', 'Text read from the bill'), el('pre', '', text.trim()));
    }) : null;
    zone.append(mic, ta, go); if (photos) zone.append(photos, readBox); zone.append(hint); b.append(zone);
    const recent = el('div', 'recent'); b.append(recent);
    const list = el('div'); list.style.cssText = 'display:flex;flex-direction:column;gap:10px'; b.append(list);
    const addMore = el('button', 'link', '+ Add another'); addMore.style.alignSelf = 'center'; b.append(addMore);
    const save = el('button', 'btn', 'Save to sheet'); b.append(save);
    const blank = (k) => { const D = FF.D; const me = FF.cfg.me; if (k === 'inc') return { kind: k, date: FF.todayIso(), earner: D.earners.includes(me) ? me : D.earners[0] || me, source: 'Salary', receivedFrom: '', creditedTo: pickAccount('', me, '', 'income'), amount: '', notes: '' }; if (k === 'bl') return { kind: k, id: nextBL(), date: FF.todayIso(), type: 'Borrowed', side: me + ' owes', person: '', rel: '', loanId: '', loanName: '', purpose: '', amount: '', currency: 'INR', fundedBy: '', borrowedFor: '', linked: '', from: '', to: '', mode: 'UPI', notes: '' }; const mode = commonFor(D.log, 'mode', (r) => r.paidBy === me) || 'UPI'; return { kind: k, date: FF.todayIso(), type: k === 'sav' ? 'Savings' : 'Spend', category: k === 'sav' ? 'Financial Commitments' : '', subgroup: k === 'sav' ? 'Savings & Investments' : '', item: '', qty: '', unit: '', amount: '', shop: '', shopType: '', forWhom: 'Family', paidBy: me, mode, paidFrom: pickAccount('', me, mode, 'log'), billId: '', notes: '' }; };
    const paint = () => {
      seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.k === st.kind)));
      if (!st.drafts.length) st.drafts = [blank(st.kind)];
      list.replaceChildren(...st.drafts.map((d, i) => draftForm(d, st.drafts.length > 1 ? () => { st.drafts.splice(i, 1); paint(); } : null, st.drafts.length > 1 ? i : null)));
      addMore.hidden = st.kind === 'bl';
      recent.replaceChildren();
      if (st.kind === 'exp' || st.kind === 'sav') {
        const c = {}; FF.D.log.filter((r) => r.kind === st.kind && r.paidBy === FF.cfg.me).slice(-400).forEach((r) => { const k = [r.item, r.category, r.subgroup, r.shop, r.shopType, r.type].join('|'); c[k] = (c[k] || 0) + 1; });
        Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, 10).forEach((k) => { const [item, category, subgroup, shop, shopType, type] = k.split('|'); const ch = el('button', 'chip small', item + (shop ? ' · ' + shop : '')); ch.onclick = () => { const d = blank(st.kind); Object.assign(d, { item, category, subgroup, shop, shopType, type }); const last = st.drafts[st.drafts.length - 1]; if (last && !last.amount && !last.item) st.drafts[st.drafts.length - 1] = d; else st.drafts.push(d); paint(); }; recent.append(ch); });
      }
    };
    const understand = () => { const text = ta.value.trim(); if (!text) { ta.focus(); return; } const r = FF.parseSpeech(text); st.kind = r.kind; st.drafts = r.drafts; paint(); FF.toast('Check the details, then Save'); };
    mic.onclick = () => FF.listen(mic, ta, understand); go.onclick = understand;
    addMore.onclick = () => { st.drafts.push(blank(st.kind)); paint(); };
    save.onclick = async () => {
      const bad = st.drafts.find((d) => !(parseFloat(d.amount) > 0) || (d.kind !== 'bl' && !d.date));
      if (bad) { FF.toast('Every entry needs an amount and a date'); return; }
      if (st.drafts.some((d) => (d.kind === 'exp' || d.kind === 'sav') && !d.category)) { FF.toast('Pick a category (or an item from the list)'); return; }
      save.disabled = true; save.textContent = 'Saving…';
      const rows = st.drafts.map(toRow); const n = await FF.saveRows(rows); save.disabled = false; save.textContent = 'Save to sheet';
      if (n >= 0) { FF.closeSheet(); FF.toast(n ? 'Saved ' + n + (n === 1 ? ' entry' : ' entries') + ' to the sheet ✓' : 'Saved on the phone – it will go to the sheet when online'); }
    };
    paint();
    if (preset && preset.listen) setTimeout(() => mic.click(), 250);
  });

  /* ---------- editing an existing row ---------- */
  FF.openEditor = (r) => FF.openSheet('Edit entry', (b) => {
    const d = fromRow(r); b.append(draftForm(d, null, null));
    const save = el('button', 'btn', 'Save changes'); b.append(save);
    save.onclick = async () => {
      if (!(parseFloat(d.amount) > 0)) { FF.toast('Amount is needed'); return; }
      save.disabled = true; const row = toRow(d);
      try {
        if (r.pending) { const o = FF.outbox.find((x) => x.id === r.pending); if (o) o.values = row.values; FF.saveOutbox(); }
        else await FF.api('update', { tab: row.tab, row: r.row, expect: r.raw.slice(0, 8), values: row.values });
        FF.toast('Updated ✓'); FF.closeSheet(); await FF.refresh(true);
      } catch (e) { if (FF.staleRow(e)) return; FF.toast(e.message, 5000); save.disabled = false; }
    };
  }, true);

  /* ---------- saving, with an offline outbox ---------- */
  FF.saveRows = async (rows) => {
    const stamp = Date.now();
    rows.forEach((r, i) => FF.outbox.push({ id: 'o' + stamp + '-' + i, tab: r.tab, values: r.values, at: new Date().toISOString() }));
    FF.saveOutbox();
    if (FF.D) { FF.build(FF.D.raw); FF.render(); }
    if (!FF.connected() || !navigator.onLine) return 0;
    const sent = await FF.syncOutbox();
    return sent;
  };
  FF.syncOutbox = async () => {
    if (!FF.outbox.length || !FF.connected() || FF._syncing) return 0;
    FF._syncing = true; let sent = 0;
    try {
      const tabs = FF.uniq(FF.outbox.map((o) => o.tab));
      for (const tab of tabs) {
        const batch = FF.outbox.filter((o) => o.tab === tab);
        await FF.api('add', { tab, rows: batch.map((o) => o.values), ids: batch.map((o) => o.id) });
        FF.outbox = FF.outbox.filter((o) => !batch.includes(o)); FF.saveOutbox(); sent += batch.length;
      }
    } catch (e) { FF.toast('Could not reach the sheet: ' + e.message + '. Saved on the phone for now.', 5000); }
    FF._syncing = false;
    if (sent) await FF.refresh(true);
    return sent;
  };
})(window.FF);
