// CSV Tree — Side Panel v5 (relay-connected, AI toggle, platform rules)
const SITE_ORIGIN = 'https://csvtree.pro.bd';

const PLATFORM_RULES = {
  'dreamstime.com': {
    name: 'Dreamstime', color: '#ff6600',
    rules: { title: '5–150 chars', desc: '50+ chars, no title overlap', keywords: '7–50 keywords', categories: 'Up to 3' },
  },
  'contributor.stock.adobe.com': {
    name: 'Adobe Stock', color: '#ff0000',
    rules: { title: '5–200 chars', desc: '5–200 chars', keywords: '5–250 keywords', categories: 'Up to 10' },
  },
  'submit.shutterstock.com': {
    name: 'Shutterstock', color: '#ee2b24',
    rules: { title: '5–200 chars', desc: '50–500 chars', keywords: '7–49 keywords', categories: '1 category' },
  },
  'contributor.freepik.com': {
    name: 'Freepik', color: '#0b7DED',
    rules: { title: '5–100 chars', desc: '10+ words', keywords: '3–20 keywords', categories: '1 category' },
  },
  'vecteezy.com': {
    name: 'Vecteezy', color: '#5427f5',
    rules: { title: '5–80 chars', desc: '10+ words', keywords: '5–15 keywords', categories: 'Best fit' },
  },
  '123rf.com': {
    name: '123RF', color: '#189b48',
    rules: { title: '5–200 chars', desc: '10+ words', keywords: '5–50 keywords', categories: 'Best fit' },
  },
};

let session = null, isPremium = false, currentTabId = null;

document.addEventListener('DOMContentLoaded', async () => {
  try { const m = chrome.runtime.getManifest(); const v = document.getElementById('ext-version'); if (v && m?.version) v.textContent = `v${m.version}`; } catch {}
  setupTabs(); setupLogout();
  await loadSession(); updateUI();
  if (session) { await fetchCredits(); updateUI(); }
  chrome.storage.onChanged.addListener(async (ch, area) => {
    if (area !== 'local') return;
    if (ch.userDoc) { await loadSession(); await fetchCredits(); updateUI(); }
  });
});

function setupTabs() {
  document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.tab;
    document.querySelectorAll('.nav-btn').forEach(x => x.classList.toggle('active', x === b));
    document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === `tab-${id}`));
  }));
}
function setupLogout() {
  document.getElementById('logout-btn')?.addEventListener('click', async () => { session = null; isPremium = false; await chrome.storage.local.remove(['userDoc']); updateUI(); });
  document.getElementById('sp-reload-btn')?.addEventListener('click', () => reloadPanel());
}
async function loadSession() {
  const ud = (await chrome.storage.local.get(['userDoc'])).userDoc || null;
  session = ud && ud.uid ? { user: { id: ud.uid, uid: ud.uid, email: ud.email || '' } } : null;
}
async function fetchCredits() {
  if (!session) return;
  try {
    const { userDoc: ud, extConfig: cfg } = await chrome.storage.local.get(['userDoc', 'extConfig']);
    if (!ud) return;
    const credits = Number(ud.credits) || 0;
    const charging = !!(cfg && cfg.chargeCredits);
    const cost = charging ? Math.max(0, Number(cfg.creditsPerGeneration) || 0) : 0;
    document.getElementById('credits-count-acct').textContent = credits;
    const c = document.getElementById('credits-cost-acct');
    if (c) c.textContent = charging && cost > 0 ? `${cost} cr/gen` : 'Free';
    // Home profile (csvtree base, modern) — same data on Home
    const hn = document.getElementById('sp-home-name');
    const he = document.getElementById('sp-home-email');
    const hc = document.getElementById('sp-home-credits');
    const ha = document.getElementById('sp-home-avatar');
    if (hn) hn.textContent = ud.displayName || ud.email?.split('@')[0] || 'User';
    if (he) he.textContent = ud.email || '';
    if (hc) hc.textContent = credits;
    if (ha && ud.photoURL) ha.src = ud.photoURL;
    isPremium = String(ud.plan || 'free').toLowerCase() !== 'free';
    await chrome.storage.local.set({ isPremium });
  } catch {}
}
async function reloadPanel() {
  try { await chrome.runtime.sendMessage({ cmd: 'mdg_reload_sync' }); } catch {}
  await new Promise(r => setTimeout(r, 400));
  await loadSession(); await fetchCredits(); updateUI(); refreshHome();
}
function updateUI() {
  document.getElementById('logged-out-view').classList.toggle('hidden', !!session);
  document.getElementById('logged-in-view').classList.toggle('hidden', !session);
  if (session) document.getElementById('user-email').textContent = session.user?.email || '';
}

