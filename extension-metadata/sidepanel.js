// CSV Tree — Side Panel
const SITE_ORIGIN = 'https://csvtree.pro.bd';

const DEFAULT_FORMULA = {
  title_formula: 'noun-first',
  title_case: 'title-case',
  title_min_length: 110,
  title_max_length: 150,
  description_min_length: 150,
  description_max_length: 250,
  keyword_min_count: 35,
  keyword_max_count: 50,
  keyword_separator: 'comma',
  keyword_type: 'mixed',
  description_rules: '',
  custom_prompt_instructions: '',
  always_description: false,
  title_custom_instructions: '',
  description_custom_instructions: '',
  keywords_custom_instructions: '',
};

let session = null;
let isPremium = false;
let hasCustomFormula = false;

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const m = chrome.runtime.getManifest();
    const v = document.getElementById('ext-version');
    if (v && m?.version) v.textContent = `v${m.version}`;
  } catch {}

  setupTabs();
  setupFormulaForm();
  setupLogout();

  await loadSession();
  updateUI();
  if (session) {
    await Promise.all([fetchCreditsAndPremium(), fetchFormula()]);
    updateUI();
  }

  // React to session changes from the site bridge / content scripts
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'local') return;
    if (changes.userDoc) {
      await loadSession();
      await Promise.all([fetchCreditsAndPremium(), fetchFormula()]);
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
  document.getElementById('formula-signin-btn')?.addEventListener('click', () => {
    document.querySelector('.tab[data-tab="account"]').click();
  });
}

function setupLogout() {
  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    session = null;
    isPremium = false;
    hasCustomFormula = false;
    await chrome.storage.local.remove(['userDoc', 'metadataFormula']);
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

// Reload button: forces the site bridge to re-emit keys + userDoc +
// extConfig (via the SW) and then re-renders the panel from the fresh
// chrome.storage.local data. Used when a balance/cost seems stale.
async function reloadPanel() {
  try {
    await chrome.runtime.sendMessage({ cmd: 'mdg_reload_sync' });
  } catch { /* SW may be busy — the storage poll still refreshes */ }
  // Give the bridge a moment to push the fresh payload, then read it.
  await new Promise(r => setTimeout(r, 400));
  await loadSession();
  await Promise.all([fetchCreditsAndPremium(), fetchFormula()]);
  updateUI();
  refreshHome();
}

async function fetchFormula() {
  if (!session) return;
  try {
    const stored = await chrome.storage.local.get(['metadataFormula']);
    if (stored.metadataFormula) {
      hasCustomFormula = true;
      const f = { ...DEFAULT_FORMULA, ...stored.metadataFormula };
      populateFormula(f);
    } else {
      hasCustomFormula = false;
      populateFormula(DEFAULT_FORMULA);
    }
  } catch (e) { console.warn('[MDG-SP] formula fetch failed', e); }
}

function stripFormula(f) {
  return {
    title_formula: f.title_formula,
    title_case: f.title_case,
    title_min_length: f.title_min_length,
    title_max_length: f.title_max_length,
    description_min_length: f.description_min_length,
    description_max_length: f.description_max_length,
    keyword_min_count: f.keyword_min_count,
    keyword_max_count: f.keyword_max_count,
    keyword_separator: f.keyword_separator,
    keyword_type: f.keyword_type,
    description_rules: f.description_rules || '',
    custom_prompt_instructions: f.custom_prompt_instructions || '',
    always_description: !!f.always_description,
    title_custom_instructions: f.title_custom_instructions || '',
    description_custom_instructions: f.description_custom_instructions || '',
    keywords_custom_instructions: f.keywords_custom_instructions || '',
  };
}

function populateFormula(f) {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ''; };
  const setBool = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v; };
  set('f-title-formula', f.title_formula);
  set('f-title-case', f.title_case || 'title-case');
  set('f-title-min', f.title_min_length);
  set('f-title-max', f.title_max_length);
  set('f-title-custom', f.title_custom_instructions);
  set('f-desc-min', f.description_min_length);
  set('f-desc-max', f.description_max_length);
  set('f-desc-rules', f.description_rules);
  set('f-desc-custom', f.description_custom_instructions);
  setBool('f-desc-always', f.always_description);
  set('f-kw-min', f.keyword_min_count);
  set('f-kw-max', f.keyword_max_count);
  set('f-kw-sep', f.keyword_separator);
  set('f-kw-type', f.keyword_type || 'mixed');
  set('f-kw-custom', f.keywords_custom_instructions);
  set('f-overall', f.custom_prompt_instructions);
  document.getElementById('f-title-custom-wrap').classList.toggle('hidden', f.title_formula !== 'custom');
  document.getElementById('formula-state-badge').textContent = hasCustomFormula ? 'Custom formula' : 'Default formula';
  updateFormulaSummary();
}

