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
  const syncLine = () => {
    const s = document.getElementById('syncLine'); const at = FF.LS.get('fetchedAt', null);
    const live = FF.connected() && navigator.onLine && FF._liveOk;
    s.classList.toggle('live', !!live);
    s.textContent = (FF.cfg.demo ? 'Demo data · ' : '') + (!FF.connected() ? 'Not connected · open Settings' : (live ? 'Live · ' : '') + (at ? 'synced ' + new Date(at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : 'not synced yet') + (FF.outbox.length ? ' · ' + FF.outbox.length + ' waiting' : '') + (navigator.onLine ? '' : ' · offline'));
  };
  FF.syncLine = syncLine;
  FF.refresh = async (quiet) => {
    const btn = document.getElementById('refreshBtn');
    if (!FF.connected()) { if (!FF.D) { FF.build({ log: [], income: [], bl: [], categories: [], lists: [] }); FF.render(); } syncLine(); return; }
    btn.classList.add('spin');
    try {
      const j = await FF.api('data');
      const raw = { log: j.log, income: j.income, bl: j.bl, categories: j.categories, lists: j.lists };
      FF.LS.set(FF.cfg.demo ? 'demoCache' : 'cache', raw); FF.LS.set('fetchedAt', j.fetchedAt || new Date().toISOString()); if (j.backupTo) FF.LS.set('backupTo', j.backupTo); if (j.driveFolder) FF.LS.set('driveFolder', j.driveFolder);
      const moved = FF.ver !== j.v; FF.ver = j.v; FF._liveOk = true;
      // In the Android app: give the home-screen widget the connection once, then nudge it on every change.
      if (window.AndroidApp && !FF.cfg.demo) { try { if (FF._toldNative !== FF.cfg.url + FF.cfg.key) { AndroidApp.connection(FF.cfg.url, FF.cfg.key); FF._toldNative = FF.cfg.url + FF.cfg.key; } else if (moved) AndroidApp.changed(); } catch (e) {} }
      FF.build(raw); FF.render(); if (!quiet) FF.toast('Up to date');
    } catch (e) { if (!quiet || !FF.D) FF.toast(e.message, 5000); }
    btn.classList.remove('spin'); syncLine();
  };
  document.getElementById('refreshBtn').onclick = async () => { await FF.syncOutbox(); FF.refresh(); };
  window.addEventListener('online', async () => { syncLine(); await FF.syncOutbox(); });
  window.addEventListener('offline', syncLine);

  /* ---------------- live updates from the other phones ----------------
     Every few seconds while the app is on screen, ask the sheet for its change fingerprint
     (a tiny request). Only when it moved – someone added, edited or deleted anything,
     here, on another phone or in the sheet itself – is the full data loaded again. */
  const LIVE_MS = 8000, FULL_MS = 5 * 60e3;
  let liveBusy = false;
  FF.checkLive = async () => {
    if (liveBusy || document.hidden || !FF.connected() || !navigator.onLine || FF._syncing) return;
    liveBusy = true;
    try {
      if (FF.outbox.length) await FF.syncOutbox();
      const at = FF.LS.get('fetchedAt', null);
      const { v } = await FF.api('version'); FF._liveOk = true;
      if (FF.ver == null || v !== FF.ver || !at || Date.now() - new Date(at) > FULL_MS) {
        const before = FF.ver; const n0 = FF.D ? FF.D.log.length + FF.D.income.length : 0;
        await FF.refresh(true);
        if (before != null && v !== before && !FF._selfWrite) { const d = (FF.D ? FF.D.log.length + FF.D.income.length : 0) - n0; FF.toast(d > 0 ? '↻ ' + d + ' new ' + (d === 1 ? 'entry' : 'entries') + ' from another device' : '↻ Updated from another device', 3000); }
      }
    } catch (e) { FF._liveOk = false; }
    FF._selfWrite = false; liveBusy = false; syncLine();
  };
  setInterval(FF.checkLive, LIVE_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) FF.checkLive(); });
  window.addEventListener('focus', () => FF.checkLive());
  // In demo mode two tabs share the same pretend sheet, so changes show up across tabs at once.
  window.addEventListener('storage', (e) => { if (FF.cfg.demo && e.key === 'ff.demoV') FF.checkLive(); });

  /** Another device changed or removed the row first: show the latest instead of an error. */
  FF.staleRow = (e) => {
    if (!/changed in the sheet/i.test(e && e.message)) return false;
    FF.closeSheet(); FF.toast('Someone changed that entry on another device a moment ago – here is the latest. Try again if needed.', 5000); FF.refresh(true);
    return true;
  };

  /* ---------------- settings ---------------- */
  FF.openSettings = () => FF.openSheet('Settings & backup', (b) => {
    const c1 = el('div', 'card'); c1.append(el('h3', '', 'Your Google Sheet'), el('p', 'note', 'Paste the web-app link and key from the Apps Script set-up (see the guide). They stay on this phone only.'));
    const url = Object.assign(el('input', 'inp'), { placeholder: 'https://script.google.com/macros/s/…/exec', value: FF.cfg.url }); const key = Object.assign(el('input', 'inp'), { placeholder: 'App key', value: FF.cfg.key }); key.style.marginTop = '8px';
    const test = el('button', 'btn'); test.textContent = 'Connect'; test.style.cssText = 'margin-top:10px;width:100%'; const res = el('div', 'note');
    test.onclick = async () => { FF.cfg.url = url.value.trim(); FF.cfg.key = key.value.trim(); FF.cfg.demo = false; FF.saveCfg(); res.textContent = 'Checking…'; try { const j = await FF.api('ping'); res.textContent = '✓ Connected to “' + j.sheet + '”. Backups go to ' + j.backupTo + '.'; FF.LS.set('backupTo', j.backupTo); FF.D = null; await FF.refresh(); await FF.syncOutbox(); } catch (e) { res.textContent = '✗ ' + e.message; } };
    c1.append(url, key, test, res);
    if (FF.cfg.url && FF.cfg.key && !FF.cfg.demo) {
      const link = el('button', 'btn sec'); link.textContent = '📲 Link another phone'; link.style.cssText = 'margin-top:8px;width:100%';
      link.onclick = async () => {
        const u = location.origin + location.pathname + '#connect=' + btoa(JSON.stringify({ u: FF.cfg.url, k: FF.cfg.key }));
        const text = 'Open this on the other phone to connect it to our Family finances sheet: ' + u;
        try { if (navigator.share) await navigator.share({ title: 'Family finances', text }); else { await navigator.clipboard.writeText(u); FF.toast('Link copied – send it to the other phone', 4000); } } catch (e) { if (e && e.name !== 'AbortError') prompt('Copy this link to the other phone:', u); }
      };
      c1.append(link, el('p', 'note', 'The link carries the app key, so send it only to family. Anyone with it can read and change the sheet through the app. Running resetKey in Apps Script cancels every link.'));
    }
    b.append(c1);

    const c2 = el('div', 'card'); c2.append(el('h3', '', 'You and your voice'));
    const g = el('div', 'fgrid'); g.style.marginTop = '10px';
    const who = el('select', 'sel'); FF.uniq(['Naren', 'Ilakkiya'].concat(FF.D ? FF.D.payers.concat(FF.D.earners) : [])).forEach((p) => who.append(new Option('I am ' + p, p))); who.value = FF.cfg.me; who.onchange = () => { FF.cfg.me = who.value; FF.saveCfg(); };
    const lang = el('select', 'sel'); [['en-IN', 'English (India)'], ['ta-IN', 'தமிழ் Tamil'], ['en-GB', 'English (UK)'], ['en-US', 'English (US)'], ['hi-IN', 'हिन्दी Hindi']].forEach(([v, l]) => lang.append(new Option(l, v))); lang.value = FF.cfg.lang; lang.onchange = () => { FF.cfg.lang = lang.value; FF.saveCfg(); };
    g.append(who, lang); c2.append(g, el('p', 'note', '“I am” fills Paid by / Earner when you don’t say a name. English (India) understands mixed Tamil-English like “kaikari 200” or “paal 60” best.'));
    const dev = Object.assign(el('input', 'inp'), { placeholder: 'Name of this device, e.g. Naren’s phone', value: FF.cfg.device }); dev.style.marginTop = '8px';
    dev.onchange = () => { FF.cfg.device = dev.value.trim() || FF.cfg.device; FF.saveCfg(); FF.toast('This device is “' + FF.cfg.device + '”'); };
    c2.append(dev, el('p', 'note', 'Shown next to each change in the Drive journal, so you can see which phone made it.'));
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

    const cd = el('div', 'card'); cd.append(el('h3', '', 'Google Drive backup'));
    cd.append(el('p', 'note', 'Every entry goes straight into your Google Sheet, which lives in your Google Drive, the moment you save it. On top of that, every add, edit and delete made from the app is written straight away to a separate “app journal” spreadsheet (with the old values, so a mistake can be undone), and a dated .xlsx copy of the whole sheet is saved there every night (the last 60 are kept).'));
    const folder = FF.LS.get('driveFolder', '');
    if (folder) { const a = el('a', 'btn sec'); a.href = folder; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Open the backup folder in Drive'; a.style.cssText = 'display:block;text-align:center;width:100%;text-decoration:none;margin-top:8px'; cd.append(a); }
    const snap = el('button', 'btn'); snap.textContent = 'Save a copy to Drive now'; snap.style.cssText = 'margin-top:8px;width:100%';
    snap.onclick = async () => { snap.disabled = true; snap.textContent = 'Saving…'; try { const j = await FF.api('snapshot'); if (j.folder) FF.LS.set('driveFolder', j.folder); FF.toast('Saved ' + j.file + ' to Drive', 4000); } catch (e) { FF.toast(e.message, 5000); } snap.disabled = false; snap.textContent = 'Save a copy to Drive now'; };
    cd.append(snap); b.append(cd);

    const c4 = el('div', 'card'); c4.append(el('h3', '', 'This phone'));
    c4.append(el('p', 'note', FF.outbox.length ? FF.outbox.length + ' entries are saved on the phone and not yet in the sheet.' : 'Nothing waiting to be sent.'));
    if (FF.outbox.length) { const s = el('button', 'btn'); s.textContent = 'Send them now'; s.style.width = '100%'; s.onclick = async () => { const n = await FF.syncOutbox(); FF.toast(n ? 'Sent ' + n : 'Not sent'); FF.openSettings(); }; c4.append(s); }
    const demo = el('button', 'btn sec'); demo.textContent = FF.cfg.demo ? 'Leave demo mode' : 'Try with demo data'; demo.style.cssText = 'margin-top:8px;width:100%';
    demo.onclick = async () => { FF.cfg.demo = !FF.cfg.demo; FF.saveCfg(); FF.D = null; FF.closeSheet(); boot(); };
    c4.append(demo);
    if (!window.AndroidApp && /Android/.test(navigator.userAgent)) {
      const apk = el('a', 'btn'); apk.href = 'https://github.com/ilakkiyagpi-sketch/family-finances/releases/download/app-latest/family-finances.apk'; apk.textContent = 'Get the Android app (with widgets)';
      apk.style.cssText = 'display:block;text-align:center;width:100%;text-decoration:none;margin-top:8px'; c4.append(apk);
    }
    if (window.AndroidApp) c4.append(el('p', 'note', 'Android app ' + (AndroidApp.version ? AndroidApp.version() : '') + '. Long-press your Home screen → Widgets → Family finances to add “Month at a glance” and the “Add entry” key.'));
    else if (FF._installEvt) { const ins = el('button', 'btn'); ins.textContent = 'Install on this phone'; ins.style.cssText = 'margin-top:8px;width:100%'; ins.onclick = async () => { FF._installEvt.prompt(); FF._installEvt = null; }; c4.append(ins); }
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

  /* A link from "Link another phone": #connect=<url and key>. Read it, forget it from the address bar, connect. */
  const takeConnectLink = async () => {
    const m = /^#connect=(.+)$/.exec(location.hash); if (!m) return;
    history.replaceState(null, '', location.pathname + '#home'); FF.tab = 'home';
    const old = Object.assign({}, FF.cfg);
    try {
      const { u, k } = JSON.parse(atob(decodeURIComponent(m[1])));
      if (!/^https:\/\/script\.google\.com\//.test(u) || !k) throw new Error('bad link');
      FF.cfg.url = u; FF.cfg.key = k; FF.cfg.demo = false;
      const j = await FF.api('ping');
      FF.saveCfg(); FF.D = null; FF.LS.set('backupTo', j.backupTo);
      FF.toast('✓ Connected to “' + j.sheet + '”. Set your name in Settings.', 5000);
    } catch (e) { Object.assign(FF.cfg, old); FF.toast('That connect link did not work. Paste the link and key in Settings instead.', 6000); }
  };

  window.addEventListener('hashchange', async () => { if (/^#connect=/.test(location.hash)) { await takeConnectLink(); FF.render(); FF.refresh(true); } });

  const boot = async () => {
    await takeConnectLink();
    const cached = FF.LS.get(FF.cfg.demo ? 'demoCache' : 'cache', null);
    if (cached) FF.build(cached);
    FF.render(); syncLine();
    FF.refresh(true).then(() => FF.syncOutbox());
    if (new URLSearchParams(location.search).get('add') === '1') setTimeout(() => FF.openAdd({ listen: true }), 600);
  };
  boot();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})(window.FF);