// ── Platform detection ──
const SUPPORTED_HOSTS = ['contributor.stock.adobe.com','submit.shutterstock.com','contributor.freepik.com','dreamstime.com','vecteezy.com','123rf.com'];

async function getActiveSupportedTab() {
  try {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const t = tabs[0];
    if (!t || !t.url) return null;
    if (!SUPPORTED_HOSTS.some(h => t.url.includes(h))) return null;
    currentTabId = t.id;
    return t;
  } catch { return null; }
}

// ── Relay through background ──
async function sendCmd(cmd, payload) {
  const t = await getActiveSupportedTab();
  if (!t) { setView('not-supported'); return null; }
  try {
    const resp = await chrome.runtime.sendMessage({ cmd: 'mdg_relay_to_content', tabId: t.id, payload: { cmd, payload } });
    if (!resp || (resp && resp.error && resp.error.includes('not reachable'))) showHint('Connection lost. Reload the contributor tab, then try again.');
    return resp;
  } catch (e) {
    console.warn('[MDG-SP] relay failed', cmd, e);
    showHint('Connection lost. Reload the contributor tab.');
    return null;
  }
}

function showHint(msg) {
  const e = document.getElementById('sp-error');
  if (e) { e.textContent = msg; e.classList.remove('hidden'); }
}

function setView(v) {
  document.getElementById('home-not-supported').classList.toggle('hidden', v !== 'not-supported');
  document.getElementById('home-signin').classList.toggle('hidden', v !== 'signin');
  document.getElementById('home-controls').classList.toggle('hidden', v !== 'controls');
}

function updatePlatform(host) {
  const pill = document.getElementById('platform-pill');
  const nm = document.getElementById('platform-name');
  const dt = document.getElementById('platform-dot');
  if (!host) { pill?.classList.add('hidden'); return; }
  const key = Object.keys(PLATFORM_RULES).find(k => host.includes(k));
  const info = key ? PLATFORM_RULES[key] : null;
  if (!info) { pill?.classList.add('hidden'); return; }
  pill?.classList.remove('hidden');
  if (nm) nm.textContent = info.name;
  if (dt) dt.style.background = info.color;
  document.documentElement.style.setProperty('--platform', info.color);
  document.documentElement.style.setProperty('--platform3', info.color + '1a');
}

function renderRules(host) {
  const key = host ? Object.keys(PLATFORM_RULES).find(k => host.includes(k)) : null;
  const info = key ? PLATFORM_RULES[key] : null;
  const t = document.getElementById('sp-rules-title');
  if (t) t.textContent = info ? `${info.name} Rules` : 'Platform Rules';
  document.getElementById('rule-title').textContent = info?.rules?.title || '—';
  document.getElementById('rule-desc').textContent = info?.rules?.desc || '—';
  document.getElementById('rule-kw').textContent = info?.rules?.keywords || '—';
  document.getElementById('rule-cat').textContent = info?.rules?.categories || '—';
  const card = document.getElementById('sp-rules-card');
  if (card) card.style.borderColor = info?.color || 'var(--platform)';
}

