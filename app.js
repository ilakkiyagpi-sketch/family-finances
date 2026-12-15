/* Family finances app · navigation, sheets, settings, start-up */
'use strict';
(function (FF) {
  const { el } = FF;
  const TITLES = { home: 'Family finances', spend: 'Expenditure', income: 'Income', categories: 'Categories & trends', savings: 'Savings & deposits', people: 'Who spent, for whom', debts: 'Borrowing & Lending', entries: 'All entries', more: 'More' };
  FF.tab = (location.hash || '#home').slice(1); if (!FF.views[FF.tab]) FF.tab = 'home';
  FF.go = (tab) => { FF.tab = tab; history.replaceState(null, '', '#' + tab); FF.render(); window.scrollTo(0, 0); };
  FF.render = () => {
    const m = document.getElementById('view'); m.replaceChildren();
    document.getElementById('viewTitle').textContent = TITLES[FF.tab] || 'Family finances';
    const navTab = ['home', 'spend', 'income'].includes(FF.tab) ? FF.tab : 'more';
    document.querySelectorAll('.tabbar [data-tab]').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === navTab ? 'page' : 'false'));
    document.getElementById('filterbar').hidden = FF.tab === 'more' || FF.tab === 'debts';
    FF.drawFilterBar();
    if (!FF.D) { m.append(el('div', 'empty', 'Loading…')); return; }
    try { FF.views[FF.tab](m); } catch (e) { console.error(e); m.append(el('div', 'banner', 'Something went wrong drawing this screen: ' + e.message)); }
  };

  /* ---------------- bottom sheet with a back stack ---------------- */
  const stack = [];
  const wrap = document.getElementById('sheetWrap'), body = document.getElementById('sheetBody'), title = document.getElementById('sheetTitle'), prev = document.getElementById('sheetPrev');
  const show = () => { const top = stack[stack.length - 1]; title.textContent = top.title; body.replaceChildren(); body.scrollTop = 0; top.build(body); prev.hidden = stack.length < 2; wrap.hidden = false; FF._sheetOpen = true; document.body.style.overflow = 'hidden'; };
  FF.openSheet = (t, build, push) => { if (!push) stack.length = 0; stack.push({ title: t, build }); show(); };
  FF.closeSheet = () => { stack.length = 0; wrap.hidden = true; FF._sheetOpen = false; document.body.style.overflow = ''; if (FF._rec) FF._rec.stop(); };
  prev.onclick = () => { stack.pop(); if (stack.length) show(); else FF.closeSheet(); };
  document.getElementById('sheetClose').onclick = FF.closeSheet; document.getElementById('sheetBack').onclick = FF.closeSheet;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !wrap.hidden) FF.closeSheet(); });

  /* ---------------- data ---------------- */
  const syncLine = () => { const s = document.getElementById('syncLine'); const at = FF.LS.get('fetchedAt', null); s.textContent = FF.cfg.demo ? 'Demo data – not your sheet' : !FF.connected() ? 'Not connected · open Settings' : (at ? 'Synced ' + new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Not synced yet') + (FF.outbox.length ? ' · ' + FF.outbox.length + ' waiting' : '') + (navigator.onLine ? '' : ' · offline'); };
  FF.refresh = async (quiet) => {
    const btn = document.getElementById('refreshBtn');
    if (!FF.connected()) { if (!FF.D) { FF.build({ log: [], income: [], bl: [], categories: [], lists: [] }); FF.render(); } syncLine(); return; }
    btn.classList.add('spin');
    try {
      const j = await FF.api('data');
      const raw = { log: j.log, income: j.income, bl: j.bl, categories: j.categories, lists: j.lists };
      FF.LS.set(FF.cfg.demo ? 'demoCache' : 'cache', raw); FF.LS.set('fetchedAt', j.fetchedAt || new Date().toISOString()); if (j.backupTo) FF.LS.set('backupTo', j.backupTo);
      FF.build(raw); FF.render(); if (!quiet) FF.toast('Up to date');
    } catch (e) { if (!quiet || !FF.D) FF.toast(e.message, 5000); }
    btn.classList.remove('spin'); syncLine();
  };
  document.getElementById('refreshBtn').onclick = async () => { await FF.syncOutbox(); FF.refresh(); };
  window.addEventListener('online', async () => { syncLine(); await FF.syncOutbox(); });
  window.addEventListener('offline', syncLine);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && FF.connected()) { const at = FF.LS.get('fetchedAt', null); if (!at || Date.now() - new Date(at) > 5 * 60e3) FF.refresh(true); } });

  /* ---------------- settings ---------------- */
  FF.openSettings = () => FF.openSheet('Settings & backup', (b) => {
    const c1 = el('div', 'card'); c1.append(el('h3', '', 'Your Google Sheet'), el('p', 'note', 'Paste the web-app link and key from the Apps Script set-up (see the guide). They stay on this phone only.'));
    const url = Object.assign(el('input', 'inp'), { placeholder: 'https://script.google.com/macros/s/…/exec', value: FF.cfg.url }); const key = Object.assign(el('input', 'inp'), { placeholder: 'App key', value: FF.cfg.key }); key.style.marginTop = '8px';
    const test = el('button', 'btn'); test.textContent = 'Connect'; test.style.cssText = 'margin-top:10px;width:100%'; const res = el('div', 'note');
    test.onclick = async () => { FF.cfg.url = url.value.trim(); FF.cfg.key = key.value.trim(); FF.cfg.demo = false; FF.saveCfg(); res.textContent = 'Checking…'; try { const j = await FF.api('ping'); res.textContent = '✓ Connected to “' + j.sheet + '”. Backups go to ' + j.backupTo + '.'; FF.LS.set('backupTo', j.backupTo); FF.D = null; await FF.refresh(); await FF.syncOutbox(); } catch (e) { res.textContent = '✗ ' + e.message; } };
    c1.append(url, key, test, res); b.append(c1);

    const c2 = el('div', 'card'); c2.append(el('h3', '', 'You and your voice'));
    const g = el('div', 'fgrid'); g.style.marginTop = '10px';
    const who = el('select', 'sel'); FF.uniq(['Naren', 'Ilakkiya'].concat(FF.D ? FF.D.payers.concat(FF.D.earners) : [])).forEach((p) => who.append(new Option('I am ' + p, p))); who.value = FF.cfg.me; who.onchange = () => { FF.cfg.me = who.value; FF.saveCfg(); };
    const lang = el('select', 'sel'); [['en-IN', 'English (India)'], ['ta-IN', 'தமிழ் Tamil'], ['en-GB', 'English (UK)'], ['en-US', 'English (US)'], ['hi-IN', 'हिन्दी Hindi']].forEach(([v, l]) => lang.append(new Option(l, v))); lang.value = FF.cfg.lang; lang.onchange = () => { FF.cfg.lang = lang.value; FF.saveCfg(); };
    g.append(who, lang); c2.append(g, el('p', 'note', '“I am” fills Paid by / Earner when you don’t say a name. English (India) understands mixed Tamil-English like “kaikari 200” or “paal 60” best.'));
    b.append(c2);

    const c3 = el('div', 'card'); c3.append(el('h3', '', 'E-mail backups'));
    const bt = FF.LS.get('backupTo', '');
    c3.append(el('p', 'note', 'Every night at 10 PM (India time) the sheet e-mails a full .xlsx copy plus CSVs of Log, Income and Borrow & Lend' + (bt ? ' to ' + bt : '') + ', whenever something changed that day, and every Sunday regardless.'));
    const now = el('button', 'btn'); now.textContent = 'E-mail a backup now'; now.style.width = '100%';
    now.onclick = async () => { now.disabled = true; now.textContent = 'Sending…'; try { const j = await FF.api('backup'); FF.toast('Backup sent to ' + j.sentTo, 4000); } catch (e) { FF.toast(e.message, 5000); } now.disabled = false; now.textContent = 'E-mail a backup now'; };
    const em = Object.assign(el('input', 'inp'), { type: 'email', placeholder: 'Send backups to (comma-separate several)', value: bt }); em.style.marginTop = '10px';
    const emb = el('button', 'btn sec'); emb.textContent = 'Change backup address'; emb.style.cssText = 'margin-top:8px;width:100%';
    emb.onclick = async () => { try { const j = await FF.api('setBackupTo', { email: em.value }); FF.LS.set('backupTo', j.backupTo); FF.toast('Backups will go to ' + j.backupTo); } catch (e) { FF.toast(e.message, 5000); } };
    const csv = el('button', 'btn sec'); csv.textContent = 'Download everything as CSV'; csv.style.cssText = 'margin-top:8px;width:100%'; csv.onclick = () => FF.D && FF.downloadCSV(FF.D.income.concat(FF.D.log).sort(FF.byNewest));
    c3.append(now, em, emb, csv); b.append(c3);

    const c4 = el('div', 'card'); c4.append(el('h3', '', 'This phone'));
    c4.append(el('p', 'note', FF.outbox.length ? FF.outbox.length + ' entries are saved on the phone and not yet in the sheet.' : 'Nothing waiting to be sent.'));
    if (FF.outbox.length) { const s = el('button', 'btn'); s.textContent = 'Send them now'; s.style.width = '100%'; s.onclick = async () => { const n = await FF.syncOutbox(); FF.toast(n ? 'Sent ' + n : 'Not sent'); FF.openSettings(); }; c4.append(s); }
    const demo = el('button', 'btn sec'); demo.textContent = FF.cfg.demo ? 'Leave demo mode' : 'Try with demo data'; demo.style.cssText = 'margin-top:8px;width:100%';
    demo.onclick = async () => { FF.cfg.demo = !FF.cfg.demo; FF.saveCfg(); FF.D = null; FF.closeSheet(); boot(); };
    c4.append(demo);
    if (FF._installEvt) { const ins = el('button', 'btn'); ins.textContent = 'Install on this phone'; ins.style.cssText = 'margin-top:8px;width:100%'; ins.onclick = async () => { FF._installEvt.prompt(); FF._installEvt = null; }; c4.append(ins); }
    else c4.append(el('p', 'note', 'To install: Android Chrome → ⋮ menu → “Add to Home screen / Install app”. iPhone Safari → Share → “Add to Home Screen”.'));
    b.append(c4);
  });

  /* ---------------- wiring ---------------- */
  document.querySelectorAll('.tabbar [data-tab]').forEach((b) => (b.onclick = () => FF.go(b.dataset.tab)));
  document.getElementById('addBtn').onclick = () => (FF.D ? FF.openAdd({ listen: true }) : null);
  document.getElementById('settingsBtn').onclick = () => FF.openSettings();
  document.getElementById('periodBtn').onclick = () => FF.openPeriod();
  document.getElementById('filterBtn').onclick = () => FF.D && FF.openFilters();
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (FF._sheetOpen) return; FF.render(); }, 250); });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); FF._installEvt = e; });

  const boot = () => {
    const cached = FF.LS.get(FF.cfg.demo ? 'demoCache' : 'cache', null);
    if (cached) FF.build(cached);
    FF.render(); syncLine();
    FF.refresh(true).then(() => FF.syncOutbox());
    if (new URLSearchParams(location.search).get('add') === '1') setTimeout(() => FF.openAdd({ listen: true }), 600);
  };
  boot();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})(window.FF);
