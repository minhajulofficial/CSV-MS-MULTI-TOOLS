// CSV Tree — Side Panel (v3: Formula removed, website-connected)
const SITE_ORIGIN = 'https://csvtree.pro.bd';

let session = null;
let isPremium = false;

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const m = chrome.runtime.getManifest();
    const v = document.getElementById('ext-version');
    if (v && m?.version) v.textContent = `v${m.version}`;
  } catch {}

  setupTabs();
  setupLogout();

  await loadSession();
  updateUI();
  if (session) {
    await fetchCreditsAndPremium();
    updateUI();
  }

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'local') return;
    if (changes.userDoc) {
      await loadSession();
      await fetchCreditsAndPremium();
      updateUI();
    }
  });
});

function setupTabs() {
  const tabs = document.querySelectorAll('.tab');
  const panels = document.querySelectorAll('.tab-panel');
  tabs.forEach(t => t.addEventListener('click', () => {
    const id = t.dataset.tab;
    tabs.forEach(x => x.classList.toggle('active', x === t));
    panels.forEach(p => p.classList.toggle('active', p.id === `tab-${id}`));
  }));
}

function setupLogout() {
  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    session = null;
    isPremium = false;
    await chrome.storage.local.remove(['userDoc']);
    updateUI();
  });
  document.getElementById('sp-reload-btn')?.addEventListener('click', () => reloadPanel());
}

async function loadSession() {
  const stored = await chrome.storage.local.get(['userDoc']);
  const ud = stored.userDoc || null;
  session = ud && ud.uid ? { user: { id: ud.uid, uid: ud.uid, email: ud.email || '' } } : null;
}

async function fetchCreditsAndPremium() {
  if (!session) return;
  try {
    const stored = await chrome.storage.local.get(['userDoc', 'extConfig']);
    const ud = stored.userDoc || null;
    const cfg = stored.extConfig || null;
    if (!ud) return;
    const credits = Number(ud.credits) || 0;
    const charging = !!(cfg && cfg.chargeCredits);
    const cost = charging ? Math.max(0, Number(cfg.creditsPerGeneration) || 0) : 0;
    document.getElementById('credits-count').textContent = credits;
    const costEl = document.getElementById('credits-cost');
    if (costEl) {
      costEl.textContent = charging && cost > 0 ? `${cost} credit${cost === 1 ? '' : 's'} / generation` : 'Free';
    }
    isPremium = String(ud.plan || 'free').toLowerCase() !== 'free';
    await chrome.storage.local.set({ isPremium });
  } catch (e) { console.warn('[MDG-SP] credits fetch failed', e); }
}

async function reloadPanel() {
  try {
    await chrome.runtime.sendMessage({ cmd: 'mdg_reload_sync' });
  } catch {}
  await new Promise(r => setTimeout(r, 400));
  await loadSession();
  await fetchCreditsAndPremium();
  updateUI();
  refreshHome();
}

function updateUI() {
  document.getElementById('logged-out-view').classList.toggle('hidden', !!session);
  document.getElementById('logged-in-view').classList.toggle('hidden', !session);
  if (session) {
    document.getElementById('user-email').textContent = session.user?.email || '';
  }
}

// ========== HOME CONTROL SURFACE ==========
const SUPPORTED_HOSTS = ['contributor.stock.adobe.com','submit.shutterstock.com','contributor.freepik.com','dreamstime.com','vecteezy.com','123rf.com'];
let _activeTabId = null;

async function getActiveSupportedTab() {
  try {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const t = tabs[0];
    if (!t || !t.url) return null;
    if (!SUPPORTED_HOSTS.some(h => t.url.includes(h))) return null;
    _activeTabId = t.id;
    return t;
  } catch { return null; }
}

async function sendCmd(cmd, payload) {
  const t = await getActiveSupportedTab();
  if (!t) { setHomeView('not-supported'); return null; }
  try {
    return await chrome.tabs.sendMessage(t.id, { cmd, payload });
  } catch (e) {
    console.warn('[MDG-SP] sendCmd failed', cmd, e);
    return null;
  }
}

function setHomeView(view) {
  document.getElementById('home-not-supported').classList.toggle('hidden', view !== 'not-supported');
  document.getElementById('home-signin').classList.toggle('hidden', view !== 'signin');
  document.getElementById('home-controls').classList.toggle('hidden', view !== 'controls');
}

