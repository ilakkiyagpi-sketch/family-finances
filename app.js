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
    s.onclick = () => { if (FF.cfg.demo || !FF.connected()) FF.openSettings(); }; s.style.cursor = FF.cfg.demo || !FF.connected() ? 'pointer' : '';
    s.textContent = (FF.cfg.demo ? 'DEMO data · tap to sign in · ' : '') + (!FF.connected() ? 'Not signed in · tap to sign in' : (live ? 'Live · ' : '') + (at ? 'synced ' + new Date(at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : 'not synced yet') + (FF.outbox.length ? ' · ' + FF.outbox.length + ' waiting' : '') + (navigator.onLine ? '' : ' · offline'));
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
      if (window.AndroidApp && !FF.cfg.demo) { try { const cred = FF.cfg.session ? 's:' + FF.cfg.session : FF.cfg.key; if (FF._toldNative !== FF.cfg.url + cred) { AndroidApp.connection(FF.cfg.url, cred); FF._toldNative = FF.cfg.url + cred; } else if (moved) AndroidApp.changed(); } catch (e) {} }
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

  /* ---------------- account: Google sign-in ---------------- */
  const wide = (b) => { b.style.cssText = 'margin-top:8px;width:100%'; return b; };
  const linkBtn = (text, href) => { const a = el('a', 'btn sec'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = text; a.style.cssText = 'display:block;text-align:center;width:100%;text-decoration:none;margin-top:8px'; return a; };
  const ago = (t) => { const m = Math.round((Date.now() - t) / 6e4); return m < 2 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) === 1 ? '1 day ago' : Math.round(m / 1440) + ' days ago'; };

  const loadGIS = () => new Promise((res, rej) => {
    if (window.google && google.accounts && google.accounts.id) return res();
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load Google sign-in. Check the connection.')); document.head.append(s);
  });

  /** Draws the "Sign in with Google" button: Google's own on the web, the phone's own in the Android app. */
  FF.googleButton = async (box, clientId) => {
    box.replaceChildren();
    if (window.AndroidApp) {
      if (!AndroidApp.googleSignIn) { box.append(el('p', 'note', 'This version of the Android app can’t sign in with Google yet. Install the latest one from the link in the guide, then come back here.')); return; }
      const g = wide(el('button', 'btn gbtn', 'Sign in with Google')); g.onclick = () => AndroidApp.googleSignIn(clientId); box.append(g); return;
    }
    try {
      await loadGIS();
      google.accounts.id.initialize({ client_id: clientId, callback: (r) => FF.signIn(r.credential), ux_mode: 'popup', use_fedcm_for_prompt: true });
      google.accounts.id.renderButton(box, { theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', width: Math.min(400, Math.max(220, box.clientWidth || 300)) });
    } catch (e) { box.append(el('p', 'note', '✗ ' + e.message)); }
  };
  FF.nativeGoogle = (token, err) => { if (token) FF.signIn(token); else if (err && err !== 'cancelled') FF.toast('Google sign-in: ' + err, 5000); };

  FF.signIn = async (idToken) => {
    try {
      FF.toast('Signing in…', 2000);
      const j = await FF.api('login', { idToken, device: FF.cfg.device });
      Object.assign(FF.cfg, { session: j.session, email: j.email, name: j.name, picture: j.picture || '', owner: !!j.owner, key: '', demo: false });
      const first = String(j.givenName || j.name || '').toLowerCase();
      const match = FF.uniq(['Naren', 'Ilakkiya'].concat(FF.D ? FF.D.payers.concat(FF.D.earners) : [])).find((p) => first && (p.toLowerCase().startsWith(first) || first.startsWith(p.toLowerCase())));
      if (match) FF.cfg.me = match;
      FF.saveCfg(); FF._toldNative = null;
      FF.toast('✓ Signed in as ' + j.email, 3500);
      FF.D = null; await FF.refresh(true); await FF.syncOutbox();
      if (FF._sheetOpen) FF.openSettings();
    } catch (e) { FF.toast(e.message, 7000); }
  };

  /** This device lost its sign-in (signed out elsewhere, or removed from the family). */
  FF.signedOut = (why) => { FF.toast((why || 'Signed out') + ' Open Settings to sign in.', 6000); FF._liveOk = false; syncLine(); };

  const signOutHere = async () => {
    if (FF.outbox.length && !confirm(FF.outbox.length + ' entries on this phone have not reached the sheet yet and will be lost. Sign out anyway?')) return;
    try { if (FF.cfg.session) await FF.api('logout'); } catch (e) {}
    Object.assign(FF.cfg, { session: '', key: '', email: '', name: '', picture: '', owner: false }); FF.saveCfg();
    ['cache', 'fetchedAt', 'backupTo', 'driveFolder'].forEach((k) => localStorage.removeItem('ff.' + k));
    FF.outbox = []; FF.saveOutbox(); FF.D = null; FF.ver = null;
    try { if (window.AndroidApp) AndroidApp.connection('', ''); } catch (e) {}
    FF.toast('Signed out. This phone no longer holds the family’s figures.', 4000); FF.refresh(true); FF.openSettings();
  };

  const accountCard = () => {
    const c = el('div', 'card'); c.append(el('h3', '', 'Your account'));
    if (FF.cfg.demo) {
      c.append(el('p', 'note', 'You are looking at DEMO data (made-up figures), not the family sheet.'));
      const leave = wide(el('button', 'btn', 'Leave demo and sign in with Google'));
      leave.onclick = () => { FF.cfg.demo = false; if (!FF.cfg.url && window.FF_CONFIG) FF.cfg.url = FF_CONFIG.scriptUrl || ''; FF.saveCfg(); FF.D = null; FF.LS.set('cache', null); FF.closeSheet(); FF.refresh(true); setTimeout(() => FF.openSettings(), 250); };
      c.append(leave); return c;
    }
    if (FF.cfg.session) {
      const who = el('div', 'who');
      const av = el('span', 'avatar'); if (FF.cfg.picture) { const i = el('img'); i.src = FF.cfg.picture; i.alt = ''; i.referrerPolicy = 'no-referrer'; av.append(i); } else av.textContent = (FF.cfg.name || FF.cfg.email || '?').trim()[0].toUpperCase();
      const t = el('div'); t.append(el('div', 'wn', FF.cfg.name || FF.cfg.email), el('div', 'note', FF.cfg.email + (FF.cfg.owner ? ' · owner' : ' · family member')));
      who.append(av, t); c.append(who);
      c.append(el('p', 'note', 'Signed in with Google. Everything you add is saved to the family sheet straight away, and any phone signed in to the family sees it within seconds.'));
      const link = wide(el('button', 'btn sec', '📲 Set up another phone')); link.onclick = shareLink; c.append(link);
      const out = wide(el('button', 'btn sec', 'Sign out of this phone')); out.onclick = signOutHere; c.append(out);
      return c;
    }
    // not signed in
    const preset = window.FF_CONFIG && FF_CONFIG.scriptUrl;
    c.append(el('p', 'note', preset ? 'Sign in with the Google account the family uses for the sheet.' : 'Paste the sheet’s web-app link (from the set-up guide), then sign in with your Google account.'));
    const url = Object.assign(el('input', 'inp'), { placeholder: 'https://script.google.com/macros/s/…/exec', value: FF.cfg.url }); if (preset) url.hidden = true;
    const box = el('div', 'gbox'); const res = el('div', 'note');
    const go = wide(el('button', 'btn', 'Continue')); if (preset) go.hidden = true;
    const prepare = async () => {
      const u = url.value.trim(); if (!/^https:\/\/script\.google\.com\//.test(u)) { res.textContent = 'That doesn’t look like the sheet’s web-app link.'; return; }
      FF.cfg.url = u; FF.cfg.demo = false; FF.saveCfg(); res.textContent = 'Checking…';
      try {
        const j = await FF.api('config'); res.textContent = 'Sheet: “' + j.sheet + '”';
        if (j.clientId) { go.hidden = true; await FF.googleButton(box, j.clientId); }
        else { res.textContent = 'Google sign-in isn’t switched on in the sheet script yet (GOOGLE_CLIENT_ID). The owner can still connect with the app key below.'; keyWrap.hidden = false; }
      } catch (e) { res.textContent = '✗ ' + e.message; }
    };
    go.onclick = prepare;
    // owner's fallback: the app key from the script's set-up log
    const keyWrap = el('div'); keyWrap.hidden = !FF.cfg.key;
    const key = Object.assign(el('input', 'inp'), { placeholder: 'App key (owner only)', value: FF.cfg.key }); key.style.marginTop = '8px';
    const kb = wide(el('button', 'btn sec', 'Connect with the app key'));
    kb.onclick = async () => { FF.cfg.url = url.value.trim(); FF.cfg.key = key.value.trim(); FF.cfg.session = ''; FF.saveCfg(); res.textContent = 'Checking…'; try { const j = await FF.api('ping'); FF.cfg.owner = !!j.owner; FF.cfg.email = j.email || ''; FF.saveCfg(); res.textContent = '✓ Connected to “' + j.sheet + '”.'; FF.D = null; await FF.refresh(); await FF.syncOutbox(); FF.openSettings(); } catch (e) { res.textContent = '✗ ' + e.message; } };
    keyWrap.append(key, kb);
    const alt = el('button', 'link', 'Use the app key instead'); alt.onclick = () => { keyWrap.hidden = false; alt.hidden = true; };
    c.append(url, go, box, res, keyWrap, alt);
    if (FF.cfg.key) { c.insertBefore(el('p', 'banner info', 'Connected with the app key. Sign in with Google to give this phone its own sign-in.'), url); }
    if (FF.cfg.url) setTimeout(prepare, 0);
    return c;
  };

  const shareLink = async () => {
    const u = location.origin + location.pathname + '#connect=' + btoa(JSON.stringify({ u: FF.cfg.url }));
    const text = 'Family finances: open this on your phone and sign in with your Google account: ' + u;
    try { if (navigator.share) await navigator.share({ title: 'Family finances', text }); else { await navigator.clipboard.writeText(u); FF.toast('Link copied – send it to the other phone', 4000); } } catch (e) { if (e && e.name !== 'AbortError') prompt('Copy this link to the other phone:', u); }
  };

  /* ---------------- owner: family members and devices ---------------- */
  const familyCard = () => {
    const c = el('div', 'card'); c.append(el('h3', '', 'Family members'), el('p', 'note', 'Only these Google accounts (and the owner) can sign in. Removing someone signs out all their phones.'));
    const list = el('div', 'plist'); c.append(list);
    const draw = (owner, members) => {
      list.replaceChildren();
      const row = (email, label, removable) => { const r = el('div', 'prow'); const t = el('div'); t.append(el('div', 'wn', email), el('div', 'note', label)); r.append(t); if (removable) { const x = el('button', 'btn sec small', 'Remove'); let armed = false; x.onclick = async () => { if (!armed) { armed = true; x.textContent = 'Tap to confirm'; setTimeout(() => { armed = false; x.textContent = 'Remove'; }, 3000); return; } x.disabled = true; try { const j = await FF.api('removeMember', { email }); draw(owner, j.members); FF.toast(email + ' removed'); } catch (e) { FF.toast(e.message, 5000); x.disabled = false; } }; r.append(x); } list.append(r); };
      row(owner, 'Owner', false); members.filter((m) => m !== owner).forEach((m) => row(m, 'Family member', true));
    };
    FF.api('members').then((j) => draw(j.owner, j.members)).catch((e) => list.append(el('div', 'note', '✗ ' + e.message)));
    const add = Object.assign(el('input', 'inp'), { type: 'email', placeholder: 'Add a Google account, e.g. name@gmail.com' }); add.style.marginTop = '8px';
    const ab = wide(el('button', 'btn sec', 'Add to the family'));
    ab.onclick = async () => { try { const j = await FF.api('addMember', { email: add.value }); add.value = ''; FF.api('members').then((k) => draw(k.owner, j.members)); FF.toast('Added – they can sign in now'); } catch (e) { FF.toast(e.message, 5000); } };
    c.append(add, ab); return c;
  };

  const devicesCard = () => {
    const c = el('div', 'card'); c.append(el('h3', '', 'Signed-in phones'), el('p', 'note', 'Every phone or computer signed in to the family sheet. Sign out any you no longer use or have lost.'));
    const list = el('div', 'plist'); c.append(list);
    const draw = (devs) => {
      list.replaceChildren(); if (!devs.length) list.append(el('div', 'note', 'No phones signed in with Google yet.'));
      devs.forEach((d) => { const r = el('div', 'prow'); const t = el('div'); t.append(el('div', 'wn', (d.device || 'Phone') + (d.thisDevice ? ' (this one)' : '')), el('div', 'note', d.email + ' · active ' + ago(d.lastSeen))); r.append(t);
        if (!d.thisDevice) { const x = el('button', 'btn sec small', 'Sign out'); x.onclick = async () => { x.disabled = true; try { await FF.api('signOutDevice', { id: d.id }); r.remove(); FF.toast('Signed out'); } catch (e) { FF.toast(e.message, 5000); x.disabled = false; } }; r.append(x); }
        list.append(r); });
    };
    FF.api('devices').then((j) => draw(j.devices)).catch((e) => list.append(el('div', 'note', '✗ ' + e.message)));
    return c;
  };

  /* ---------------- complete backups and restore ---------------- */
  const backupCard = () => {
    const c = el('div', 'card'); c.append(el('h3', '', 'Backups in Google Drive'));
    c.append(el('p', 'note', 'Every entry is saved into the family’s Google Sheet the moment it’s made. On top of that, about a minute after any change – from the app, the Claude chat or the sheet itself – a complete copy of the whole spreadsheet (every tab, formula and format) is saved to the Drive folder “Family finances backups”, plus one every night. Each change made in the app is also written to the app journal straight away.'));
    const folder = FF.LS.get('driveFolder', ''); if (folder) c.append(linkBtn('Open the backup folder in Drive', folder));
    const snap = wide(el('button', 'btn', 'Back up now')); c.append(snap);
    snap.onclick = async () => { snap.disabled = true; snap.textContent = 'Saving a complete copy…'; try { const j = await FF.api('snapshot'); if (j.folder) FF.LS.set('driveFolder', j.folder); FF.toast('✓ Complete copy saved to Drive', 4000); if (FF.cfg.owner || FF.cfg.demo) drawList(); } catch (e) { FF.toast(e.message, 5000); } snap.disabled = false; snap.textContent = 'Back up now'; };
    if (!(FF.cfg.owner || FF.cfg.demo)) return c;
    c.append(el('h3', 'sub', 'Restore'), el('p', 'note', 'Puts Log, Income, Borrow & Lend, Categories, Lists and Accounts back exactly as they were in a copy. A copy of how things are now is saved first, so a restore can be undone.'));
    const list = el('div', 'plist'); c.append(list);
    const drawList = () => FF.api('backups').then((j) => {
      list.replaceChildren(); if (j.folder) FF.LS.set('driveFolder', j.folder);
      if (!j.backups.length) { list.append(el('div', 'note', 'No copies yet – the first one is made a minute after the next change.')); return; }
      j.backups.slice(0, 12).forEach((k) => {
        const r = el('div', 'prow'); const t = el('div'); t.append(el('div', 'wn', new Date(k.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })), el('div', 'note', k.why + ' · ' + ago(k.at))); r.append(t);
        const x = el('button', 'btn sec small', 'Restore'); let armed = false;
        x.onclick = async () => {
          if (!armed) { armed = true; x.textContent = 'Tap again'; setTimeout(() => { armed = false; x.textContent = 'Restore'; }, 4000); return; }
          if (!confirm('Replace the sheet’s data with the copy from ' + new Date(k.at).toLocaleString('en-IN') + '? A copy of the current state is saved first.')) { armed = false; x.textContent = 'Restore'; return; }
          x.disabled = true; x.textContent = 'Restoring…';
          try { const j2 = await FF.api('restore', { id: k.id }); FF.toast('✓ Restored. Copy of the previous state: ' + j2.safetyCopy, 6000); FF.D = null; await FF.refresh(true); drawList(); } catch (e) { FF.toast(e.message, 6000); x.disabled = false; x.textContent = 'Restore'; }
        };
        r.append(x); list.append(r);
      });
    }).catch((e) => list.append(el('div', 'note', '✗ ' + e.message)));
    drawList(); return c;
  };

  /* ---------------- settings ---------------- */
  FF.openSettings = () => FF.openSheet('Settings & backup', (b) => {
    b.append(accountCard());
    if (FF.cfg.owner || FF.cfg.demo) b.append(familyCard(), devicesCard());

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
    c3.append(now, em, emb, csv); if (FF.connected()) b.append(c3);

    if (FF.connected()) b.append(backupCard());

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
      if (!/^https:\/\/script\.google\.com\//.test(u)) throw new Error('bad link');
      FF.cfg.url = u; FF.cfg.demo = false;
      if (k) { FF.cfg.key = k; const j = await FF.api('ping'); FF.LS.set('backupTo', j.backupTo); }
      else await FF.api('config');
      FF.saveCfg(); FF.D = null;
      if (k) FF.toast('✓ Connected. Sign in with Google in Settings to give this phone its own sign-in.', 6000);
      else setTimeout(() => FF.openSettings(), 300);
    } catch (e) { Object.assign(FF.cfg, old); FF.toast('That link did not work. Open Settings and paste the sheet’s web-app link instead.', 6000); }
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