// ── State rendering ──
function renderHomeState(s) {
  if (!s) return;
  const st = document.getElementById('sp-status');
  if (st && s.status) st.textContent = s.status.text || 'Ready';
  const dot = document.getElementById('sp-status-dot');
  if (dot && s.status?.color) dot.style.background = s.status.color;
  document.getElementById('sp-fast-card')?.classList.toggle('hidden', !s.fastModeAvailable);
  const g = document.getElementById('sp-generate-btn');
  if (g) g.disabled = !s.canGenerate;

  // Bulk
  const bb = document.getElementById('sp-bulk-btn'), sb = document.getElementById('sp-stop-btn'), bp = document.getElementById('sp-bulk-progress');
  if (s.bulk?.active) {
    bb?.classList.add('hidden'); sb?.classList.remove('hidden'); bp?.classList.remove('hidden');
    const c = document.getElementById('sp-bulk-count'), b = document.getElementById('sp-bulk-bar');
    if (c) c.textContent = `${s.bulk.current} / ${s.bulk.total}`;
    if (b) b.style.width = s.bulk.total > 0 ? `${(s.bulk.current / s.bulk.total) * 100}%` : '0%';
  } else {
    bb?.classList.remove('hidden'); sb?.classList.add('hidden'); bp?.classList.add('hidden');
  }

  // Thumb
  const tc = document.getElementById('sp-thumb-card');
  if (s.detected?.thumbUrl) { tc?.classList.remove('hidden'); document.getElementById('sp-thumb').src = s.detected.thumbUrl; document.getElementById('sp-thumb-info').textContent = s.detected.infoText || ''; }
  else tc?.classList.add('hidden');

  // Meta
  const mc = document.getElementById('sp-meta-card');
  if (s.metadata?.title) {
    mc?.classList.remove('hidden');
    document.getElementById('sp-meta-title').textContent = s.metadata.title;
    const dr = document.getElementById('sp-meta-desc-row'), de = document.getElementById('sp-meta-desc');
    if (s.metadata.description) { dr?.classList.remove('hidden'); if (de) de.textContent = s.metadata.description; } else dr?.classList.add('hidden');
    const kw = s.metadata.keywords || [];
    document.getElementById('sp-meta-kwlink').textContent = `${kw.length} keywords (click to view)`;
    document.getElementById('sp-meta-kwlist').textContent = kw.join(', ');
    const cr = document.getElementById('sp-meta-cat-row');
    if (s.metadata.categoryName || s.metadata.categoryId !== '') {
      cr?.classList.remove('hidden');
      document.getElementById('sp-meta-cat').textContent = s.metadata.categoryName ? `${s.metadata.categoryName}${s.metadata.categoryId !== '' ? ` (#${s.metadata.categoryId})` : ''}` : `#${s.metadata.categoryId}`;
    } else cr?.classList.add('hidden');
  } else mc?.classList.add('hidden');

  document.getElementById('sp-next-btn')?.classList.toggle('hidden', !s.canNext);
  const e = document.getElementById('sp-error');
  if (e) { if (s.error) { e.textContent = s.error; e.classList.remove('hidden'); } else e.classList.add('hidden'); }
}

// ── AI toggle ──
async function syncAIToggle() {
  try {
    const stored = await chrome.storage.local.get(['mdg_ai_toggle']);
    const cb = document.getElementById('sp-ai-toggle');
    if (cb) cb.checked = !!stored.mdg_ai_toggle;
  } catch {}
}
function setupAIToggle() {
  document.getElementById('sp-ai-toggle')?.addEventListener('change', async (e) => {
    const on = !!e.target.checked;
    await chrome.storage.local.set({ mdg_ai_toggle: on });
    // also sync to metadataFormula so generation sees it even if content script relay fails
    try {
      const st = await chrome.storage.local.get(['metadataFormula']);
      const f = (st && st.metadataFormula) || {};
      f.dreamstime_ai_generated = on;
      await chrome.storage.local.set({ metadataFormula: f });
    } catch {}
    sendCmd('set_ai_toggle', { enabled: on });
  });
}
async function renderWorkbenchCard() {
  try {
    const { workbenchSettings } = await chrome.storage.local.get(['workbenchSettings']);
    const badge = document.getElementById('sp-wb-badge');
    const empty = document.getElementById('sp-wb-empty');
    const details = document.getElementById('sp-wb-details');
    if (!workbenchSettings) { badge?.classList.add('hidden'); empty?.classList.remove('hidden'); details?.classList.add('hidden'); return; }
    badge?.classList.remove('hidden'); badge.textContent = 'Synced'; badge.style.display='inline-block';
    empty?.classList.add('hidden'); details?.classList.remove('hidden');
    const t1 = workbenchSettings.titleLengthMin ?? workbenchSettings.title_min_length ?? '—';
    const t2 = workbenchSettings.titleLengthMax ?? workbenchSettings.title_max_length ?? '—';
    const d1 = workbenchSettings.descriptionLengthMin ?? workbenchSettings.description_min_length ?? '—';
    const d2 = workbenchSettings.descriptionLengthMax ?? workbenchSettings.description_max_length ?? '—';
    const k1 = workbenchSettings.keywordsCountMin ?? workbenchSettings.keyword_min_count ?? '—';
    const k2 = workbenchSettings.keywordsCountMax ?? workbenchSettings.keyword_max_count ?? '—';
    const wt = document.getElementById('sp-wb-title'); if (wt) wt.textContent = `${t1}–${t2} chars`;
    const wd = document.getElementById('sp-wb-desc'); if (wd) wd.textContent = `${d1}–${d2}`;
    const wk = document.getElementById('sp-wb-kw'); if (wk) wk.textContent = `${k1}–${k2}`;
    const extra = []; if (workbenchSettings.prefix) extra.push(`Prefix: ${workbenchSettings.prefix}`); if (workbenchSettings.suffix) extra.push(`Suffix: ${workbenchSettings.suffix}`); if (workbenchSettings.isAIGenerated) extra.push('AI: on'); const ex = document.getElementById('sp-wb-extra'); if (ex) ex.textContent = extra.join(' • ');
  } catch {}
}
function setupWorkbenchEdit() {
  const edit = document.getElementById('sp-wb-edit');
  const btn = document.getElementById('sp-wb-edit-btn');
  const save = document.getElementById('sp-wb-save');
  const cancel = document.getElementById('sp-wb-cancel');
  if (!edit || !btn) return;
  btn.addEventListener('click', async () => {
    const { workbenchSettings: wb } = await chrome.storage.local.get(['workbenchSettings']);
    const s = wb || { titleLengthMin: 40, titleLengthMax: 100, descriptionLengthMin: 12, descriptionLengthMax: 30, keywordsCountMin: 20, keywordsCountMax: 30 };
    document.getElementById('wb-tmin').value = s.titleLengthMin ?? s.title_min_length ?? 40;
    document.getElementById('wb-tmax').value = s.titleLengthMax ?? s.title_max_length ?? 100;
    document.getElementById('wb-dmin').value = s.descriptionLengthMin ?? s.description_min_length ?? 12;
    document.getElementById('wb-dmax').value = s.descriptionLengthMax ?? s.description_max_length ?? 30;
    document.getElementById('wb-kmin').value = s.keywordsCountMin ?? s.keyword_min_count ?? 20;
    document.getElementById('wb-kmax').value = s.keywordsCountMax ?? s.keyword_max_count ?? 30;
    document.getElementById('wb-prefix').value = s.prefix || '';
    document.getElementById('wb-suffix').value = s.suffix || '';
    document.getElementById('wb-negtitle').value = s.negativeTitleWords || '';
    document.getElementById('wb-negkw').value = s.negativeKeywords || '';
    document.getElementById('wb-single').checked = !!s.singleWordKw;
    edit.classList.remove('hidden');
    btn.classList.add('hidden');
  });
  cancel?.addEventListener('click', () => { edit.classList.add('hidden'); btn.classList.remove('hidden'); });
  save?.addEventListener('click', async () => {
    const wb = {
      titleLengthMin: parseInt(document.getElementById('wb-tmin').value,10) || 40,
      titleLengthMax: parseInt(document.getElementById('wb-tmax').value,10) || 100,
      descriptionLengthMin: parseInt(document.getElementById('wb-dmin').value,10) || 12,
      descriptionLengthMax: parseInt(document.getElementById('wb-dmax').value,10) || 30,
      keywordsCountMin: parseInt(document.getElementById('wb-kmin').value,10) || 20,
      keywordsCountMax: parseInt(document.getElementById('wb-kmax').value,10) || 30,
      prefix: document.getElementById('wb-prefix').value.trim(),
      suffix: document.getElementById('wb-suffix').value.trim(),
      negativeTitleWords: document.getElementById('wb-negtitle').value.trim(),
      negativeKeywords: document.getElementById('wb-negkw').value.trim(),
      singleWordKw: !!document.getElementById('wb-single').checked,
    };
    await chrome.storage.local.set({ workbenchSettings: wb, workbenchSettingsRaw: JSON.stringify(wb), workbenchSyncedAt: Date.now() });
    edit.classList.add('hidden'); btn.classList.remove('hidden');
    renderWorkbenchCard();
  });
}

// ── Refresh ──
async function refreshHome() {
  const t = await getActiveSupportedTab();
  const stored = await chrome.storage.local.get(['userDoc', 'mdg_state']);
  const hasSession = !!(stored.userDoc && stored.userDoc.uid);
  if (!t) { setView('not-supported'); updatePlatform(null); return; }
  updatePlatform(t.url); renderRules(t.url); syncAIToggle(); renderWorkbenchCard();

  let resp = null;
  for (let i = 0; i < 15; i++) {
    try { resp = await chrome.runtime.sendMessage({ cmd: 'mdg_relay_to_content', tabId: t.id, payload: { cmd: 'get_state' } }); } catch {}
    if (resp?.ok && resp.state && (resp.state.authed || !hasSession)) break;
    await new Promise(r => setTimeout(r, 300));
  }
  if (!resp?.ok) {
    if (stored.mdg_state) { setView('controls'); renderHomeState(stored.mdg_state); return; }
    if (hasSession) { setView('controls'); showHint('Connection lost. Reload the contributor tab.'); return; }
    setView('not-supported'); return;
  }
  const s = resp.state;
  if (!s.authed && !hasSession) { setView('signin'); return; }
  setView('controls'); renderHomeState(s);
}

setInterval(() => { if (session) fetchCredits(); }, 10000);
window.addEventListener('focus', () => { if (session) fetchCredits(); });

// ── Controls ──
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
    const errEl = document.getElementById('sp-login-error'); errEl.classList.add('hidden');
    try { await chrome.tabs.create({ url: `${SITE_ORIGIN}/login` }); } catch {}
    setTimeout(refreshHome, 800);
  });
  document.getElementById('sp-meta-kwlink')?.addEventListener('click', (e) => { e.preventDefault(); document.getElementById('sp-meta-kwlist')?.classList.toggle('hidden'); });
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.mdg_state) renderHomeState(ch.mdg_state.newValue); if (area === 'local' && ch.workbenchSettings) renderWorkbenchCard(); });
  chrome.tabs.onActivated.addListener(refreshHome);
  chrome.tabs.onUpdated.addListener((id, info) => { if (info.status === 'complete') refreshHome(); });
  document.getElementById('sp-ask-bulk').checked = false;
  setupAIToggle();
  setupWorkbenchEdit();
  refreshHome();
}

document.addEventListener('DOMContentLoaded', () => setTimeout(setupHomeControls, 50));