function renderHomeState(s) {
  if (!s) return;
  const st = document.getElementById('sp-status');
  if (st && s.status) { st.textContent = s.status.text || 'Ready'; st.style.color = s.status.color || ''; }
  const fast = document.getElementById('sp-fast-card');
  if (fast) fast.style.display = s.fastModeAvailable ? '' : 'none';
  const genBtn = document.getElementById('sp-generate-btn');
  if (genBtn) genBtn.disabled = !s.canGenerate;
  const bulkBtn = document.getElementById('sp-bulk-btn');
  const stopBtn = document.getElementById('sp-stop-btn');
  const bp = document.getElementById('sp-bulk-progress');
  if (s.bulk && s.bulk.active) {
    bulkBtn?.classList.add('hidden');
    stopBtn?.classList.remove('hidden');
    bp?.classList.remove('hidden');
    const c = document.getElementById('sp-bulk-count');
    const b = document.getElementById('sp-bulk-bar');
    if (c) c.textContent = `${s.bulk.current} / ${s.bulk.total}`;
    if (b) b.style.width = s.bulk.total > 0 ? `${(s.bulk.current / s.bulk.total) * 100}%` : '0%';
  } else {
    bulkBtn?.classList.remove('hidden');
    stopBtn?.classList.add('hidden');
    bp?.classList.add('hidden');
  }
  const tc = document.getElementById('sp-thumb-card');
  if (s.detected && s.detected.thumbUrl) {
    tc?.classList.remove('hidden');
    document.getElementById('sp-thumb').src = s.detected.thumbUrl;
    document.getElementById('sp-thumb-info').textContent = s.detected.infoText || '';
  } else {
    tc?.classList.add('hidden');
  }
  const mc = document.getElementById('sp-meta-card');
  if (s.metadata && s.metadata.title) {
    mc?.classList.remove('hidden');
    document.getElementById('sp-meta-title').textContent = s.metadata.title;
    const descRow = document.getElementById('sp-meta-desc-row');
    const descEl = document.getElementById('sp-meta-desc');
    if (s.metadata.description) {
      descRow?.classList.remove('hidden');
      if (descEl) descEl.textContent = s.metadata.description;
    } else {
      descRow?.classList.add('hidden');
    }
    const kw = s.metadata.keywords || [];
    document.getElementById('sp-meta-kwlink').textContent = `${kw.length} keywords (click to view)`;
    document.getElementById('sp-meta-kwlist').textContent = kw.join(', ');
    const catRow = document.getElementById('sp-meta-cat-row');
    if (s.metadata.categoryName || s.metadata.categoryId !== '') {
      catRow?.classList.remove('hidden');
      document.getElementById('sp-meta-cat').textContent = s.metadata.categoryName
        ? `${s.metadata.categoryName}${s.metadata.categoryId !== '' ? ` (#${s.metadata.categoryId})` : ''}`
        : `#${s.metadata.categoryId}`;
    } else { catRow?.classList.add('hidden'); }
  } else {
    mc?.classList.add('hidden');
  }
  document.getElementById('sp-next-btn')?.classList.toggle('hidden', !s.canNext);
  const err = document.getElementById('sp-error');
  if (err) {
    if (s.error) { err.textContent = s.error; err.classList.remove('hidden'); }
    else { err.classList.add('hidden'); }
  }
}

async function refreshHome() {
  const t = await getActiveSupportedTab();
  const stored = await chrome.storage.local.get(['userDoc', 'mdg_state']);
  const hasSession = !!(stored.userDoc && stored.userDoc.uid);
  if (!t) { setHomeView('not-supported'); return; }
  let resp = null;
  for (let i = 0; i < 12; i++) {
    try { resp = await chrome.tabs.sendMessage(t.id, { cmd: 'get_state' }); } catch {}
    if (resp && resp.ok && resp.state && (resp.state.authed || !hasSession)) break;
    await new Promise(r => setTimeout(r, 250));
  }
  if (!resp || !resp.ok) {
    if (stored.mdg_state) { setHomeView('controls'); renderHomeState(stored.mdg_state); return; }
    if (hasSession) { setHomeView('controls'); return; }
    setHomeView('not-supported');
    return;
  }
  const s = resp.state;
  if (!s.authed && !hasSession) { setHomeView('signin'); return; }
  setHomeView('controls');
  renderHomeState(s);
}

setInterval(() => { if (session) fetchCreditsAndPremium(); }, 10000);
window.addEventListener('focus', () => { if (session) fetchCreditsAndPremium(); });

function setupHomeControls() {
  document.getElementById('sp-detect-btn')?.addEventListener('click', () => sendCmd('detect'));
  document.getElementById('sp-generate-btn')?.addEventListener('click', () => sendCmd('generate'));
  document.getElementById('sp-apply-btn')?.addEventListener('click', () => sendCmd('apply'));
  document.getElementById('sp-copy-btn')?.addEventListener('click', () => sendCmd('copy'));
  document.getElementById('sp-next-btn')?.addEventListener('click', () => sendCmd('next'));
  document.getElementById('sp-bulk-btn')?.addEventListener('click', async () => {
    const ask = document.getElementById('sp-ask-bulk')?.checked;
    await chrome.storage.local.set({ mdg_ask_bulk_selection: !!ask });
    sendCmd('bulk_start', { ask: !!ask });
  });
  document.getElementById('sp-stop-btn')?.addEventListener('click', () => sendCmd('bulk_stop'));
  document.getElementById('sp-ask-bulk')?.addEventListener('change', async (e) => {
    await chrome.storage.local.set({ mdg_ask_bulk_selection: !!e.target.checked });
  });
  document.getElementById('sp-login-btn')?.addEventListener('click', async () => {
    const errEl = document.getElementById('sp-login-error');
    errEl.classList.add('hidden');
    try {
      await chrome.tabs.create({ url: `${SITE_ORIGIN}/login` });
      errEl.textContent = `Sign in on ${SITE_ORIGIN}, then come back here.`;
      errEl.classList.remove('hidden');
    } catch {
      errEl.textContent = 'Could not open the site. Please visit ' + SITE_ORIGIN + ' and sign in.';
      errEl.classList.remove('hidden');
    }
    setTimeout(refreshHome, 800);
  });
  document.getElementById('sp-meta-kwlink')?.addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('sp-meta-kwlist')?.classList.toggle('hidden');
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.mdg_state) renderHomeState(changes.mdg_state.newValue);
  });
  chrome.tabs.onActivated.addListener(refreshHome);
  chrome.tabs.onUpdated.addListener((id, info) => { if (info.status === 'complete') refreshHome(); });

  const askCb = document.getElementById('sp-ask-bulk');
  if (askCb) askCb.checked = false;

  refreshHome();
}

document.addEventListener('DOMContentLoaded', () => setTimeout(setupHomeControls, 50));