function readFormula() {
  const num = (id, d) => { const v = parseInt(document.getElementById(id).value, 10); return Number.isFinite(v) ? v : d; };
  const val = (id) => document.getElementById(id).value;
  // Clamp min ≤ max before saving (mirrors the site's enforceUserSettings).
  const titleMin = clamp(num('f-title-min', 110), 20, 260);
  const titleMax = clamp(num('f-title-max', 150), titleMin, 260);
  const descMin = clamp(num('f-desc-min', 150), 40, 1000);
  const descMax = clamp(num('f-desc-max', 250), descMin, 1000);
  const kwMin = clamp(num('f-kw-min', 35), 5, 60);
  const kwMax = clamp(num('f-kw-max', 50), kwMin, 60);
  return {
    title_formula: val('f-title-formula'),
    title_case: val('f-title-case'),
    title_min_length: titleMin,
    title_max_length: titleMax,
    description_min_length: descMin,
    description_max_length: descMax,
    keyword_min_count: kwMin,
    keyword_max_count: kwMax,
    keyword_separator: val('f-kw-sep'),
    keyword_type: val('f-kw-type'),
    description_rules: val('f-desc-rules') || '',
    custom_prompt_instructions: val('f-overall') || '',
    always_description: !!document.getElementById('f-desc-always')?.checked,
    title_custom_instructions: val('f-title-custom'),
    description_custom_instructions: val('f-desc-custom'),
    keywords_custom_instructions: val('f-kw-custom'),
    // Dreamstime-only flag; the checkbox lives in the in-page formula modal
    // (content.js) and is merged back in when the formula is loaded.
    dreamstime_ai_generated: false,
  };
}

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

function updateFormulaSummary() {
  const f = readFormula();
  const rows = [
    ['Title', `~${clamp(f.title_max_length, 20, 260)} chars · ${f.title_formula === 'custom' ? 'custom instructions' : f.title_formula.replace('-', ' ')}`],
    ['Keywords', `${f.keyword_min_count}–${f.keyword_max_count} · ${f.keyword_type} · ${f.keyword_separator} separated`],
  ];
  // Description is required on Dreamstime / Shutterstock / Stocksaver, and the
  // user may also have added custom instructions. (The old first clause used
  // includes('') — always false — so the row only appeared with instructions.)
  if (f.description_custom_instructions || f.description_rules || f.always_description) {
    rows.push(['Description', `${f.description_min_length}–${f.description_max_length} chars`]);
  }
  if (f.dreamstime_ai_generated) {
    rows.push(['Dreamstime AI', 'AI category + "This is AI-generated." notice']);
  }
  const box = document.getElementById('formula-summary');
  if (!box) return;
  box.innerHTML = rows.map(([k, v]) =>
    `<div class="summary-row"><span>${k}</span><span>${v}</span></div>`
  ).join('');
}

function setupFormulaForm() {
  document.getElementById('f-title-formula')?.addEventListener('change', (e) => {
    document.getElementById('f-title-custom-wrap').classList.toggle('hidden', e.target.value !== 'custom');
    updateFormulaSummary();
  });
  // Live summary on any edit.
  ['f-title-formula','f-title-case','f-title-min','f-title-max','f-desc-min','f-desc-max',
   'f-kw-min','f-kw-max','f-kw-sep','f-kw-type','f-desc-rules','f-desc-custom','f-kw-custom','f-overall']
    .forEach((id) => document.getElementById(id)?.addEventListener('input', updateFormulaSummary));
  document.getElementById('formula-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!session) return;
    const msg = document.getElementById('formula-msg');
    const btn = document.getElementById('formula-save');
    btn.disabled = true; msg.textContent = 'Saving…';
    const payload = stripFormula(readFormula());
    try {
      await chrome.storage.local.set({ metadataFormula: payload });
      hasCustomFormula = true;
      msg.textContent = 'Saved. Your custom formula is now used on every generation.';
      document.getElementById('formula-state-badge').textContent = 'Custom formula';
    } catch (err) {
      msg.textContent = `Could not save: ${err.message || err}`;
    } finally {
      btn.disabled = false;
    }
  });
  document.getElementById('formula-reset')?.addEventListener('click', async () => {
    if (!session) return;
    const msg = document.getElementById('formula-msg');
    msg.textContent = 'Resetting…';
    try {
      await chrome.storage.local.remove(['metadataFormula']);
      hasCustomFormula = false;
      populateFormula(DEFAULT_FORMULA);
      msg.textContent = 'Reverted to default formula.';
    } catch (e) {
      msg.textContent = `Could not reset: ${e.message || e}`;
    }
  });
}

