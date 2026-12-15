/* Bill photos: take or pick a photo, the sheet's script has Google Drive read the text,
   and the app turns that text into an expense to check and save. The photo is kept in Drive. */
(function (FF) {
  const el = FF.el;
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const pad = (n) => String(n).padStart(2, '0');
  const year = (y) => (String(y).length === 2 ? 2000 + +y : +y);
  const okDate = (y, m, d) => {
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return '';
    const iso = y + '-' + pad(m) + '-' + pad(d); const t = new Date(iso + 'T12:00:00'); const now = Date.now();
    return t.getMonth() + 1 === m && t <= now + 864e5 && t > now - 2 * 365 * 864e5 ? iso : '';
  };
  const titleCase = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : s);

  /** Bill text → the details of one expense. */
  FF.readBill = (text) => {
    const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const low = lines.join('\n').toLowerCase();
    const nums = (l) => (l.replace(/(\d),(?=\d)/g, '$1').match(/\d+(?:\.\d{1,2})?/g) || []).map(Number).filter((n) => n > 0 && n < 1e7);

    // The amount: the last "grand total / net amount / total" line wins; sub-totals, tax and savings lines don't count.
    const ranks = [[/grand\s*total|net\s*(amount|amt|payable|total|bill|value)|amount\s*(payable|paid|due|to\s*pay)|total\s*(amount|amt|payable|due|value|rs|inr|₹)|bill\s*(amount|total)|to\s*pay|total\s*bill/i, 3], [/\btotal\b/i, 2], [/(^|\s)(rs\.?|inr|₹)\s*\d/i, 1]];
    const skip = /sub\s*-?\s*total|total\s*(qty|quantity|items?|no\b|savings?|discount|tax|gst|mrp)|you\s*saved|savings|discount|round\s*(off|ing)|change\s*due|tendered|balance\s*(return|change)|[csi]gst|gstin|\bmrp\b|\bhsn\b/i;
    let best = null;
    lines.forEach((l, i) => {
      if (skip.test(l)) return;
      for (const [re, w] of ranks) {
        if (!re.test(l)) continue;
        let n = nums(l.replace(re, ' ')); if (!n.length && lines[i + 1] && !skip.test(lines[i + 1])) n = nums(lines[i + 1]);
        if (n.length) { const v = n[n.length - 1]; const score = w * 10 + i / lines.length; if (!best || score > best.score) best = { v, score }; }
        break;
      }
    });
    if (!best) { const dec = lines.flatMap((l) => (skip.test(l) ? [] : (l.replace(/(\d),(?=\d)/g, '$1').match(/\d+\.\d{2}\b/g) || []).map(Number))).filter((n) => n < 1e6); if (dec.length) best = { v: Math.max(...dec) }; }
    const amount = best ? Math.round(best.v * 100) / 100 : '';

    // The date: 15/12/2026, 15-12-26, 15 Dec 2026, Dec 15, 2026 or 2026-12-15 (day first, as on Indian bills).
    let date = ''; let m;
    const reNum = /\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/g;
    while (!date && (m = reNum.exec(low))) { let d = +m[1], mo = +m[2]; if (mo > 12 && d <= 12) [d, mo] = [mo, d]; date = okDate(year(m[3]), mo, d); }
    const reIso = /\b(20\d\d)[\-\/.](\d{1,2})[\-\/.](\d{1,2})\b/g;
    while (!date && (m = reIso.exec(low))) date = okDate(+m[1], +m[2], +m[3]);
    const reMon = /\b(\d{1,2})(?:st|nd|rd|th)?[\s\-\/.,]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-\/.,']*(\d{2,4})\b/g;
    while (!date && (m = reMon.exec(low))) date = okDate(year(m[3]), MON[m[2]], +m[1]);
    const reMon2 = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-.]*(\d{1,2})(?:st|nd|rd|th)?[\s,]+(\d{4})\b/g;
    while (!date && (m = reMon2.exec(low))) date = okDate(+m[3], MON[m[1]], +m[2]);

    // The shop: one already used in the sheet, else the bill's first line that looks like a name.
    const D = FF.D || { shops: [], modes: [] };
    const known = D.shops.filter((s) => s && s.length >= 3).sort((a, b) => b.length - a.length).find((s) => new RegExp('\\b' + s.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(low));
    const notName = /tax\s*invoice|invoice|receipt|cash\s*memo|\bbill\b|gst|welcome|thank|phone|\bph\b|tel|mobile|address|road|street|nagar|\bno\b|www|@|\d{4,}|customer|date|time|cashier/i;
    const guess = lines.slice(0, 6).find((l) => l.length >= 3 && l.length <= 40 && !notName.test(l) && (l.match(/[a-z]/gi) || []).length / l.length > 0.6);
    const shop = known || (guess ? titleCase(guess.replace(/[^\w&'. -]/g, '').trim()) : '');

    // How it was paid.
    const has = (re) => re.test(low);
    const kind = has(/\bupi\b|gpay|google\s*pay|phonepe|phone\s*pe|paytm|bhim|\bvpa\b/) ? 'upi' : has(/credit\s*card|debit\s*card|\bcard\b|visa|master\s*card|rupay|\bpos\b|amex/) ? 'card' : has(/\bcash\b/) ? 'cash' : '';
    const modes = D.modes || [];
    let mode = '';
    if (kind === 'card') mode = modes.find((x) => /credit/i.test(x) && has(/credit/)) || modes.find((x) => /debit/i.test(x) && has(/debit/)) || modes.find((x) => /card/i.test(x)) || 'Card';
    else if (kind) mode = modes.find((x) => x.toLowerCase() === kind) || modes.find((x) => x.toLowerCase().includes(kind)) || kind.toUpperCase().replace('CASH', 'Cash');

    const bm = lines.join('\n').match(/(?:bill|invoice|inv|receipt|order|txn|transaction)\s*(?:no|number|#|id)\.?\s*[:\-#]?\s*([A-Z0-9][A-Z0-9\/\-]{2,24})/i);
    // A few item words, used only to guess the category when the shop alone doesn't tell.
    const itemLines = lines.filter((l) => /[a-z]{3,}/i.test(l) && /\d/.test(l) && !skip.test(l) && !ranks[0][0].test(l) && !notName.test(l)).slice(0, 8).map((l) => l.replace(/[\d.,₹/%x*@-]+/gi, ' ').trim()).filter((l) => l.length >= 3);
    return { amount, date, shop, mode, billId: bm ? bm[1] : '', itemLines };
  };

  const HINTS = [
    [/restaurant|hotel|bhavan|bhawan|\bcafe|coffee|tiffin|biryani|dosa|idli|meals|bakery|sweets|swiggy|zomato|kitchen|dhaba|pizza|burger|juice/, /food.*(outside|out|dining|restaurant|delivery)|eating out|restaurant|dining/i],
    [/pharma|medical|chemist|hospital|clinic|\btab\b|tablet|syrup|capsule|\d\s*mg\b|apollo|medplus/, /health|medic/i],
    [/petrol|diesel|fuel|indian\s*oil|iocl|bharat\s*petroleum|bpcl|hpcl|\bshell\b|nayara/, /fuel/i],
    [/electricity|tneb|tangedco|eb\s*bill/, /electric/i],
    [/recharge|airtel|\bjio\b|broadband|\bdth\b|tata\s*play|\bvi\b/, /telecom|mobile|internet/i],
    [/temple|pooja|puja|archana/, /pooja|relig/i],
    [/uber|\bola\b|rapido|taxi|metro|\bbus\b|irctc|railway/, /travel|commute|transport/i],
    [/cinema|\bpvr\b|inox|theatre|movie/, /entertain|movie|outing/i],
    [/diaper|pampers|huggies|baby/, /baby|child/i],
    [/supermarket|\bmart\b|grocer|provision|dal\b|rice|atta|\boil\b|milk|vegetable|onion|tomato|reliance\s*(smart|fresh)|more\s*retail|dmart/, /grocer/i],
  ];

  /** Bill details → an expense draft, filled in like a spoken entry (category from the shop's history or the items). */
  FF.billDraft = (bill, photoUrl) => {
    const say = (extra) => [bill.shop ? 'at ' + bill.shop.toLowerCase() : '', extra || '', bill.amount || '', bill.mode ? 'by ' + bill.mode.toLowerCase() : ''].join(' ').trim();
    let d = FF.parseSpeech(say(), 'exp').drafts[0];
    if (!d.category || d.category === 'Miscellaneous') {
      for (const line of bill.itemLines) { const t = FF.parseSpeech(say(line.toLowerCase()), 'exp').drafts[0]; if (t.category && t.category !== 'Miscellaneous') { d = t; break; } }
    }
    if (!d.category || d.category === 'Miscellaneous') {
      // Common kinds of bill → the family's own category for them.
      const all = (bill.shop + ' ' + bill.itemLines.join(' ')).toLowerCase(); const D = FF.D;
      const hint = HINTS.find(([re]) => re.test(all));
      const c = hint && (D.catalog.find((x) => hint[1].test(x.category + ' ' + x.subgroup)) || D.log.find((x) => hint[1].test(x.category + ' ' + x.subgroup)));
      if (c) {
        const used = {}; D.log.filter((r) => r.category === c.category && r.subgroup === c.subgroup).forEach((r) => { used[r.item] = (used[r.item] || 0) + 1; });
        const item = Object.keys(used).sort((a, b) => used[b] - used[a])[0] || c.item;
        Object.assign(d, { category: c.category, subgroup: c.subgroup, item });
      } else d.item = bill.itemLines.length ? titleCase(bill.itemLines[0].slice(0, 40)) : 'Bill';
    }
    if (bill.shop && !d.shop) d.shop = bill.shop;
    if (bill.mode) d.mode = bill.mode;
    d.amount = bill.amount; d.date = bill.date || FF.todayIso(); d.billId = bill.billId || '';
    d.notes = '📷 Bill photo' + (photoUrl ? ': ' + photoUrl : '');
    return d;
  };

  /** Makes the photo small enough to send quickly but sharp enough to read. */
  const shrink = (file) => new Promise((res, rej) => {
    const u = URL.createObjectURL(file); const img = new Image();
    img.onload = () => { const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.85).split(',')[1]); };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Could not open that photo')); };
    img.src = u;
  });

  /** The two photo buttons in the Add sheet. onRead(draft, text) fills the form. */
  FF.photoRow = (onRead) => {
    const row = el('div', 'photo-row');
    const mk = (label, capture) => {
      const inp = el('input'); inp.type = 'file'; inp.accept = 'image/*'; if (capture) inp.setAttribute('capture', 'environment'); inp.hidden = true;
      const b = el('button', 'btn sec', label); b.type = 'button'; b.onclick = () => { inp.value = ''; inp.click(); };
      inp.onchange = () => { if (inp.files && inp.files[0]) go(inp.files[0]); };
      row.append(b, inp); return b;
    };
    const cam = mk('📷 Photo of bill', true), gal = mk('🖼 From gallery', false);
    const go = async (file) => {
      if (!FF.connected()) { FF.toast('Sign in first (⚙️ Settings) – reading bills needs the sheet'); return; }
      if (!navigator.onLine) { FF.toast('Reading a bill needs the internet. Try again when online.'); return; }
      cam.disabled = gal.disabled = true; const was = cam.textContent; cam.textContent = 'Reading the bill…';
      try {
        const image = await shrink(file);
        const r = await FF.api('scan', { image, mime: 'image/jpeg' });
        const bill = FF.readBill(r.text);
        onRead(FF.billDraft(bill, r.photo), r.text || '', bill);
        FF.toast(!r.text ? 'Couldn’t read the text – fill in the details (the photo is saved)' : bill.amount ? 'Check the details, then Save' : 'Couldn’t find the total – please type the amount', 4000);
      } catch (e) { FF.toast(e.message, 5000); }
      cam.disabled = gal.disabled = false; cam.textContent = was;
    };
    return row;
  };
})(window.FF);