function updateUI() {
  // Account tab
  document.getElementById('logged-out-view').classList.toggle('hidden', !!session);
  document.getElementById('logged-in-view').classList.toggle('hidden', !session);
  if (session) {
    document.getElementById('user-email').textContent = session.user?.email || '';
  }
  // Formula tab gates
  const locked = document.getElementById('formula-locked');
  const signin = document.getElementById('formula-signin');
  const form = document.getElementById('formula-form');
  if (!session) {
    signin.classList.remove('hidden');
    locked.classList.add('hidden');
    form.classList.add('hidden');
  } else if (!isPremium) {
    signin.classList.add('hidden');
    locked.classList.remove('hidden');
    form.classList.add('hidden');
  } else {
    signin.classList.add('hidden');
    locked.classList.add('hidden');
    form.classList.remove('hidden');
  }
}

// ========== HOME CONTROL SURFACE (v2.2.0) ==========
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
  // Status
  const st = document.getElementById('sp-status');
  if (st && s.status) { st.textContent = s.status.text || 'Ready'; st.style.color = s.status.color || ''; }
  // Fast mode card
  const fast = document.getElementById('sp-fast-card');
  if (fast) fast.style.display = s.fastModeAvailable ? '' : 'none';
  // Generate enabled
  const genBtn = document.getElementById('sp-generate-btn');
  if (genBtn) genBtn.disabled = !s.canGenerate;
  // Bulk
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
  // Thumbnail
  const tc = document.getElementById('sp-thumb-card');
  if (s.detected && s.detected.thumbUrl) {
    tc?.classList.remove('hidden');
    document.getElementById('sp-thumb').src = s.detected.thumbUrl;
    document.getElementById('sp-thumb-info').textContent = s.detected.infoText || '';
  } else {
    tc?.classList.add('hidden');
  }
  // Metadata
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
  // Next button
  document.getElementById('sp-next-btn')?.classList.toggle('hidden', !s.canNext);
  // Error
  const err = document.getElementById('sp-error');
  if (err) {
    if (s.error) { err.textContent = s.error; err.classList.remove('hidden'); }
    else { err.classList.add('hidden'); }
  }
}

async function refreshHome() {
  const t = await getActiveSupportedTab();
  // Check stored user doc up-front so a slow content script doesn't flash the
  // sign-in view to an already authenticated user (e.g. after reload).
  const stored = await chrome.storage.local.get(['userDoc', 'mdg_state']);
  const hasSession = !!(stored.userDoc && stored.userDoc.uid);
  if (!t) { setHomeView('not-supported'); return; }
  // Ask content script for current state, retry while it boots.
  let resp = null;
  for (let i = 0; i < 12; i++) {
    try { resp = await chrome.tabs.sendMessage(t.id, { cmd: 'get_state' }); } catch {}
    if (resp && resp.ok && resp.state && (resp.state.authed || !hasSession)) break;
    await new Promise(r => setTimeout(r, 250));
  }
  if (!resp || !resp.ok) {
    // Content script not ready — fall back to last cached state if we have one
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

// Poll credits every 10s so My Account changes show up promptly in the side panel.
setInterval(() => { if (session) fetchCreditsAndPremium(); }, 10000);
// Also refresh when the side panel regains focus.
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
  document.getElementById('sp-logout-btn')?.addEventListener('click', () => sendCmd('logout'));
  document.getElementById('sp-meta-kwlink')?.addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('sp-meta-kwlist')?.classList.toggle('hidden');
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

  // Subscribe to state changes from content script
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.mdg_state) renderHomeState(changes.mdg_state.newValue);
  });
  // Refresh when tab changes
  chrome.tabs.onActivated.addListener(refreshHome);
  chrome.tabs.onUpdated.addListener((id, info) => { if (info.status === 'complete') refreshHome(); });

  // "Ask me which assets to process" defaults to OFF every time the side
  // panel opens (unchecked). It is never restored from a previous session.
  const askCb = document.getElementById('sp-ask-bulk');
  if (askCb) askCb.checked = false;

  refreshHome();
}

document.addEventListener('DOMContentLoaded', () => setTimeout(setupHomeControls, 50));
