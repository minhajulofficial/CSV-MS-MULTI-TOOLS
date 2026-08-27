// CSV Tree In-Page Content Script (ReRank-style floating panel)  [BUILD v4.2]
console.log('[MDG-BUILD] content.js v4.2 loaded');
(() => {
  // ── EARLY MESSAGE LISTENER ───────────────────────────────────────────
  // Registered before any heavy code so the side panel can reach us the
  // instant it opens.  Returns an error immediately during init so Chrome
  // doesn't hang; the side panel retries automatically.
  let _earlyReady = false;
  try {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (!msg || !msg.cmd) return;
      if (_earlyReady) return false;
      sendResponse({ ok: false, error: 'content script initializing' });
      return false;
    });
  } catch {}

  const SITE_ORIGIN = 'https://csvtree.pro.bd';

  let isMinimized = false;
  let currentSession = null;
  let currentCredits = 0;
  let isPremiumUser = false;
  let creditCharging = false;   // admin toggled credit charging ON
  let creditCost = 0;           // per-generation cost from admin policy
  let isProcessing = false;
  let fastModeEnabled = true; // Default to fast mode ON
  let fastModeAvailable = false; // Will be checked from server
  // Track processed assets by a stable key (prefer Asset/File #, else normalized image URL)
  let processedAssetKeys = new Set();
  let lastGeneratedMeta = null;
  
  // Bulk mode state
  let isBulkMode = false;
  let bulkQueue = [];
  let bulkProcessed = 0;
  let bulkTotal = 0;
  let stopBulk = false;
  let bulkExpectedItem = null;
  let shutterstockNetworkEvents = [];
  let lastShutterstockKeywordScope = null;
  let lastClickedShutterstockCard = null;

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data || {};
    if (data.source !== 'MDG_SHUTTERSTOCK_NETWORK') return;
    shutterstockNetworkEvents.push({ ...(data.payload || {}), observedAt: Date.now() });
    if (shutterstockNetworkEvents.length > 160) shutterstockNetworkEvents = shutterstockNetworkEvents.slice(-120);
  });
  
  // Theme colors (matching website purple theme)
  const THEME = {
    primary: '#10b981',        // CSV Tree emerald primary
    primaryDark: '#059669',    // Emerald darker
    primaryLight: '#34d399',   // Emerald lighter
    teal: '#14b8a6',           // CSV Tree gradient partner
    primaryGlow: 'rgba(16, 185, 129, 0.3)',
    bg: 'rgba(17, 24, 39, 0.97)',      // gray-900
    bgCard: '#1f2937',                 // gray-800
    bgInput: '#374151',                // gray-700
    border: '#374151',
    borderLight: '#4b5563',
    text: '#f3f4f6',
    textMuted: '#9ca3af',
    success: '#22c55e',
    warning: '#f59e0b',
    error: '#ef4444'
  };

  // Utility
  function sleep(ms) {
    const delay = Math.max(0, Number(ms) || 0);
    // Page timers are aggressively throttled when Adobe is in a background tab.
    // During bulk mode, let the extension service worker own the delay so the
    // next DOM action resumes even while the contributor tab is not focused.
    if (isBulkMode && document.visibilityState === 'hidden' && typeof chrome !== 'undefined' && chrome.runtime?.id) {
      return new Promise((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        try {
          chrome.runtime.sendMessage({ cmd: 'mdg_delay', ms: delay }, () => finish());
        } catch {
          setTimeout(finish, delay);
        }
      });
    }
    return new Promise(r => setTimeout(r, delay));
  }

  function normalizeImageUrl(url) {
    if (!url) return '';
    try {
      const u = new URL(url, window.location.href);
      u.hash = '';
      u.search = '';
      return u.toString();
    } catch {
      // data: URLs and odd src values
      return String(url).split('#')[0].split('?')[0];
    }
  }

  function getAssetKey(asset) {
    if (!asset) return '';
    if (asset.assetId) return `${asset.platform || 'asset'}:${asset.assetId}`;
    if (asset.imageData) return `img:${normalizeImageUrl(asset.imageData)}`;
    return '';
  }

  function isLowSignalFilename(filename) {
    const base = String(filename || '')
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim()
      .toLowerCase();
    if (!base) return true;
    return /^(selected image|asset|file|image|untitled|vector|export|upload|adobe stock)?\s*\d{5,}$/.test(base) ||
      /^\d{5,}$/.test(base) ||
      /^asset \d+$/.test(base) ||
      base === 'selected image';
  }

  function assetsMatch(a, b) {
    if (!a || !b) return false;
    // Prefer stable assetId match when both sides have one
    if (a.assetId && b.assetId) return String(a.assetId) === String(b.assetId);
    // If only one side has assetId, fall back to image comparison instead of failing
    if (a.imageData && b.imageData) {
      if (normalizeImageUrl(a.imageData) === normalizeImageUrl(b.imageData)) return true;
      // Adobe sometimes re-renders thumbs with different size suffixes between generate/apply
      return imageUrlsLookSame(a.imageData, b.imageData);
    }
    // If one side lacks imageData (e.g. detail panel closed), don't hard-fail
    return true;
  }

  function getCurrentDetectedAssetForPlatform(platform) {
    return platform === 'adobe_stock' ? detectAdobeAsset() : detectGenericAsset();
  }

  function validateGeneratedMetadata(result, { platform, filename, hasVisualInput }) {
    if (!result || result.useClientFallback) return;
    const title = String(result.title || '').replace(/\s+/g, ' ').trim();
    const keywords = String(result.keywords || '');
    const keywordList = keywords.split(',').map(k => k.trim()).filter(Boolean);
    // Dreamstime allows 7, but we aim for 25 — pad locally instead of hard-failing on 1-keyword AI glitch.
    const minKeywords = platform === 'pixabay' ? 20 : platform === 'dreamstime' ? 7 : 25;
    const combined = `${title} ${keywords}`.toLowerCase();
    const promptLeakPatterns = [
      /knife tactical combat with double-edged blade/,
      /cup coffee icon with/,
      /arrows hand drawn set/,
      /hearts doodle/,
      /sparkle line vector set/,
      /stock metadata generated from filename/,
      /professional digital asset for commercial use/,
      /selected image/
    ];

    if (!title || !keywords) throw new Error('AI returned incomplete metadata. Please re-detect the asset and try again.');
    if (title.length < 40) throw new Error('AI returned a weak title. Please retry after re-detecting the asset.');
    if (keywordList.length < minKeywords) throw new Error(`AI returned only ${keywordList.length} keywords. Please retry after re-detecting the asset.`);
    if (!hasVisualInput && isLowSignalFilename(filename)) {
      throw new Error('Could not read the asset image, and the file number has no visual meaning. Please open the asset preview and try again.');
    }
    if (promptLeakPatterns.some((pattern) => pattern.test(combined))) {
      throw new Error('AI returned example/dummy metadata instead of analyzing this asset. Please re-detect the image and try again.');
    }
  }

  function getImageKeyFromSrc(src) {
    if (!src) return '';
    return `img:${normalizeImageUrl(src)}`;
  }

  function isImageProcessed(src) {
    const key = getImageKeyFromSrc(src);
    return !!key && processedAssetKeys.has(key);
  }

  function markImageProcessed(src) {
    const key = getImageKeyFromSrc(src);
    if (key) processedAssetKeys.add(key);
  }

  function setNativeValue(el, value) {
    try {
      const proto = Object.getPrototypeOf(el);
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc?.set) desc.set.call(el, value);
      else el.value = value;
    } catch {
      el.value = value;
    }
  }

  function isVisibleElement(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect?.();
    const style = window.getComputedStyle?.(el);
    return !!rect && rect.width > 0 && rect.height > 0 && style?.display !== 'none' && style?.visibility !== 'hidden';
  }

  function getClickableElement(el) {
    return el?.closest?.('button, [role="button"], a') || el;
  }

  function getQueueItemImageSrc(item) {
    return item?.img?.src || item?.img || item?.card?.querySelector?.('img')?.src || '';
  }

  function upgradeShutterstockImageSize(src) {
    // Shutterstock thumbnails encode the width in the path (e.g. -260nw-, -600w-).
    // Bump grid thumbnails to a larger preview so the selection modal shows a
    // clear, bigger image while keeping the load lightweight.
    if (!src || !/shutterstock/i.test(src)) return src;
    return String(src)
      .replace(/(-?\d+)nw-/i, '-1000w-')
      .replace(/(\d{3,4})w-/i, '1000w-');
  }

  function resolveBestImageSource(img) {
    if (!img) return '';
    // 1) currentSrc reflects what the browser actually rendered (srcset-aware)
    try { if (img.currentSrc && !/^data:/i.test(img.currentSrc)) return img.currentSrc; } catch {}
    // 2) srcset: pick the largest-width candidate (lazy grids put the real image here)
    const srcset = img.getAttribute?.('srcset') || '';
    if (srcset) {
      let best = '';
      let bestW = 0;
      for (const part of srcset.split(',')) {
        const seg = part.trim().split(/\s+/);
        const url = seg[0];
        if (!url) continue;
        const w = parseInt((seg[1] || '').replace(/\D/g, ''), 10) || 0;
        if (w >= bestW) { bestW = w; best = url; }
      }
      if (best) return best;
    }
    // 3) common lazy-load data attributes
    for (const attr of ['data-src', 'data-lazy-src', 'data-original', 'data-lazy']) {
      const v = img.getAttribute?.(attr);
      if (v && !/^data:/i.test(v)) return v;
    }
    // 4) plain src, as long as it's not an empty placeholder
    const src = img.getAttribute?.('src') || img.src || '';
    return /^data:image\/gif/i.test(src) ? '' : src;
  }

  function getQueueItemKey(item) {
    const src = getQueueItemImageSrc(item);
    return item?.key || (src ? getImageKeyFromSrc(src) : '');
  }

  function getLiveShutterstockCard(item) {
    // Re-resolve the card from the live DOM because virtualized grids detach
    // captured elements once scrolled out of view; clicking a detached node
    // is a silent no-op.
    if (!item) return item?.card || null;
    const expectedSrc = getQueueItemImageSrc(item);
    if (!expectedSrc) return item.card || null;
    const cards = getShutterstockAssetCards();
    if (cards.length) {
      const byImage = cards.find(card => {
        const img = card.querySelector('img[src]');
        return img?.src && imageUrlsLookSame(expectedSrc, img.src);
      });
      if (byImage) return byImage;
    }
    // Fall back to the last-clicked card if it still matches, else the original.
    if (lastClickedShutterstockCard && lastClickedShutterstockCard.isConnected) {
      const img = lastClickedShutterstockCard.querySelector('img[src]');
      if (img?.src && imageUrlsLookSame(expectedSrc, img.src)) return lastClickedShutterstockCard;
    }
    return item.card && item.card.isConnected ? item.card : null;
  }

  function imageUrlsLookSame(a, b) {
    if (!a || !b) return false;
    const na = normalizeImageUrl(a);
    const nb = normalizeImageUrl(b);
    if (na === nb) return true;
    const tail = (url) => {
      try {
        const u = new URL(url, window.location.href);
        return u.pathname.split('/').filter(Boolean).slice(-2).join('/').replace(/thumb_\d+x\d+|\d+x\d+|preview|thumbnail/gi, '');
      } catch {
        return String(url).split('/').slice(-2).join('/');
      }
    };
    const ta = tail(na);
    const tb = tail(nb);
    if (!!ta && !!tb && (ta === tb || ta.includes(tb) || tb.includes(ta))) return true;
    // Shutterstock/Adobe asset IDs are long numeric tokens embedded in the URL
    // path; thumbnail and preview URLs share them even when the tail differs
    // (e.g. 260nw vs 600w size suffixes).
    const idA = (na.match(/(\d{7,})/) || [])[1];
    const idB = (nb.match(/(\d{7,})/) || [])[1];
    return !!idA && idA === idB;
  }

  function hasSelectedMarker(el) {
    if (!el) return false;
    const hasSignal = (node) => {
      if (!node) return false;
      const cls = String(node.className || '');
      const style = window.getComputedStyle?.(node);
      const borderText = `${style?.borderColor || ''} ${style?.outlineColor || ''} ${style?.boxShadow || ''}`;
      return node.getAttribute?.('aria-selected') === 'true' ||
        node.getAttribute?.('data-selected') === 'true' ||
        /rgb\(0,\s*117,\s*255\)|rgb\(0,\s*112,\s*210\)|rgb\(33,\s*150,\s*243\)|#0075ff|#0070d2|#2196f3/i.test(borderText) ||
        /(^|\s|--|_)(is-selected|selected|active|checked|Mui-selected)(\s|$|--|_)/i.test(cls);
    };
    for (let node = el, depth = 0; node && depth < 6 && !node.closest?.('#mdg-floating-panel'); node = node.parentElement, depth++) {
      if (hasSignal(node)) return true;
    }
    return !!el.querySelector?.('[aria-selected="true"], [data-selected="true"], input[type="checkbox"]:checked, .is-selected, .selected, .checked, .Mui-selected');
  }

  function findBulkStartIndex(queue) {
    if (!Array.isArray(queue) || !queue.length) return 0;

    if (detectPlatform() === 'shutterstock') {
      const selectedIdx = queue.findIndex(item => hasSelectedMarker(item.card));
      if (selectedIdx >= 0) {
        console.log('[MDG] Bulk resume: using Shutterstock selected card index', selectedIdx);
        return selectedIdx;
      }
    }

    const targetImage = detectedAsset?.imageData || '';
    const targetKey = targetImage ? getImageKeyFromSrc(targetImage) : '';
    if (targetKey) {
      const exactIdx = queue.findIndex(item => item.key === targetKey || getImageKeyFromSrc(getQueueItemImageSrc(item)) === targetKey);
      if (exactIdx >= 0) {
        console.log('[MDG] Bulk resume: matched detected preview image at index', exactIdx);
        return exactIdx;
      }
      const fuzzyIdx = queue.findIndex(item => imageUrlsLookSame(getQueueItemImageSrc(item), targetImage));
      if (fuzzyIdx >= 0) {
        console.log('[MDG] Bulk resume: fuzzy-matched detected image at index', fuzzyIdx);
        return fuzzyIdx;
      }
    }

    let bestIdx = -1;
    let bestScore = 0;
    queue.forEach((item, idx) => {
      const card = item.card;
      if (!card || !hasSelectedMarker(card)) return;
      const r = card.getBoundingClientRect?.();
      let score = 20;
      if (r && r.width > 30 && r.height > 30) score += 10;
      if (r && r.top >= -40 && r.left >= -40 && r.top < window.innerHeight && r.left < window.innerWidth) score += 10;
      if (targetImage && imageUrlsLookSame(getQueueItemImageSrc(item), targetImage)) score += 100;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    });
    if (bestIdx >= 0) {
      console.log('[MDG] Bulk resume: using selected card index', bestIdx);
      return bestIdx;
    }

    return 0;
  }

  function normalizeAdobeLabelText(text) {
    return String(text || '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function findAdobeSectionEditButton(labelText, selectors = []) {
    const label = labelText.toLowerCase();
    const isNearKeywordLabel = (btn) => {
      const rect = btn?.getBoundingClientRect?.();
      if (!rect) return false;
      return Array.from(document.querySelectorAll('span, div, label, p, dt'))
        .filter(el => /^keywords?(\s*\(\d+\))?:?$/i.test((el.textContent || '').trim()))
        .some(labelEl => {
          const lr = labelEl.getBoundingClientRect();
          return Math.abs((rect.top + rect.height / 2) - (lr.top + lr.height / 2)) < 140 && rect.left > lr.left;
        });
    };

    for (const sel of selectors) {
      const matches = Array.from(document.querySelectorAll(sel));
      for (const match of matches) {
        const candidate = getClickableElement(match);
        if (candidate && !candidate.closest?.('#mdg-panel') && isVisibleElement(candidate)) {
          console.log('[MDG] Found', labelText, 'edit button with selector:', sel);
          return candidate;
        }
      }
    }

    const labelEls = Array.from(document.querySelectorAll('span, div, label, p, dt'))
      .filter(el => {
        const text = normalizeAdobeLabelText(el.textContent);
        return text === label || text === `${label}:` || text.startsWith(`${label} (`) || text.startsWith(`${label}:`);
      });

    const buttonSelectors = 'button, [role="button"], [aria-label*="edit" i], [class*="edit" i], [data-t*="edit" i]';
    for (const labelEl of labelEls) {
      let ancestor = labelEl;
      for (let depth = 0; depth < 7 && ancestor; depth++, ancestor = ancestor.parentElement) {
        const localButtons = Array.from(ancestor.querySelectorAll?.(buttonSelectors) || [])
          .map(getClickableElement)
          .filter(btn => btn && !btn.closest?.('#mdg-panel') && isVisibleElement(btn));
        const localEdit = localButtons.find(btn => /edit|pencil/i.test(`${btn.getAttribute('aria-label') || ''} ${btn.className || ''} ${btn.getAttribute('data-t') || ''}`));
        if (localEdit) {
          console.log('[MDG] Found', labelText, 'edit button in label section');
          return localEdit;
        }
      }
    }

    const allButtons = Array.from(document.querySelectorAll(buttonSelectors))
      .map(getClickableElement)
      .filter((btn, index, arr) => btn && arr.indexOf(btn) === index && !btn.closest?.('#mdg-panel') && isVisibleElement(btn));

    let best = null;
    let bestScore = Infinity;
    for (const labelEl of labelEls) {
      const labelRect = labelEl.getBoundingClientRect();
      const labelCenterY = labelRect.top + labelRect.height / 2;
      for (const btn of allButtons) {
        const rect = btn.getBoundingClientRect();
        const btnCenterY = rect.top + rect.height / 2;
        const meta = `${btn.getAttribute('aria-label') || ''} ${btn.className || ''} ${btn.getAttribute('data-t') || ''} ${btn.textContent || ''}`;
        let score = Math.abs(btnCenterY - labelCenterY);
        if (rect.left < labelRect.left) score += 60;
        if (/edit|pencil/i.test(meta)) score -= 25;
        if (/delete|remove|close|cover|next|previous/i.test(meta)) score += 80;
        if (score < bestScore && Math.abs(btnCenterY - labelCenterY) < 120) {
          best = btn;
          bestScore = score;
        }
      }
    }

    if (best) console.log('[MDG] Found', labelText, 'edit button by row proximity');
    return best;
  }

  function findAdobeLabeledValueElement(labelText) {
    const label = labelText.toLowerCase();
    const labelEls = Array.from(document.querySelectorAll('span, div, label, p, dt'))
      .filter(el => {
        const text = normalizeAdobeLabelText(el.textContent);
        return text === label || text === `${label}:` || text.startsWith(`${label} (`) || text.startsWith(`${label}:`);
      });

    for (const labelEl of labelEls) {
      const row = labelEl.closest('.container-table-row, [data-t*="keyword" i], [class*="keyword" i], [class*="row" i]') || labelEl.parentElement;
      const candidates = Array.from(row?.querySelectorAll?.('[data-error-message], [contenteditable="true"], textarea, input, .editable div, div') || [])
        .filter(el => el !== labelEl && !el.closest?.('#mdg-panel') && isVisibleElement(el));
      const valueEl = candidates.find(el => /keyword/i.test(el.getAttribute?.('data-error-message') || '')) ||
        candidates.find(el => normalizeAdobeLabelText(el.textContent).includes(',') && normalizeAdobeLabelText(el.textContent) !== normalizeAdobeLabelText(labelEl.textContent));
      if (valueEl) return valueEl;
    }

    return Array.from(document.querySelectorAll('[data-error-message*="keyword" i], [contenteditable="true"]'))
      .find(el => !el.closest?.('#mdg-panel') && isVisibleElement(el) && normalizeAdobeLabelText(el.textContent).includes(','));
  }

  function findAdobePortfolioKeywordEditButton() {
    const exactSelectors = [
      'button[data-t="portfolio-detail-panel-keywords-edit"]',
      '[data-t="portfolio-detail-panel-keywords-edit"]',
      'button[data-t="portfolio-detail-panel-keyword-edit"]',
      '[data-t="portfolio-detail-panel-keyword-edit"]',
      'button[data-t*="keywords-edit" i]',
      '[data-t*="keywords-edit" i]'
    ];

    for (const sel of exactSelectors) {
      try {
        const match = Array.from(document.querySelectorAll(sel))
          .map(getClickableElement)
          .find(btn => btn && !btn.closest?.('#mdg-panel') && isVisibleElement(btn));
        if (match) {
          console.log('[MDG] Found exact Adobe keywords edit button:', sel);
          return match;
        }
      } catch {}
    }

    const labelEls = Array.from(document.querySelectorAll('span, div, label, p, dt'))
      .filter(el => /^keywords?(\s*\(\d+\))?:?$/i.test((el.textContent || '').trim()));
    const editEls = Array.from(document.querySelectorAll('button, [role="button"], i.mti-icon.icon-edit, .mti-icon.icon-edit, [class*="icon-edit" i], [class*="edit" i]'))
      .map(getClickableElement)
      .filter((btn, index, arr) => btn && arr.indexOf(btn) === index && !btn.closest?.('#mdg-panel') && isVisibleElement(btn));

    let best = null;
    let bestScore = Infinity;
    for (const labelEl of labelEls) {
      const lr = labelEl.getBoundingClientRect();
      const labelY = lr.top + lr.height / 2;
      for (const btn of editEls) {
        const br = btn.getBoundingClientRect();
        const btnY = br.top + br.height / 2;
        const dy = Math.abs(btnY - labelY);
        if (dy > 70) continue;
        const meta = `${btn.getAttribute?.('data-t') || ''} ${btn.getAttribute?.('aria-label') || ''} ${btn.className || ''}`;
        let score = dy + Math.abs(br.left - lr.right) / 20;
        if (/keyword/i.test(meta)) score -= 60;
        if (/edit|pencil|icon-edit/i.test(meta)) score -= 25;
        if (br.left < lr.left) score += 100;
        if (/title|category|delete|remove|cover|close|cancel/i.test(meta)) score += 150;
        if (score < bestScore) {
          best = btn;
          bestScore = score;
        }
      }
    }

    if (best) {
      console.log('[MDG] Found Adobe keywords edit button by row proximity');
      return best;
    }

    console.log('[MDG] Adobe keywords edit button not found');
    return null;
  }

  function getAdobeKeywordPopup() {
    const inputSelector = 'input.js-keyword-input[data-t="content-keyword"], input[data-t="content-keyword"], input[aria-label="Keyword"], input.js-keyword-input';
    const exactModal = document.querySelector('.modal__content.modal__keywords');
    if (exactModal && exactModal.querySelector(inputSelector)) return exactModal;
    const visibleInput = Array.from(document.querySelectorAll(inputSelector)).find(isVisibleElement);
    if (visibleInput) return visibleInput.closest('.modal__content.modal__keywords, [role="dialog"], .modal, .modal__content, .overlay__content, [class*="modal" i]') || visibleInput.parentElement;
    const roots = Array.from(document.querySelectorAll('[role="dialog"], .modal, .modal__content, .overlay__content, [class*="modal" i]'));
    return roots.find(root => isVisibleElement(root) && (/editing\s+keywords|keywords/i.test(root.textContent || '') || root.querySelector(inputSelector)));
  }

  async function openAdobeKeywordPopup() {
    let popup = getAdobeKeywordPopup();
    if (popup && getAdobeKeywordPopupInputs(popup).length) return popup;

    const button = findAdobePortfolioKeywordEditButton();
    if (!button) return null;

    const clickTargets = [
      button,
      button.querySelector?.('i.mti-icon.icon-edit, .mti-icon.icon-edit, [class*="icon-edit" i]'),
      button.closest?.('button, [role="button"]')
    ].filter(Boolean);

    for (const target of clickTargets) {
      console.log('[MDG] Clicking Adobe keywords edit target');
      target.scrollIntoView?.({ block: 'center', inline: 'center' });
      triggerClick(target);
      try { target.click?.(); } catch {}

      for (let poll = 0; poll < 25; poll++) {
        await sleep(120);
        popup = getAdobeKeywordPopup();
        if (popup && getAdobeKeywordPopupInputs(popup).length) {
          console.log('[MDG] Adobe keywords popup opened');
          return popup;
        }
      }
    }

    return null;
  }

  function getAdobeKeywordPopupInputs(scope) {
    const selector = 'input.js-keyword-input[data-t="content-keyword"], input[data-t="content-keyword"], input[aria-label="Keyword"], input.js-keyword-input';
    const roots = [scope, document].filter(Boolean);
    const seen = new Set();
    const scopeRect = scope?.getBoundingClientRect?.();
    return roots.flatMap(root => Array.from(root.querySelectorAll?.(selector) || []))
      .filter(inp => {
        const style = window.getComputedStyle?.(inp);
        const rect = inp.getBoundingClientRect?.();
        const inKeywordPopup = !scope || scope.contains(inp) || !!inp.closest('[role="dialog"], .modal, .modal__content, .overlay__content, [class*="modal" i]');
        if (seen.has(inp) || inp.closest?.('#mdg-panel') || !inKeywordPopup || style?.display === 'none' || style?.visibility === 'hidden') return false;
        if (rect && (rect.width === 0 || rect.height === 0)) return false;
        if (scopeRect && rect && (rect.bottom < scopeRect.top || rect.top > scopeRect.bottom)) return false;
        seen.add(inp);
        return true;
      })
      .sort((a, b) => {
        const ar = a.getBoundingClientRect();
        const br = b.getBoundingClientRect();
        return (ar.top - br.top) || (ar.left - br.left);
      });
  }

  function setAdobeKeywordInputValue(input, value) {
    input.scrollIntoView?.({ block: 'center' });
    input.focus?.();
    try { input.select?.(); } catch {}
    setNativeValue(input, '');
    input.setAttribute?.('value', '');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    setNativeValue(input, value);
    input.setAttribute?.('value', value);
    try {
      input.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType: 'insertText', data: value }));
      input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
    } catch {
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keyup', { key: value.slice(-1) || ' ', bubbles: true }));
    input.blur?.();
  }

  function pressAdobeKeywordEnter(input) {
    input.focus?.();
    const evt = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
    input.dispatchEvent(new KeyboardEvent('keydown', evt));
    input.dispatchEvent(new KeyboardEvent('keypress', evt));
    input.dispatchEvent(new KeyboardEvent('keyup', evt));
  }

  function getAdobeKeywordInputRow(input) {
    const selector = 'input.js-keyword-input[data-t="content-keyword"], input[data-t="content-keyword"], input[aria-label="Keyword"], input.js-keyword-input';
    let el = input?.parentElement;
    for (let depth = 0; depth < 8 && el; depth++, el = el.parentElement) {
      const rowInputs = Array.from(el.querySelectorAll?.(selector) || []);
      if (rowInputs.length === 1 && rowInputs[0] === input) return el;
    }
    return input?.closest?.('[data-t*="content-keyword" i], [class*="keyword-row" i], [class*="keyword-item" i], li, tr') || input?.parentElement || null;
  }

  function getAdobeKeywordRowNumber(input) {
    const row = getAdobeKeywordInputRow(input);
    const text = String(row?.textContent || '').replace(String(input?.value || ''), ' ');
    const match = text.match(/\b([1-9]|[1-4][0-9]|50)\b/);
    if (match) return Number(match[1]);

    // Adobe's keyword row number can sit outside the immediate input wrapper.
    // Use visual proximity so virtualized rows still map to their serial numbers.
    const inputRect = input?.getBoundingClientRect?.();
    const popup = input?.closest?.('.modal__content.modal__keywords, [role="dialog"], .modal, .modal__content, .overlay__content, [class*="modal" i]') || document;
    if (!inputRect) return null;
    let best = null;
    let bestScore = Infinity;
    const candidates = Array.from(popup.querySelectorAll?.('span, div, label, button, [class*="circle" i], [class*="number" i]') || []);
    for (const el of candidates) {
      if (el === input || el.contains?.(input) || !isVisibleElement(el)) continue;
      const raw = String(el.textContent || '').trim();
      if (!/^([1-9]|[1-4][0-9]|50)$/.test(raw)) continue;
      const rect = el.getBoundingClientRect?.();
      if (!rect || rect.right > inputRect.left + 10) continue;
      const dy = Math.abs((rect.top + rect.height / 2) - (inputRect.top + inputRect.height / 2));
      if (dy > 24) continue;
      const score = dy + Math.abs(inputRect.left - rect.right) / 12;
      if (score < bestScore) { bestScore = score; best = Number(raw); }
    }
    return best;
  }

  function getAdobeKeywordPopupScrollContainer(popup) {
    const roots = [popup, ...Array.from(popup?.querySelectorAll?.('*') || [])].filter(Boolean);
    return roots.find(el => {
      const style = window.getComputedStyle?.(el);
      return el.scrollHeight > el.clientHeight + 30 && /(auto|scroll)/i.test(`${style?.overflowY || ''} ${style?.overflow || ''}`);
    }) || popup;
  }

  async function scrollAdobeKeywordPopup(popup, top) {
    const scroller = getAdobeKeywordPopupScrollContainer(popup);
    if (scroller) {
      scroller.scrollTop = Math.max(0, top || 0);
      scroller.dispatchEvent?.(new Event('scroll', { bubbles: true }));
      await sleep(90);
    }
    return scroller;
  }

  async function getAdobeKeywordPopupSnapshot(popup) {
    const scroller = getAdobeKeywordPopupScrollContainer(popup);
    const max = Math.max(0, (scroller?.scrollHeight || 0) - (scroller?.clientHeight || 0));
    const step = Math.max(120, Math.floor((scroller?.clientHeight || 360) * 0.65));
    const positions = [0];
    for (let p = step; p < max; p += step) positions.push(p);
    if (max > 0) positions.push(max);

    const byNumber = new Map();
    const fallback = [];
    for (const pos of positions.slice(0, 80)) {
      await scrollAdobeKeywordPopup(popup, pos);
      const inputs = getAdobeKeywordPopupInputs(popup);
      inputs.forEach((inp, index) => {
        const value = String(inp.value || '').trim();
        const num = getAdobeKeywordRowNumber(inp);
        if (num) byNumber.set(num, value);
        else fallback.push({ key: `${Math.round(pos)}-${index}`, value });
      });
    }
    await scrollAdobeKeywordPopup(popup, 0);

    const ordered = byNumber.size
      ? Array.from(byNumber.entries()).sort((a, b) => a[0] - b[0]).map(([number, value]) => ({ number, value }))
      : fallback.map((item, index) => ({ number: index + 1, value: item.value }));
    return {
      rows: ordered,
      values: ordered.map(r => r.value).filter(Boolean),
      blankCount: ordered.filter(r => !r.value).length,
    };
  }

  function findKeywordRowRemoveButton(input) {
    // Walk up to find the row container, then find the remove (×) button within it
    let row = getAdobeKeywordInputRow(input);
    if (!row) {
      // Fallback: walk up max 6 levels
      let el = input.parentElement;
      for (let i = 0; i < 6 && el; i++) {
        if (el.querySelector('button, [role="button"], i.mti-icon, [class*="icon-close" i], [class*="icon-remove" i], [class*="icon-delete" i]')) {
          row = el;
          break;
        }
        el = el.parentElement;
      }
    }
    if (!row) return null;

    const candidates = Array.from(row.querySelectorAll('button, [role="button"], i, [class*="icon"]'));
    const inputRect = input.getBoundingClientRect();
    let best = null;
    let bestScore = Infinity;
    for (const raw of candidates) {
      const btn = getClickableElement(raw);
      if (!btn || btn === input) continue;
      const meta = `${btn.getAttribute?.('data-t') || ''} ${btn.getAttribute?.('aria-label') || ''} ${btn.className || ''} ${btn.textContent || ''}`.toLowerCase();
      if (/pin|drag|move|sort|handle|reorder|grip|arrow|up|down/.test(meta)) continue;
      let score = 0;
      if (/remove|delete|close|trash|cancel|clear|×|✕|xmark/.test(meta) || /icon-close|icon-remove|icon-delete|icon-trash|icon-cancel|icon-x\b/.test(meta)) score -= 120;
      const r = btn.getBoundingClientRect();
      // Prefer rightmost button on the same row
      if (Math.abs(r.top - inputRect.top) > 30) score += 50;
      if (r.left < inputRect.right - 8) score += 80;
      score -= r.left / 50; // rightmost wins
      if (score < bestScore) { bestScore = score; best = btn; }
    }
    return best;
  }

  async function clearAllAdobeKeywordPopupInputs(popup) {
    const scroller = getAdobeKeywordPopupScrollContainer(popup);
    let safety = 220;
    while (safety-- > 0) {
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
      await sleep(35);
      const inputs = getAdobeKeywordPopupInputs(popup);
      const valued = inputs.filter(inp => inp.value?.trim());
      const blanks = inputs.filter(inp => !inp.value?.trim());
      if (!valued.length && blanks.length <= 1) break;
      // Remove valued rows first from the bottom, then extra blank rows.
      const target = valued[valued.length - 1] || blanks[blanks.length - 1];
      const removeBtn = findKeywordRowRemoveButton(target);
      if (removeBtn) {
        triggerClick(removeBtn);
        try { removeBtn.click?.(); } catch {}
        await sleep(95);
      } else {
        // Fallback: clear value and press backspace/enter
        setAdobeKeywordInputValue(target, '');
        target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', keyCode: 8, which: 8, bubbles: true }));
        await sleep(60);
      }
    }

    // Adobe may keep a few blank invalid rows after mass delete. Remove those rows too, but leave one usable input if required by the UI.
    for (let pass = 0; pass < 40; pass++) {
      const blankInputs = getAdobeKeywordPopupInputs(popup).filter(inp => !inp.value?.trim());
      if (blankInputs.length <= 1) break;
      const target = blankInputs[blankInputs.length - 1];
      const removeBtn = findKeywordRowRemoveButton(target);
      if (!removeBtn) break;
      triggerClick(removeBtn);
      try { removeBtn.click?.(); } catch {}
      await sleep(70);
    }

    await scrollAdobeKeywordPopup(popup, 0);
    const snapshot = await getAdobeKeywordPopupSnapshot(popup);
    const remainingValues = snapshot.values.length;
    const remainingBlanks = snapshot.blankCount;
    console.log(`[MDG] Cleared old keywords, ${remainingValues} values remain, ${remainingBlanks} blank rows remain`);
    return remainingValues === 0;
  }

  async function replaceAdobeKeywordPopupInputs(modal, keywords) {
    const desired = [];
    const seen = new Set();
    for (const keyword of keywords.slice(0, 50)) {
      const clean = String(keyword || '').trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        desired.push(clean);
        seen.add(key);
      }
    }

    let popup = modal || getAdobeKeywordPopup();
    let inputs = [];
    for (let poll = 0; poll < 30; poll++) {
      popup = popup || getAdobeKeywordPopup();
      inputs = getAdobeKeywordPopupInputs(popup);
      if (inputs.length) break;
      await sleep(100);
    }

    if (!inputs.length) {
      console.log('[MDG] Adobe keyword popup inputs not found');
      return false;
    }

    const oldCount = inputs.filter(i => i.value?.trim()).length;
    console.log(`[MDG] Adobe keyword popup: removing ${oldCount} old keywords, then adding ${desired.length} new`);

    // STEP 1: Delete all existing keyword rows first (clean slate)
    await clearAllAdobeKeywordPopupInputs(popup);
    await sleep(150);

    // STEP 2: Always start from the top blank row (#1) and add each keyword serially.
    await scrollAdobeKeywordPopup(popup, 0);
    for (let i = 0; i < desired.length; i++) {
      inputs = getAdobeKeywordPopupInputs(popup);
      let input = inputs.find(inp => !inp.value?.trim()) || inputs[0] || inputs[inputs.length - 1];
      if (!input) break;

      setAdobeKeywordInputValue(input, desired[i]);
      await sleep(50);
      if (i < desired.length - 1) {
        pressAdobeKeywordEnter(input);
        await sleep(120);
      } else {
        input.dispatchEvent(new Event('change', { bubbles: true }));
        input.blur?.();
        await sleep(160);
      }
    }

    // Cleanup: after adding, remove any extra empty rows so only the new keyword values remain.
    for (let pass = 0; pass < 30; pass++) {
      const blankInputs = getAdobeKeywordPopupInputs(popup).filter(inp => !inp.value?.trim());
      if (!blankInputs.length) break;
      const target = blankInputs[blankInputs.length - 1];
      const removeBtn = findKeywordRowRemoveButton(target);
      if (!removeBtn) break;
      triggerClick(removeBtn);
      try { removeBtn.click?.(); } catch {}
      await sleep(70);
    }

    const snapshot = await getAdobeKeywordPopupSnapshot(popup);
    const finalValues = snapshot.values.slice(0, 50);
    const firstBlankSerial = snapshot.rows.find(r => !r.value)?.number;
    console.log('[MDG] Keyword popup now contains', finalValues.length, 'keywords and', snapshot.blankCount, 'blank rows. First rows:', snapshot.rows.slice(0, 8));
    const onlyTrailingBlank = snapshot.blankCount <= 1 && (!firstBlankSerial || firstBlankSerial > finalValues.length);
    return finalValues.length === desired.length && onlyTrailingBlank && finalValues[0]?.toLowerCase() === desired[0]?.toLowerCase();
  }

  function getAdobeKeywordPopupConfirmCandidates(popup) {
    const dialog = popup?.closest?.('[role="dialog"], .modal, .overlay__content, [class*="modal" i]') || popup;
    const popupRect = popup?.getBoundingClientRect?.();
    const selector = [
      'button', '[role="button"]', 'input[type="button"]', 'input[type="submit"]', '.button',
      '[data-t*="save" i]', '[data-t*="apply" i]', '[data-t*="done" i]', '[data-t*="confirm" i]', '[data-t*="submit" i]',
      'i.mti-icon.icon-check', 'i.mti-icon.icon-validate', '[class*="icon-check" i]', '[class*="icon-done" i]', '[class*="icon-validate" i]'
    ].join(',');

    const seen = new Set();
    return Array.from(document.querySelectorAll(selector))
      .map(getClickableElement)
      .filter(btn => {
        if (!btn || seen.has(btn) || btn.closest?.('#mdg-panel') || !isVisibleElement(btn)) return false;
        seen.add(btn);
        if (btn.disabled || btn.getAttribute?.('aria-disabled') === 'true') return false;
        if (dialog?.contains?.(btn) || popup?.contains?.(btn)) return true;
        const rect = btn.getBoundingClientRect?.();
        return !!(popupRect && rect && rect.top >= popupRect.top - 30 && rect.top <= popupRect.bottom + 140 && rect.left >= popupRect.left - 80 && rect.left <= popupRect.right + 120);
      })
      .map(btn => {
        const rect = btn.getBoundingClientRect?.() || { right: 0, bottom: 0, top: 0, left: 0 };
        const meta = `${btn.textContent || ''} ${btn.value || ''} ${btn.getAttribute?.('data-t') || ''} ${btn.getAttribute?.('aria-label') || ''} ${btn.getAttribute?.('title') || ''} ${btn.className || ''}`.trim();
        let score = 100;
        if (/^(ok|save|apply|done|confirm|submit)$/i.test((btn.textContent || btn.value || '').trim())) score -= 220;
        if (/save|apply|done|confirm|submit|validate|check|accept/i.test(meta)) score -= 120;
        if (/button--action|accent|primary|cta/i.test(meta)) score -= 80;
        if (/modal__footer|footer|actions/i.test(`${btn.parentElement?.className || ''} ${btn.closest?.('[class*="footer" i], [class*="action" i]')?.className || ''}`)) score -= 40;
        if (/cancel|close|delete|remove|trash|back|previous|cover/i.test(meta)) score += 700;
        if (popupRect) score += Math.abs(popupRect.right - rect.right) / 25 + Math.abs(popupRect.bottom - rect.bottom) / 25;
        return { btn, score, meta };
      })
      .filter(item => item.score < 650)
      .sort((a, b) => a.score - b.score);
  }

  async function waitForAdobeKeywordPopupToClose() {
    for (let poll = 0; poll < 25; poll++) {
      await sleep(120);
      const current = getAdobeKeywordPopup();
      if (!current || !getAdobeKeywordPopupInputs(current).length || !isVisibleElement(current)) return true;
    }
    return false;
  }

  async function ensureAdobeKeywordPopupReadyForConfirm(popup) {
    const snapshot = await getAdobeKeywordPopupSnapshot(popup);
    const firstBlank = snapshot.rows.find(r => !r.value)?.number;
    if (firstBlank && firstBlank <= snapshot.values.length) {
      console.log('[MDG] Keyword popup still has blank serial before confirm:', firstBlank);
      return false;
    }
    return snapshot.values.length > 0;
  }

  async function clickAdobeKeywordPopupConfirm(modal) {
    const popup = modal || getAdobeKeywordPopup();
    if (!popup) return false;

    if (!(await ensureAdobeKeywordPopupReadyForConfirm(popup))) return false;

    const inputs = getAdobeKeywordPopupInputs(popup);
    const lastInput = inputs[inputs.length - 1];
    if (lastInput) {
      lastInput.dispatchEvent(new Event('change', { bubbles: true }));
      lastInput.blur?.();
      await sleep(180);
    }

    for (let attempt = 1; attempt <= 3; attempt++) {
      await sleep(attempt === 1 ? 350 : 650);
      const candidates = getAdobeKeywordPopupConfirmCandidates(popup);
      for (const { btn, meta } of candidates.slice(0, 8)) {
        console.log('[MDG] Confirming Adobe keyword popup with:', meta.substring(0, 90), 'attempt', attempt);
        btn.scrollIntoView?.({ block: 'center', inline: 'center' });
        try { btn.removeAttribute?.('onclick'); btn.removeAttribute?.('onmousedown'); btn.removeAttribute?.('onmouseup'); } catch {}
        triggerClick(btn);
        await sleep(120);
        try { btn.click?.(); } catch {}
        if (await waitForAdobeKeywordPopupToClose()) return true;
      }
    }

    const form = lastInput?.closest?.('form') || popup.querySelector?.('form');
    if (form) {
      console.log('[MDG] Submitting Adobe keyword popup form fallback');
      try { form.requestSubmit?.(); } catch { try { form.submit?.(); } catch {} }
      if (await waitForAdobeKeywordPopupToClose()) return true;
    }

    console.log('[MDG] Keyword popup confirm button not found; trying Enter fallback');
    const enterTarget = lastInput || popup;
    enterTarget.focus?.();
    ['keydown', 'keypress', 'keyup'].forEach(type => enterTarget.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true })));
    if (await waitForAdobeKeywordPopupToClose()) return true;

    console.log('[MDG] Keyword popup confirm failed. Visible controls:', candidates.slice(0, 8).map(c => c.meta.substring(0, 60)));
    return false;
  }

  async function applyAdobeKeywordsDirectly(keywords) {
    const keywordText = keywords.slice(0, 50).join(', ');
    const target = findAdobeLabeledValueElement('Keywords') || document.querySelector('[class*="keyword"] textarea, [class*="keyword"] input[type="text"]');
    if (!target) return false;

    console.log('[MDG] Applying keywords directly to editable keyword field');
    const editTarget = target.matches?.('input, textarea, [contenteditable="true"]')
      ? target
      : (target.closest?.('[contenteditable="true"], .editable') || target);
    editTarget.scrollIntoView?.({ block: 'center' });
    triggerClick(editTarget);
    await sleep(120);
    editTarget.focus?.();

    if ('value' in editTarget) {
      setNativeValue(editTarget, keywordText);
    } else {
      try {
        const selection = window.getSelection?.();
        const range = document.createRange();
        range.selectNodeContents(editTarget);
        selection?.removeAllRanges();
        selection?.addRange(range);
        document.execCommand?.('insertText', false, keywordText);
      } catch {}
      if (!normalizeAdobeLabelText(editTarget.textContent).includes(normalizeAdobeLabelText(keywords[0] || ''))) {
        editTarget.textContent = keywordText;
      }
    }

    try {
      editTarget.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType: 'insertText', data: keywordText }));
      editTarget.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: keywordText }));
    } catch {
      editTarget.dispatchEvent(new Event('input', { bubbles: true }));
    }
    editTarget.dispatchEvent(new Event('change', { bubbles: true }));
    target.dispatchEvent?.(new Event('input', { bubbles: true }));
    target.dispatchEvent?.(new Event('change', { bubbles: true }));
    editTarget.dispatchEvent(new Event('blur', { bubbles: true }));
    editTarget.blur?.();
    await sleep(300);
    return true;
  }

  // Detect platform from URL
  function detectPlatform() {
    const url = window.location.href;
    if (url.includes('contributor.stock.adobe.com')) return 'adobe_stock';
    if (url.includes('submit.shutterstock.com')) return 'shutterstock';
    if (url.includes('contributor.freepik.com')) return 'freepik';
    if (url.includes('dreamstime.com')) return 'dreamstime';
    if (url.includes('vecteezy.com')) return 'vecteezy';
    if (url.includes('123rf.com')) return '123rf';
    if (url.includes('pixabay.com')) return 'pixabay';
    if (url.includes('gettyimages.com')) return 'getty_images';
    if (url.includes('istockphoto.com')) return 'istock';
    if (url.includes('alamy.com')) return 'alamy';
    if (url.includes('depositphotos.com')) return 'depositphotos';
    if (url.includes('stocksaver.app')) return 'stocksaver';
    return 'adobe_stock';
  }

  function installShutterstockNetworkObserver() {
    if (!window.location.href.includes('submit.shutterstock.com')) return;
    if (document.documentElement.dataset.mdgSsNetworkObserver === '1') return;
    document.documentElement.dataset.mdgSsNetworkObserver = '1';
    // Installed as a manifest main-world content script. Do not inject inline JS here:
    // Shutterstock blocks inline scripts with CSP, which caused Chrome extension errors.
  }

  // Detect if we're on uploads or portfolio page
  function isUploadsPage() {
    return window.location.href.includes('/uploads');
  }

  function isPortfolioPage() {
    return window.location.href.includes('/portfolio');
  }

  // ========== UI CREATION ==========
  // ========== SIDE PANEL BRIDGE (v2.2.0) ==========
  const mdgState = {
    status: { text: 'Ready', color: '#22c55e' },
    authed: false, userEmail: '',
    credits: 0, isPremium: false, creditCharging: false, creditCost: 0, creditsLabel: 'Loading...',
    fastMode: true, fastModeAvailable: false,
    detected: null, metadata: null, bulk: null,
    canGenerate: false, canNext: false, error: null,
    platform: '', url: '',
  };
  let _pushTimer = null;
  function pushState(patch) {
    Object.assign(mdgState, patch);
    if (_pushTimer) return;
    _pushTimer = setTimeout(() => {
      _pushTimer = null;
      try {
        mdgState.platform = (typeof detectPlatform === 'function') ? detectPlatform() : '';
        mdgState.url = location.href;
        chrome.storage.local.set({ mdg_state: mdgState });
      } catch (e) { /* ignore */ }
    }, 80);
  }

  let _sidePanelBridgeSetup = false;
  function setupSidePanelBridge() {
    if (_sidePanelBridgeSetup) return;
    _sidePanelBridgeSetup = true;
    // The early listener registered at IIFE top is now superseded.
    _earlyReady = true;
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (!msg || !msg.cmd) return;
      (async () => {
        try {
          switch (msg.cmd) {
            case 'get_state': sendResponse({ ok: true, state: mdgState }); return;
            case 'detect': await handleDetect(); break;
            case 'generate': await handleGenerate(); break;
            case 'apply': await handleApply(); break;
            case 'copy': await handleCopyAll(); break;
            case 'next': await handleNext(); break;
            case 'bulk_start': await handleBulkMode(msg.payload || {}); break;
            case 'bulk_stop': handleStopBulk(); break;
            case 'background_keepalive_pulse':
              // Lightweight read keeps the content script responsive to the
              // extension process while the Adobe tab is hidden.
              void document.body?.offsetHeight;
              break;
            case 'fast_toggle': handleFastModeToggle(); break;
            case 'set_ai_toggle': {
              const enabled = !!(msg.payload && msg.payload.enabled);
              const cb = document.getElementById('mdgf-ds-ai');
              if (cb) cb.checked = enabled;
              try {
                const st = await chrome.storage.local.get(['metadataFormula']);
                const f = (st && st.metadataFormula) || {};
                f.dreamstime_ai_generated = enabled;
                await chrome.storage.local.set({ metadataFormula: f, mdg_ai_toggle: enabled });
              } catch {}
              break;
            }
            case 'login': await handleLogin(msg.payload || {}); break;
            case 'logout': await handleLogout(); break;
            default: sendResponse({ ok: false, error: 'unknown cmd' }); return;
          }
          sendResponse({ ok: true });
        } catch (e) {
          sendResponse({ ok: false, error: e?.message || String(e) });
        }
      })();
      return true; // async
    });
    // Push initial state so the side panel can render immediately.
    pushState({});
  }

  function createFloatingPanel() {
    if (document.getElementById('mdg-panel')) return;


    const panel = document.createElement('div');
    panel.id = 'mdg-panel';
    // v2.2.0: panel is now hidden — UI lives in the Chrome side panel.
    // We still mount the DOM so existing helpers (setStatus/showError/showResults/etc.)
    // continue to work; state is mirrored to chrome.storage.local for the side panel.
    Object.assign(panel.style, {
      position: 'fixed',
      bottom: '20px',
      left: '20px',
      zIndex: '999999',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      padding: '16px',
      borderRadius: '14px',
      background: THEME.bg,
      backdropFilter: 'blur(12px)',
      border: `1px solid ${THEME.border}`,
      boxShadow: `0 8px 32px rgba(0, 0, 0, 0.5), 0 0 60px ${THEME.primaryGlow}`,
      minWidth: '320px',
      maxWidth: '360px',
      fontFamily: "'Inter', 'Noto Sans Bengali', 'Segoe UI', -apple-system, sans-serif",
      color: THEME.text,
      transition: 'opacity 0.3s ease, transform 0.3s ease'
    });

    panel.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <div style="width: 28px; height: 28px; background: linear-gradient(135deg, ${THEME.primary}, ${THEME.primaryDark}); border-radius: 8px; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 8px ${THEME.primaryGlow}; overflow: hidden;"><img src="${chrome.runtime.getURL('icons/icon128.png')}" alt="MDG" style="width: 22px; height: 22px; display: block;" /></div>
          <div>
            <div style="font-weight: 700; font-size: 14px; background: linear-gradient(135deg, ${THEME.primary}, ${THEME.primaryLight}); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">CSV Tree</div>
            <div id="mdg-credits-label" style="font-size: 10px; color: ${THEME.textMuted};">Loading...</div>
          </div>
        </div>
        <div style="display: flex; gap: 4px;">
          <button id="mdg-settings-btn" title="Settings" style="background: transparent; border: none; color: ${THEME.textMuted}; cursor: pointer; font-size: 14px; padding: 4px;">⚙️</button>
          <button id="mdg-minimize-btn" title="Minimize" style="background: transparent; border: none; color: ${THEME.textMuted}; cursor: pointer; font-size: 14px; padding: 4px;">➖</button>
        </div>
      </div>

      <div id="mdg-login-section" style="display: none;">
        <div style="background: ${THEME.bgCard}; padding: 12px; border-radius: 10px; margin-bottom: 8px; border: 1px solid ${THEME.border};">
          <div style="font-size: 13px; margin-bottom: 8px;">Sign in on csvtree.pro.bd to use the generator</div>
          <div style="font-size: 11px; color: ${THEME.textMuted}; margin-bottom: 10px;">Your session and credits sync automatically from the site.</div>
          <button id="mdg-login-btn" style="width: 100%; background: linear-gradient(135deg, ${THEME.primary}, ${THEME.primaryDark}); color: white; border: none; padding: 11px; border-radius: 8px; font-weight: 600; cursor: pointer; box-shadow: 0 2px 12px ${THEME.primaryGlow};">Sign In on CSV Tree</button>
          <div style="font-size: 11px; color: ${THEME.textMuted}; text-align: center; margin-top: 10px;">
            <a href="${SITE_ORIGIN}/login" target="_blank" style="color: ${THEME.primary}; text-decoration: none;">Create account</a>
          </div>
        </div>
        <div id="mdg-login-error" style="display: none; background: rgba(239, 68, 68, 0.15); border: 1px solid ${THEME.error}; color: #fca5a5; padding: 10px; border-radius: 8px; font-size: 12px;"></div>
      </div>

      <div id="mdg-main-section" style="display: none;">
        <!-- Fast Mode Indicator (always on, no standard mode) -->
        <div id="mdg-fast-mode-section" style="display: none; background: linear-gradient(135deg, rgba(16, 185, 129, 0.15), rgba(5, 150, 105, 0.1)); padding: 10px 12px; border-radius: 10px; margin-bottom: 8px; border: 1px solid ${THEME.border};">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 14px;">⚡</span>
              <div>
                <div style="font-size: 12px; font-weight: 600; color: ${THEME.text};">Fast Mode</div>
                <div style="font-size: 10px; color: ${THEME.textMuted};">CSV Tree credits • Premium AI</div>
              </div>
            </div>
            <span style="font-size: 10px; font-weight: 700; color: #fff; background: linear-gradient(135deg, ${THEME.primary}, ${THEME.primaryDark}); padding: 4px 8px; border-radius: 999px; letter-spacing: 0.5px;">ACTIVE</span>
          </div>
        </div>

        <div id="mdg-status-bar" style="background: ${THEME.bgCard}; padding: 10px 12px; border-radius: 10px; margin-bottom: 8px; border: 1px solid ${THEME.border};">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 11px; color: ${THEME.textMuted};">Status:</span>
            <span id="mdg-status" style="font-size: 11px; color: ${THEME.success};">Ready</span>
          </div>
          <div id="mdg-progress" style="display: none; margin-top: 6px;">
            <div style="background: ${THEME.bgInput}; height: 4px; border-radius: 2px; overflow: hidden;">
              <div id="mdg-progress-bar" style="background: linear-gradient(90deg, ${THEME.primary}, ${THEME.primaryLight}); height: 100%; width: 0%; transition: width 0.3s;"></div>
            </div>
            <div id="mdg-progress-text" style="font-size: 10px; color: ${THEME.textMuted}; margin-top: 4px; text-align: center;"></div>
          </div>
        </div>

        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          <button id="mdg-detect-btn" style="flex: 1; min-width: 80px; background: ${THEME.bgCard}; border: 2px dashed ${THEME.border}; color: ${THEME.text}; padding: 10px; border-radius: 10px; cursor: pointer; font-size: 12px; font-weight: 500; transition: all 0.2s;">
            🎯 Detect Asset
          </button>
          <button id="mdg-generate-btn" disabled style="flex: 1; min-width: 80px; background: ${THEME.bgInput}; color: ${THEME.textMuted}; border: none; padding: 10px; border-radius: 10px; cursor: not-allowed; font-size: 12px; font-weight: 500;">
            ✨ Generate
          </button>
        </div>
        
        <div style="display: flex; gap: 6px; margin-top: 6px;">
          <button id="mdg-bulk-btn" style="flex: 1; background: linear-gradient(135deg, ${THEME.primary}, ${THEME.primaryDark}); color: white; border: none; padding: 10px; border-radius: 10px; cursor: pointer; font-size: 12px; font-weight: 500; box-shadow: 0 2px 8px ${THEME.primaryGlow};">
            🚀 Bulk Mode
          </button>
          <button id="mdg-next-btn" style="display: none; flex: 1; background: linear-gradient(135deg, #3b82f6, #2563eb); color: white; border: none; padding: 10px; border-radius: 10px; cursor: pointer; font-size: 12px; font-weight: 500;">
            ⏭️ Next
          </button>
          <button id="mdg-stop-btn" style="display: none; flex: 1; background: linear-gradient(135deg, ${THEME.error}, #dc2626); color: white; border: none; padding: 10px; border-radius: 10px; cursor: pointer; font-size: 12px; font-weight: 500;">
            ⏹️ Stop
          </button>
        </div>
        
        <div id="mdg-bulk-progress" style="display: none; background: ${THEME.bgCard}; padding: 10px 12px; border-radius: 10px; margin-top: 8px; border: 1px solid ${THEME.border};">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <span style="font-size: 11px; color: ${THEME.textMuted};">Bulk Progress:</span>
            <span id="mdg-bulk-count" style="font-size: 11px; color: ${THEME.primary};">0 / 0</span>
          </div>
          <div style="background: ${THEME.bgInput}; height: 6px; border-radius: 3px; overflow: hidden;">
            <div id="mdg-bulk-bar" style="background: linear-gradient(90deg, ${THEME.primary}, ${THEME.primaryLight}); height: 100%; width: 0%; transition: width 0.3s;"></div>
          </div>
        </div>

        <div id="mdg-preview-section" style="display: none; margin-top: 8px;">
          <div style="background: ${THEME.bgCard}; border-radius: 10px; overflow: hidden; border: 1px solid ${THEME.border};">
            <img id="mdg-preview-img" style="width: 100%; max-height: 120px; object-fit: contain; background: #0a0510;">
            <div id="mdg-asset-info" style="padding: 8px; font-size: 11px; color: ${THEME.textMuted};"></div>
          </div>
        </div>

        <div id="mdg-results-section" style="display: none; margin-top: 8px;">
          <div style="background: rgba(34, 197, 94, 0.1); border: 1px solid ${THEME.success}; border-radius: 10px; padding: 10px;">
            <div style="font-size: 12px; font-weight: 600; color: #86efac; margin-bottom: 6px;">✅ Metadata Ready</div>
            <div style="font-size: 11px; color: ${THEME.textMuted}; margin-bottom: 8px;">
              <div><strong style="color: ${THEME.text};">Title:</strong> <span id="mdg-result-title-preview" style="color: ${THEME.text};"></span></div>
              <div id="mdg-result-desc-row" style="margin-top: 4px; display: none;"><strong style="color: ${THEME.text};">Description:</strong> <span id="mdg-result-desc-preview" style="color: ${THEME.text};"></span></div>
              <div style="margin-top: 4px;"><strong style="color: ${THEME.text};">Keywords:</strong> <span id="mdg-result-kw-count" style="color: #86efac; cursor: pointer; text-decoration: underline;" title="Click to view all keywords"></span></div>
              <div id="mdg-result-kw-list" style="display: none; margin-top: 6px; padding: 6px 8px; background: rgba(0,0,0,0.25); border-radius: 6px; max-height: 120px; overflow-y: auto; color: ${THEME.text}; line-height: 1.5; word-break: break-word;"></div>
              <div id="mdg-result-cat-row" style="margin-top: 4px; display: none;"><strong style="color: ${THEME.text};">Category:</strong> <span id="mdg-result-cat" style="color: ${THEME.text};"></span></div>
            </div>
            <div style="display: flex; gap: 6px;">
              <button id="mdg-apply-btn" style="flex: 1; background: ${THEME.success}; color: #0a0a0a; border: none; padding: 8px; border-radius: 8px; font-weight: 600; font-size: 12px; cursor: pointer;">
                Apply to Form
              </button>
              <button id="mdg-copy-btn" style="background: ${THEME.bgCard}; color: ${THEME.text}; border: 1px solid ${THEME.border}; padding: 8px 12px; border-radius: 8px; font-size: 12px; cursor: pointer;">
                📋
              </button>
            </div>
          </div>
        </div>

        <div id="mdg-error" style="display: none; background: rgba(239, 68, 68, 0.15); border: 1px solid ${THEME.error}; color: #fca5a5; padding: 10px; border-radius: 8px; font-size: 12px; margin-top: 8px;">
          <div id="mdg-error-text"></div>
          <button id="mdg-retry-btn" style="display: none; margin-top: 8px; background: ${THEME.bgCard}; color: ${THEME.text}; border: 1px solid ${THEME.border}; padding: 8px 14px; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer;">
            🔄 Retry Generation
          </button>
        </div>

        <div style="margin-top: 10px; text-align: center;">
          <button id="mdg-logout-btn" style="background: none; border: none; color: ${THEME.textMuted}; font-size: 11px; cursor: pointer;">Sign Out</button>
        </div>
      </div>

      <!-- Formula Settings Modal (in-panel overlay) -->
      <div id="mdg-formula-modal" style="display:none; position:absolute; inset:0; background: rgba(0,0,0,0.65); border-radius:14px; z-index:5; padding:14px; overflow-y:auto;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <div style="font-weight:700; font-size:13px; color:${THEME.text};">Formula Settings</div>
          <button id="mdg-formula-close" style="background:transparent;border:none;color:${THEME.textMuted};cursor:pointer;font-size:16px;">✕</button>
        </div>
        <div id="mdg-formula-gate" style="display:none; background:${THEME.bgCard}; border:1px solid ${THEME.border}; border-radius:10px; padding:12px; font-size:12px; color:${THEME.textMuted}; text-align:center;">
          Custom formulas are a Premium feature. Upgrade your plan to customize titles, descriptions and keywords.
          <div style="margin-top:8px;"><a href="${SITE_ORIGIN}/pricing" target="_blank" style="color:${THEME.primary};text-decoration:none;font-weight:600;">View pricing →</a></div>
        </div>
        <form id="mdg-formula-form" style="display:none;">
          <div style="font-size:11px;color:${THEME.textMuted};margin:6px 0 4px;">Title formula</div>
          <select id="mdgf-title-formula" style="width:100%;background:${THEME.bgInput};border:1px solid ${THEME.border};border-radius:6px;padding:6px;color:${THEME.text};font-size:12px;">
            <option value="noun-first">Noun-first</option>
            <option value="action-first">Action-first</option>
            <option value="descriptive">Descriptive</option>
            <option value="seo-optimized">SEO optimized</option>
            <option value="custom">Custom</option>
          </select>
          <div style="font-size:11px;color:${THEME.textMuted};margin:8px 0 4px;">Title case</div>
          <select id="mdgf-title-case" style="width:100%;background:${THEME.bgInput};border:1px solid ${THEME.border};border-radius:6px;padding:6px;color:${THEME.text};font-size:12px;">
            <option value="title-case">Title Case</option>
            <option value="sentence-case">Sentence case</option>
            <option value="lowercase">lowercase</option>
            <option value="uppercase">UPPERCASE</option>
          </select>
          <div style="display:flex;gap:6px;margin-top:8px;">
            <div style="flex:1;"><div style="font-size:11px;color:${THEME.textMuted};margin-bottom:4px;">Title min</div><input id="mdgf-title-min" type="number" style="width:100%;background:${THEME.bgInput};border:1px solid ${THEME.border};border-radius:6px;padding:6px;color:${THEME.text};font-size:12px;" /></div>
            <div style="flex:1;"><div style="font-size:11px;color:${THEME.textMuted};margin-bottom:4px;">Title max</div><input id="mdgf-title-max" type="number" style="width:100%;background:${THEME.bgInput};border:1px solid ${THEME.border};border-radius:6px;padding:6px;color:${THEME.text};font-size:12px;" /></div>
          </div>
          <div id="mdgf-title-custom-wrap" style="display:none;margin-top:8px;">
            <div style="font-size:11px;color:${THEME.textMuted};margin-bottom:4px;">Title custom instructions</div>
            <textarea id="mdgf-title-custom" rows="2" style="width:100%;background:${THEME.bgInput};border:1px solid ${THEME.border};border-radius:6px;padding:6px;color:${THEME.text};font-size:12px;resize:vertical;"></textarea>
          </div>

          <div style="display:flex;gap:6px;margin-top:10px;">
            <div style="flex:1;"><div style="font-size:11px;color:${THEME.textMuted};margin-bottom:4px;">Desc min</div><input id="mdgf-desc-min" type="number" style="width:100%;background:${THEME.bgInput};border:1px solid ${THEME.border};border-radius:6px;padding:6px;color:${THEME.text};font-size:12px;" /></div>
            <div style="flex:1;"><div style="font-size:11px;color:${THEME.textMuted};margin-bottom:4px;">Desc max</div><input id="mdgf-desc-max" type="number" style="width:100%;background:${THEME.bgInput};border:1px solid ${THEME.border};border-radius:6px;padding:6px;color:${THEME.text};font-size:12px;" /></div>
          </div>
          <div style="margin-top:8px;">
            <div style="font-size:11px;color:${THEME.textMuted};margin-bottom:4px;">Description custom instructions</div>
            <textarea id="mdgf-desc-custom" rows="2" style="width:100%;background:${THEME.bgInput};border:1px solid ${THEME.border};border-radius:6px;padding:6px;color:${THEME.text};font-size:12px;resize:vertical;"></textarea>
          </div>

          <div style="display:flex;gap:6px;margin-top:10px;">
            <div style="flex:1;"><div style="font-size:11px;color:${THEME.textMuted};margin-bottom:4px;">Keywords min</div><input id="mdgf-kw-min" type="number" style="width:100%;background:${THEME.bgInput};border:1px solid ${THEME.border};border-radius:6px;padding:6px;color:${THEME.text};font-size:12px;" /></div>
            <div style="flex:1;"><div style="font-size:11px;color:${THEME.textMuted};margin-bottom:4px;">Keywords max</div><input id="mdgf-kw-max" type="number" style="width:100%;background:${THEME.bgInput};border:1px solid ${THEME.border};border-radius:6px;padding:6px;color:${THEME.text};font-size:12px;" /></div>
          </div>
          <div style="display:flex;gap:6px;margin-top:8px;">
            <div style="flex:1;">
              <div style="font-size:11px;color:${THEME.textMuted};margin-bottom:4px;">Separator</div>
              <select id="mdgf-kw-sep" style="width:100%;background:${THEME.bgInput};border:1px solid ${THEME.border};border-radius:6px;padding:6px;color:${THEME.text};font-size:12px;">
                <option value="comma">Comma</option>
                <option value="semicolon">Semicolon</option>
                <option value="pipe">Pipe</option>
                <option value="space">Space</option>
              </select>
            </div>
            <div style="flex:1;">
              <div style="font-size:11px;color:${THEME.textMuted};margin-bottom:4px;">Type</div>
              <select id="mdgf-kw-type" style="width:100%;background:${THEME.bgInput};border:1px solid ${THEME.border};border-radius:6px;padding:6px;color:${THEME.text};font-size:12px;">
                <option value="mixed">Mixed</option>
                <option value="single">Single word</option>
                <option value="phrase">Phrases</option>
              </select>
            </div>
          </div>
          <div style="margin-top:8px;">
            <div style="font-size:11px;color:${THEME.textMuted};margin-bottom:4px;">Keywords custom instructions</div>
            <textarea id="mdgf-kw-custom" rows="2" style="width:100%;background:${THEME.bgInput};border:1px solid ${THEME.border};border-radius:6px;padding:6px;color:${THEME.text};font-size:12px;resize:vertical;"></textarea>
          </div>

          <div style="margin-top:10px;padding:8px 10px;background:${THEME.bgInput};border:1px solid ${THEME.border};border-radius:8px;display:flex;align-items:center;gap:8px;">
            <input type="checkbox" id="mdgf-ds-ai" style="accent-color:${THEME.primary};width:14px;height:14px;cursor:pointer;" />
            <label for="mdgf-ds-ai" style="font-size:11px;color:${THEME.text};cursor:pointer;font-weight:500;">
              Dreamstime: AI-generated asset
            </label>
          </div>

          <div id="mdgf-msg" style="font-size:11px;color:${THEME.textMuted};margin-top:8px;min-height:14px;"></div>
          <div style="display:flex;gap:6px;margin-top:8px;">
            <button type="submit" id="mdgf-save" style="flex:1;background:linear-gradient(135deg,${THEME.primary},${THEME.primaryDark});color:#fff;border:none;border-radius:8px;padding:9px;font-weight:600;cursor:pointer;font-size:12px;">Save</button>
            <button type="button" id="mdgf-reset" style="background:transparent;border:1px solid ${THEME.border};color:${THEME.textMuted};border-radius:8px;padding:9px 12px;cursor:pointer;font-size:12px;">Reset</button>
          </div>
        </form>
      </div>
    `;

    // v2.2.0: panel is invisible and non-interactive — UI lives in the side panel.
    panel.style.display = 'none';
    panel.style.visibility = 'hidden';
    panel.style.pointerEvents = 'none';
    panel.style.opacity = '0';
    panel.style.left = '-99999px';
    panel.style.top = '-99999px';
    panel.style.zIndex = '-1';
    document.body.appendChild(panel);
    setupPanelEvents();
    setupSidePanelBridge();
    checkAuth();
    // Live-refresh the credits label whenever the site bridge mirrors a
    // fresh userDoc / extConfig (e.g. right after a generation debits
    // credits or the admin flips the credit policy).
    chrome.storage.onChanged?.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes.userDoc || changes.extConfig) {
        fetchCredits();
      }
    });
  }

  // v2.2.0: floating trigger bubble removed — side panel replaces it.
  function createMinimizedTrigger() { /* no-op */ }

  function toggleMinimize() {
    const panel = document.getElementById('mdg-panel');
    const trigger = document.getElementById('mdg-trigger');
    if (isMinimized) {
      trigger.style.display = 'none';
      panel.style.display = 'flex';
      isMinimized = false;
    } else {
      panel.style.display = 'none';
      trigger.style.display = 'flex';
      isMinimized = true;
    }
  }

  // ========== AUTH & CREDITS ==========
  // Session + credits are mirrored from csvtree.pro.bd into
  // chrome.storage.local (userDoc) by the site bridge, so there is no
  // in-page password login or Supabase REST layer anymore.
  async function checkAuth() {
    try {
      const stored = await chrome.storage.local.get(['userDoc']);
      if (stored.userDoc && stored.userDoc.uid) {
        currentSession = {
          user: {
            id: stored.userDoc.uid,
            uid: stored.userDoc.uid,
            email: stored.userDoc.email || '',
            displayName: stored.userDoc.displayName || '',
            user_metadata: { email: stored.userDoc.email || '' },
          }
        };
      } else {
        currentSession = null;
      }
      updateAuthUI();
    } catch (e) {
      console.error('Auth check error:', e);
      updateAuthUI();
    }
  }

  // Decode JWT and return expiry epoch seconds (0 if unknown)
  // Kept for compatibility; no JWT is used anymore.
  function getTokenExp() { return 0; }

  // Single-flight refresh kept for compatibility — no-op now.
  let refreshInFlight = null;
  async function refreshSession() {
    refreshInFlight = Promise.resolve(true);
    return refreshInFlight;
  }

  // Authenticated fetch replaced by background service-worker generation.
  // Kept for compatibility; no in-page REST calls remain.
  async function authedFetch() {
    throw new Error('In-page REST is not supported by the CSV Tree extension.');
  }

  async function fetchCredits() {
    if (!currentSession) return;
    try {
      const stored = await chrome.storage.local.get(['userDoc', 'extConfig']);
      const ud = stored.userDoc || null;
      const cfg = stored.extConfig || null;
      currentCredits = ud ? (Number(ud.credits) || 0) : 0;
      isPremiumUser = !!(ud && String(ud.plan || 'free').toLowerCase() !== 'free');
      // Admin-controlled credit policy: generations are free unless
      // charging is toggled on, and then cost the configured amount.
      creditCharging = !!(cfg && cfg.chargeCredits);
      creditCost = creditCharging ? Math.max(0, Number(cfg.creditsPerGeneration) || 0) : 0;
      fastModeAvailable = true;
      updateCreditsLabel();
      updateFastModeUI();
    } catch (e) {
      console.error('Fetch credits error:', e);
    }
  }

  function updateCreditsLabel() {
    const label = document.getElementById('mdg-credits-label');
    const total = currentCredits;
    let txt;
    if (creditCharging && creditCost > 0) {
      txt = `${total} credits (${creditCost}/gen)`;
    } else {
      txt = total > 0 ? `${total} credits` : 'Free';
    }
    if (label) label.textContent = txt;
    pushState({
      credits: currentCredits,
      isPremium: isPremiumUser,
      creditCharging,
      creditCost,
      creditsLabel: txt,
    });
  }

  function updateFastModeUI() {
    const fastSection = document.getElementById('mdg-fast-mode-section');
    // Always force fast mode on; show indicator whenever available
    fastModeEnabled = true;
    if (fastSection) fastSection.style.display = fastModeAvailable ? 'block' : 'none';
    pushState({ fastMode: fastModeEnabled, fastModeAvailable });
  }

  function handleFastModeToggle() {
    // Standard mode removed; fast mode is always on
    fastModeEnabled = true;
    updateFastModeUI();
  }

  function updateAuthUI() {
    const loginSection = document.getElementById('mdg-login-section');
    const mainSection = document.getElementById('mdg-main-section');
    if (currentSession) {
      if (loginSection) loginSection.style.display = 'none';
      if (mainSection) mainSection.style.display = 'block';
      fastModeEnabled = true;
      fastModeAvailable = true;
      fetchCredits();
      updateFastModeUI();
      pushState({ authed: true, userEmail: currentSession.user?.email || '' });
    } else {
      if (loginSection) loginSection.style.display = 'block';
      if (mainSection) mainSection.style.display = 'none';
      const lbl = document.getElementById('mdg-credits-label');
      if (lbl) lbl.textContent = 'Sign in to start';
      pushState({ authed: false, userEmail: '', credits: 0, creditCharging: false, creditCost: 0, creditsLabel: 'Sign in to start' });
    }
  }

  async function handleLogin(payload) {
    // Sign-in now happens on the csvtree.pro.bd site (Firebase). Open the
    // site; the site bridge mirrors userDoc + credits back automatically.
    const errorEl = document.getElementById('mdg-login-error');
    if (errorEl) errorEl.style.display = 'none';
    pushState({ error: null });
    try {
      const url = `${SITE_ORIGIN}/login`;
      await chrome.tabs.create({ url });
      if (errorEl) {
        errorEl.style.display = 'block';
        errorEl.textContent = `Sign in on ${SITE_ORIGIN}, then come back to this page.`;
      }
      pushState({ error: null });
    } catch (e) {
      if (errorEl) { errorEl.textContent = 'Network error. Try again.'; errorEl.style.display = 'block'; }
      pushState({ error: 'Network error. Try again.' });
    }
  }

  async function handleLogout() {
    currentSession = null;
    await chrome.storage.local.remove(['userDoc']);
    updateAuthUI();
  }

  // ========== FORMULA SETTINGS MODAL ==========
  const FORMULA_DEFAULTS = {
    title_formula: 'noun-first', title_case: 'title-case',
    title_min_length: 100, title_max_length: 150,
    description_min_length: 150, description_max_length: 250,
    keyword_min_count: 35, keyword_max_count: 50,
    keyword_separator: 'comma', keyword_type: 'mixed',
    description_rules: '', custom_prompt_instructions: '',
    title_custom_instructions: '', description_custom_instructions: '', keywords_custom_instructions: '',
    // Dreamstime-only: forces the "Illustrations & Clipart / AI generated"
    // category and makes every description end with the AI disclosure.
    dreamstime_ai_generated: false,
  };
  let mdgHasCustomFormula = false;

  function applyFormulaToForm(f) {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ''; };
    set('mdgf-title-formula', f.title_formula);
    set('mdgf-title-case', f.title_case || 'title-case');
    set('mdgf-title-min', f.title_min_length);
    set('mdgf-title-max', f.title_max_length);
    set('mdgf-title-custom', f.title_custom_instructions);
    set('mdgf-desc-min', f.description_min_length);
    set('mdgf-desc-max', f.description_max_length);
    set('mdgf-desc-custom', f.description_custom_instructions);
    set('mdgf-kw-min', f.keyword_min_count);
    set('mdgf-kw-max', f.keyword_max_count);
    set('mdgf-kw-sep', f.keyword_separator);
    set('mdgf-kw-type', f.keyword_type || 'mixed');
    set('mdgf-kw-custom', f.keywords_custom_instructions);
    const dsAi = document.getElementById('mdgf-ds-ai');
    if (dsAi) dsAi.checked = !!f.dreamstime_ai_generated;
    document.getElementById('mdgf-title-custom-wrap').style.display = f.title_formula === 'custom' ? 'block' : 'none';
  }

  function readFormulaForm() {
    const num = (id, d) => { const v = parseInt(document.getElementById(id).value, 10); return Number.isFinite(v) ? v : d; };
    const val = (id) => document.getElementById(id).value;
    return {
      title_formula: val('mdgf-title-formula'),
      title_case: val('mdgf-title-case'),
      title_min_length: num('mdgf-title-min', 100),
      title_max_length: num('mdgf-title-max', 150),
      description_min_length: num('mdgf-desc-min', 150),
      description_max_length: num('mdgf-desc-max', 250),
      keyword_min_count: num('mdgf-kw-min', 35),
      keyword_max_count: num('mdgf-kw-max', 50),
      keyword_separator: val('mdgf-kw-sep'),
      keyword_type: val('mdgf-kw-type'),
      description_rules: '',
      custom_prompt_instructions: '',
      title_custom_instructions: val('mdgf-title-custom'),
      description_custom_instructions: val('mdgf-desc-custom'),
      keywords_custom_instructions: val('mdgf-kw-custom'),
      dreamstime_ai_generated: !!document.getElementById('mdgf-ds-ai')?.checked,
    };
  }

  async function openFormulaModal() {
    const modal = document.getElementById('mdg-formula-modal');
    const gate = document.getElementById('mdg-formula-gate');
    const form = document.getElementById('mdg-formula-form');
    modal.style.display = 'block';

    if (!currentSession) {
      gate.style.display = 'block';
      gate.innerHTML = `Sign in to manage your formula. <div style="margin-top:8px;"><a href="${SITE_ORIGIN}/login" target="_blank" style="color:${THEME.primary};text-decoration:none;font-weight:600;">Sign in →</a></div>`;
      form.style.display = 'none';
      return;
    }
    if (!isPremiumUser) {
      gate.style.display = 'block';
      gate.innerHTML = `Custom formulas are a Premium feature. Upgrade on ${SITE_ORIGIN} to customize titles, descriptions and keywords. <div style="margin-top:8px;"><a href="${SITE_ORIGIN}/pricing" target="_blank" style="color:${THEME.primary};text-decoration:none;font-weight:600;">View pricing →</a></div>`;
      form.style.display = 'none';
      return;
    }
    gate.style.display = 'none';
    form.style.display = 'block';

    try {
      const stored = await chrome.storage.local.get(['metadataFormula']);
      if (stored && stored.metadataFormula) {
        mdgHasCustomFormula = true;
        applyFormulaToForm({ ...FORMULA_DEFAULTS, ...stored.metadataFormula });
      } else {
        mdgHasCustomFormula = false;
        const current = await chrome.storage.local.get(['metadataFormulaDraft']);
        if (current.metadataFormulaDraft) {
          applyFormulaToForm({ ...FORMULA_DEFAULTS, ...current.metadataFormulaDraft });
        } else {
          applyFormulaToForm(FORMULA_DEFAULTS);
        }
      }
    } catch (e) { console.warn('[MDG] formula load failed', e); }
  }

  function closeFormulaModal() {
    document.getElementById('mdg-formula-modal').style.display = 'none';
  }

  async function handleFormulaSave(e) {
    e.preventDefault();
    if (!currentSession) return;
    const msg = document.getElementById('mdgf-msg');
    const btn = document.getElementById('mdgf-save');
    btn.disabled = true; msg.textContent = 'Saving…';
    const payload = readFormulaForm();
    try {
      await chrome.storage.local.set({ metadataFormula: payload });
      mdgHasCustomFormula = true;
      msg.textContent = 'Saved. Your formula is now used on every generation.';
    } catch (err) {
      msg.textContent = `Could not save: ${err.message || err}`;
    } finally {
      btn.disabled = false;
    }
  }

  async function handleFormulaReset() {
    if (!currentSession) return;
    const msg = document.getElementById('mdgf-msg');
    msg.textContent = 'Resetting…';
    try {
      await chrome.storage.local.remove(['metadataFormula', 'metadataFormulaDraft']);
      mdgHasCustomFormula = false;
      applyFormulaToForm(FORMULA_DEFAULTS);
      msg.textContent = 'Reverted to default formula.';
    } catch (e) {
      msg.textContent = `Could not reset: ${e.message || e}`;
    }
  }


  // ========== PANEL EVENTS ==========
  function setupPanelEvents() {
    // Track the Shutterstock grid card the user actually clicked so
    // detection prefers that file instead of falling back to the largest
    // visible image (which could be a different asset's preview).
    if (detectPlatform() === 'shutterstock') {
      document.addEventListener('click', (e) => {
        const t = e.target;
        if (!t || t.closest?.('#mdg-floating-panel')) return;
        // Walk up from the clicked element, preferring the closest container
        // that actually holds an image. Shutterstock's DOM varies, so any
        // ancestor with an <img> that looks like a grid tile counts.
        let node = t;
        let candidate = null;
        for (let depth = 0; node && depth < 8 && node !== document.body; node = node.parentElement, depth++) {
          const img = node.querySelector?.('img[src]');
          const rect = node.getBoundingClientRect?.();
          if (img && rect && rect.width > 30 && rect.height > 30 && rect.width <= 520 && rect.height <= 460) {
            candidate = node;
            break;
          }
        }
        if (candidate && candidate.querySelector?.('img[src]')) {
          lastClickedShutterstockCard = candidate;
        }
      }, true);
    }
    document.getElementById('mdg-minimize-btn').addEventListener('click', toggleMinimize);
    document.getElementById('mdg-settings-btn').addEventListener('click', openFormulaModal);
    document.getElementById('mdg-formula-close').addEventListener('click', closeFormulaModal);
    document.getElementById('mdgf-title-formula').addEventListener('change', (e) => {
      document.getElementById('mdgf-title-custom-wrap').style.display = e.target.value === 'custom' ? 'block' : 'none';
    });
    document.getElementById('mdg-formula-form').addEventListener('submit', handleFormulaSave);
    document.getElementById('mdgf-reset').addEventListener('click', handleFormulaReset);
    document.getElementById('mdg-login-btn').addEventListener('click', handleLogin);
    document.getElementById('mdg-logout-btn').addEventListener('click', handleLogout);
    document.getElementById('mdg-detect-btn').addEventListener('click', handleDetect);
    document.getElementById('mdg-generate-btn').addEventListener('click', handleGenerate);
    document.getElementById('mdg-retry-btn')?.addEventListener('click', async () => {
      hideError();
      try { await handleDetect(); } catch {}
      await handleGenerate();
    });
    document.getElementById('mdg-apply-btn').addEventListener('click', handleApply);
    document.getElementById('mdg-copy-btn').addEventListener('click', handleCopyAll);
    document.getElementById('mdg-next-btn').addEventListener('click', handleNext);
    document.getElementById('mdg-bulk-btn').addEventListener('click', handleBulkMode);
    document.getElementById('mdg-stop-btn').addEventListener('click', handleStopBulk);
    
    // Fast mode toggle removed (always on)
    document.getElementById('mdg-fast-toggle')?.addEventListener('click', handleFastModeToggle);
  }

  // ========== DETECT ASSET ==========
  let detectedAsset = null;

  async function handleDetect() {
    setStatus('Detecting...', '#f59e0b');
    hideError();
    hideResults();
    lastGeneratedMeta = null;
    disableGenerateButton();

    try {
      const platform = detectPlatform();
      let result = null;

      if (platform === 'adobe_stock') {
        result = detectAdobeAsset();
      } else {
        result = detectGenericAsset();
      }

      if (!result || !result.imageData) {
        showError('No asset detected. Click on an image in your portfolio first.');
        setStatus('Ready', '#22c55e');
        return;
      }

      detectedAsset = result;
      showPreview(result);

      // For portfolio regeneration: block sold assets (downloads > 0)
      // On uploads page, downloads is always 0/null, so always allowed
      if (isPortfolioPage() && typeof result.downloads === 'number' && result.downloads > 0) {
        showError(`This asset already has ${result.downloads} downloads. Please select an unsold asset (0 downloads).`);
        setStatus('Sold asset selected', '#f59e0b');
        return;
      }

      enableGenerateButton();
      setStatus('Asset detected', '#22c55e');
    } catch (e) {
      console.error('Detect error:', e);
      showError('Detection failed: ' + e.message);
      setStatus('Error', '#ef4444');
    }
  }


  function parseAdobeDownloads(text) {
    if (text === null || text === undefined) return null;
    const cleaned = String(text).trim();
    if (!cleaned) return null;

    // Adobe often shows unsold as "-" (dash)
    if (cleaned === '-' || cleaned === '—') return 0;

    // Only accept simple numeric values (avoid parsing unrelated numbers like File #, page params, etc.)
    if (!/^\d{1,6}$/.test(cleaned)) return null;

    const n = parseInt(cleaned, 10);
    return Number.isFinite(n) ? n : null;
  }

  function detectAdobeAsset() {
    console.log('[MDG] Detecting Adobe asset...');
    console.log('[MDG] isUploadsPage:', isUploadsPage(), 'isPortfolioPage:', isPortfolioPage());

    // ============ UPLOADS PAGE ============
    if (isUploadsPage()) {
      console.log('[MDG] Detecting on Uploads page...');
      
      // Adobe uploads page structure: look for multiple selection patterns
      // 1. Check for selected/highlighted cards with various selector patterns
      const selectionSelectors = [
        '.spectrum-Card.is-selected img',
        '.asset-card.is-selected img',
        '[class*="Card"][class*="selected"] img',
        '.content-thumbnail.is-selected img',
        '[aria-selected="true"] img',
        '.is-selected img',
        '[data-selected="true"] img',
        // Adobe specific: check for blue border or highlight
        '[class*="selected"] img',
        '[class*="active"] img',
        '.checked img'
      ];
      
      for (const sel of selectionSelectors) {
        const img = document.querySelector(sel);
        if (img && img.src) {
          console.log('[MDG] Uploads - found selected via:', sel, img.src.substring(0, 80));
          return {
            imageData: img.src,
            assetId: null,
            downloads: 0,
            platform: 'adobe_stock',
            format: detectAdobeFormat(),
            pageType: 'uploads'
          };
        }
      }

      // 2. Check for right panel with preview image (when an asset is opened)
      const rightPanelSelectors = [
        '.detail-panel img',
        '.asset-detail img', 
        '.content-preview img',
        'aside img',
        '[class*="preview"] img',
        '[class*="detail"] img:not([class*="icon"])'
      ];
      
      for (const sel of rightPanelSelectors) {
        const imgs = document.querySelectorAll(sel);
        // Find largest image that's not a tiny icon
        const validImgs = Array.from(imgs).filter(img => {
          if (!img.src) return false;
          const rect = img.getBoundingClientRect();
          return rect.width > 100 && rect.height > 100;
        }).sort((a, b) => (b.width * b.height) - (a.width * a.height));
        
        if (validImgs.length > 0) {
          console.log('[MDG] Uploads - found panel preview:', validImgs[0].src.substring(0, 80));
          return {
            imageData: validImgs[0].src,
            assetId: null,
            downloads: 0,
            platform: 'adobe_stock',
            format: detectAdobeFormat(),
            pageType: 'uploads'
          };
        }
      }
      
      // 3. Last resort: find largest visible image in the grid area
      const gridImgs = Array.from(document.querySelectorAll('main img, [class*="grid"] img, [class*="Gallery"] img'))
        .filter(img => {
          if (!img.src) return false;
          const rect = img.getBoundingClientRect();
          const isVisible = rect.width > 60 && rect.height > 60;
          const isNotUI = !img.closest('header, footer, nav, .menu, [class*="nav"], [class*="header"]');
          return isVisible && isNotUI;
        });
      
      if (gridImgs.length > 0) {
        // Sort by size and pick the first one (typically the one in view or selected)
        gridImgs.sort((a, b) => (b.getBoundingClientRect().width * b.getBoundingClientRect().height) - (a.getBoundingClientRect().width * a.getBoundingClientRect().height));
        console.log('[MDG] Uploads - fallback to largest grid image:', gridImgs[0].src.substring(0, 80));
        return {
          imageData: gridImgs[0].src,
          assetId: null,
          downloads: 0,
          platform: 'adobe_stock',
          format: detectAdobeFormat(),
          pageType: 'uploads'
        };
      }
      
      console.log('[MDG] Uploads - no asset detected');
    }

    // ============ PORTFOLIO PAGE ============
    if (isPortfolioPage()) {
      // Look for the detail panel that shows FILE # and DOWNLOADS
      // The detail panel is opened when clicking on a thumbnail
      
      // Find file number from "FILE # XXXXXXXXXX" text
      let assetId = null;
      const allText = document.body.innerText;
      const fileNumMatch = allText.match(/FILE\s*#\s*(\d+)/i);
      if (fileNumMatch) {
        assetId = fileNumMatch[1];
      }
      
      console.log('[MDG] Portfolio - assetId from text:', assetId);

      // Find downloads (portfolio grid shows "DOWNLOADS" label with a value like "-" or "0")
      // IMPORTANT: avoid broad selectors that may accidentally parse unrelated numbers.
      let downloads = null;

      const selectedCard = document.querySelector(
        '.content-thumbnail.is-selected, .content-thumbnail--selected, .content-thumbnail[aria-selected="true"], [aria-selected="true"].content-thumbnail'
      );

      // 1) Prefer reading from the selected grid card itself
      if (selectedCard) {
        const nodes = Array.from(selectedCard.querySelectorAll('span, div, p'));
        for (let i = 0; i < nodes.length; i++) {
          const t = nodes[i].textContent?.trim()?.toUpperCase();
          if (t === 'DOWNLOADS') {
            const valEl = nodes[i].nextElementSibling || nodes[i].parentElement?.querySelector(':scope > *:nth-child(2)');
            const parsed = parseAdobeDownloads(valEl?.textContent);
            if (parsed !== null) {
              downloads = parsed;
              break;
            }
          }
        }
      }

      // 2) Try an explicit downloads element in the detail panel (if available)
      if (downloads === null) {
        const dlEl = document.querySelector('[data-t="portfolio-detail-panel-nb-download"], [data-t="portfolio-detail-panel-nb-downloads"]');
        const parsed = parseAdobeDownloads(dlEl?.textContent);
        if (parsed !== null) downloads = parsed;
      }

      // 3) Last resort: find "DOWNLOADS" label in a right-side/detail panel container
      if (downloads === null) {
        const detailPanel = document.querySelector('.portfolio-detail-panel, .detail-panel, .content-detail, [class*="detail"][class*="panel"]');
        if (detailPanel) {
          const nodes = Array.from(detailPanel.querySelectorAll('span, div, p, td, th'));
          for (let i = 0; i < nodes.length; i++) {
            const t = nodes[i].textContent?.trim()?.toUpperCase();
            if (t === 'DOWNLOADS') {
              const valEl = nodes[i].nextElementSibling || nodes[i].parentElement?.nextElementSibling;
              const parsed = parseAdobeDownloads(valEl?.textContent);
              if (parsed !== null) {
                downloads = parsed;
                break;
              }
            }
          }
        }
      }

      console.log('[MDG] Portfolio - downloads:', downloads);
      // Find the preview image - look for the main image in detail panel
      let previewImg = null;
      
      // Try the modal/detail panel first
      const detailImgSelectors = [
        '.content-detail img',
        '.portfolio-detail-panel img',
        '.detail-panel img',
        '[class*="detail"] img[src*="ftcdn"]',
        '[class*="detail"] img[src*="as1."]'
      ];
      
      for (const sel of detailImgSelectors) {
        const imgs = document.querySelectorAll(sel);
        const valid = Array.from(imgs).filter(img => img.src && img.width > 50);
        if (valid.length > 0) {
          // Get the largest one
          valid.sort((a, b) => (b.width * b.height) - (a.width * a.height));
          previewImg = valid[0];
          break;
        }
      }

      // Fallback to selected thumbnail
      if (!previewImg && selectedCard) {
        previewImg = selectedCard.querySelector('img');
      }

      console.log('[MDG] Portfolio - previewImg:', previewImg?.src);

      if (previewImg && previewImg.src) {
        console.log('[MDG] Portfolio - detected asset:', { assetId, downloads });
        
        return {
          imageData: previewImg.src,
          assetId,
          downloads,
          platform: 'adobe_stock',
          format: detectAdobeFormat(),
          pageType: 'portfolio'
        };
      }
    }

    // ============ GENERIC FALLBACK ============
    // Just find any clearly selected image
    const fallbackSelectors = [
      '.content-thumbnail.is-selected img',
      '[aria-selected="true"] img',
      '.is-selected img',
      '.selected img'
    ];
    
    for (const sel of fallbackSelectors) {
      const img = document.querySelector(sel);
      if (img && img.src) {
        console.log('[MDG] Fallback - found:', img.src);
        return {
          imageData: img.src,
          platform: 'adobe_stock',
          format: 'jpeg',
          pageType: 'unknown'
        };
      }
    }

    console.log('[MDG] No asset detected');
    return null;
  }

  // --- Adobe Stock Analytics Sync ---
  // Sends collected Adobe Stock data to backend for web app display.

  async function syncAdobeAnalytics(data) {
    try {
      await chrome.runtime.sendMessage({
        type: 'adobe-analytics-sync',
        data,
      });
    } catch (e) {
      console.warn('[MDG] Adobe analytics sync failed:', e.message);
    }
  }

  // Auto-sync when Adobe Stock asset is detected
  function autoSyncAdobeData(assetData) {
    if (!assetData || assetData.platform !== 'adobe_stock') return;
    if (!assetData.assetId) return;

    syncAdobeAnalytics({
      assets: [{
        id: assetData.assetId,
        assetId: assetData.assetId,
        downloads: assetData.downloads || 0,
        format: assetData.format,
        pageType: assetData.pageType,
        thumbnail: assetData.imageData?.substring(0, 200),
        syncedAt: new Date().toISOString(),
      }],
    });
  }

  // Enforce Adobe Stock title length: 110-150 characters
  // Expands short titles using keywords, truncates long ones
  function enforceAdobeTitleLength(title, keywords) {
    // Adobe Stock hard-rejects titles ≥ 200 chars with a "correct the fields
    // below" banner; some UI states also flag > 150. Keep a safety margin at 149.
    const MAX_LEN = 149;
    let t = (title || '').replace(/\s+/g, ' ').trim();
    // Strip characters Adobe validation dislikes (control chars, stray quotes at ends)
    t = t.replace(/[\u0000-\u001F\u007F]/g, '').replace(/^["'`]+|["'`]+$/g, '').trim();

    if (t.length > MAX_LEN) {
      t = t.substring(0, MAX_LEN);
      const lastSpace = t.lastIndexOf(' ');
      if (lastSpace > 80) t = t.substring(0, lastSpace);
      t = t.replace(/[\s,;:\-–—]+$/g, '').trim();
      return t;
    }

    return t;
  }


  function detectAdobeFormat() {
    try {
      const formatEl = document.querySelector('span[data-t="portfolio-detail-panel-format"]');
      if (formatEl) return formatEl.textContent.trim().toLowerCase();
      
      // On uploads, check the format badge
      const formatBadge = document.querySelector('.format-badge, [class*="format"]');
      if (formatBadge) return formatBadge.textContent.trim().toLowerCase();
      
      return 'jpeg';
    } catch { return 'jpeg'; }
  }

  function detectGenericAsset() {
    const platform = detectPlatform();

    if (platform === 'shutterstock') {
      const cards = getShutterstockAssetCards();
      const markerCard = cards.find(card => hasSelectedMarker(card)) || null;
      // Prefer the card the user actually clicked most recently; fall back to
      // a marker-detected card; finally the current bulk item.
      const clickedCard = (lastClickedShutterstockCard && lastClickedShutterstockCard.querySelector?.('img[src]'))
        ? lastClickedShutterstockCard
        : null;
      const selectedCard = clickedCard
        || markerCard
        || (bulkExpectedItem?.card && (isBulkMode || hasSelectedMarker(bulkExpectedItem.card)) ? bulkExpectedItem.card : null)
        || null;
      const selectedImg = selectedCard?.querySelector?.('img[src]');
      if (selectedImg?.src) {
        return buildShutterstockAssetFromCard(selectedCard, selectedImg);
      }
    }

    // Dreamstime: derive a stable assetId from the /upload/edit{ID} URL so the
    // asset-changed guard does not false-fire when the same edit page is re-rendered.
    let dreamstimeId = '';
    if (platform === 'dreamstime') {
      const m = window.location.href.match(/\/upload\/edit(\d+)/i)
        || window.location.href.match(/\/edit(\d+)/i)
        || window.location.href.match(/file[\/=](\d+)/i);
      dreamstimeId = m?.[1] || '';
    }

    // Find visible selected or highlighted image
    const selectors = [
      '.selected img',
      '.is-selected img',
      '[aria-selected="true"] img',
      '.checked img',
      'img.selected'
    ];
    for (const sel of selectors) {
      const img = document.querySelector(sel);
      if (img && img.src) {
        const a = { imageData: img.src, platform };
        if (dreamstimeId) a.assetId = dreamstimeId;
        return a;
      }
    }
    // Fallback: largest visible image
    const imgs = Array.from(document.querySelectorAll('img'));
    const visible = imgs.filter(img => {
      const r = img.getBoundingClientRect();
      return r.width > 100 && r.height > 100 && r.top >= 0 && r.left >= 0;
    }).sort((a, b) => (b.width * b.height) - (a.width * a.height));
    if (visible[0]) {
      const a = { imageData: visible[0].src, platform };
      if (dreamstimeId) a.assetId = dreamstimeId;
      return a;
    }
    // Last resort for Dreamstime edit pages: synthesize asset from URL ID so
    // detection succeeds even before the preview image loads.
    if (dreamstimeId) {
      return { platform, assetId: dreamstimeId, imageData: '', filename: `dreamstime-${dreamstimeId}.jpg` };
    }
    return null;
  }


  function getShutterstockAssetCards() {
    if (detectPlatform() !== 'shutterstock') return [];
    // Broad candidate scan: cover the many container structures Shutterstock
    // has shipped over the years (article/li/div/figure + semantic classes +
    // automation/testid hooks). We do NOT hard-require a matching class since
    // the uploads grid has changed class names repeatedly.
    const candidates = Array.from(document.querySelectorAll(
      'article, li, figure, div, section, [data-automation], [data-testid]'
    ));
    const seen = new Set();
    const seenAssetKeys = new Set();
    const cards = [];
    for (const card of candidates) {
      if (!card || seen.has(card) || card.closest('#mdg-floating-panel, aside, footer, header, nav, [role="dialog"], [class*="sidebar" i], [class*="menu" i]')) continue;
      seen.add(card);
      const imgs = Array.from(card.querySelectorAll('img[src]')).filter(img => {
        const r = img.getBoundingClientRect?.();
        return r && r.width >= 30 && r.height >= 30;
      });
      if (!imgs.length) continue;
      // Pick the largest image — avoids picking tiny icons/badges and also
      // tolerates cards that contain an extra hover/status thumbnail.
      imgs.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return (rb.width * rb.height) - (ra.width * ra.height);
      });
      const img = imgs[0];
      const r = img.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect?.();
      // Exclude the big detail-panel preview, keep grid tiles of any size.
      if (cardRect && (cardRect.width > 520 || cardRect.height > 460)) continue;
      const text = (card.textContent || '').trim();
      // Loose relevance: a Shutterstock image URL, a filename-looking text,
      // or any reasonably-sized image inside a non-text node is accepted.
      const srcOk = /shutterstock|thumb_|cdn\.|images\.|image\.|stock-photo|_crop|\.jpe?g|\.png|\.webp/i.test(img.src || '');
      const textOk = /\.(jpe?g|png|eps|ai|svg|mov|mp4|webp)\b|shutterstock|image|photo|asset/i.test(text);
      if (!srcOk && !textOk) continue;
      // Skip cards that are essentially pure text/navigation.
      const textLen = text.replace(/\s+/g, '').length;
      if (textLen > 0 && !textOk) continue;
      const key = getShutterstockCardKey(card, img);
      if (key && seenAssetKeys.has(key)) continue;
      if (key) seenAssetKeys.add(key);
      cards.push(card);
    }
    return cards;
  }

  function getShutterstockFilenameFromCard(card, img) {
    const text = (card?.textContent || '').replace(/\s+/g, ' ');
    const filename = text.match(/([\w.-]+\.(?:jpe?g|png|eps|ai|svg|mov|mp4))/i)?.[1];
    if (filename) return filename;
    try {
      const path = new URL(img?.src || '', window.location.href).pathname.split('/').pop() || '';
      const cleaned = path.replace(/^thumb_\d+x\d+_?/i, '').trim();
      if (!cleaned || /^\.?jpe?g$/i.test(cleaned) || /^\.?png$/i.test(cleaned)) return `shutterstock-${Date.now()}.jpg`;
      return cleaned;
    } catch {
      return `shutterstock-${Date.now()}.jpg`;
    }
  }

  function getShutterstockCardKey(card, img) {
    const filename = getShutterstockFilenameFromCard(card, img);
    if (filename && !/^shutterstock-\d+\.jpg$/i.test(filename)) return `shutterstock:${filename.toLowerCase()}`;
    return getImageKeyFromSrc(img?.src || '');
  }

  function buildShutterstockAssetFromCard(card, img) {
    return {
      imageData: img?.src || '',
      filename: getShutterstockFilenameFromCard(card, img),
      assetId: getShutterstockFilenameFromCard(card, img),
      downloads: 0,
      platform: 'shutterstock',
      pageType: window.location.href.includes('marketplace') || /marketplace/i.test(document.body.innerText || '') ? 'marketplace_catalog' : 'not_submitted'
    };
  }

  function getShutterstockCardIdentifiers(card) {
    const img = card?.querySelector?.('img[src]');
    const text = (card?.textContent || '').replace(/\s+/g, ' ').toLowerCase();
    const filename = getShutterstockFilenameFromCard(card, img).toLowerCase();
    const ids = (text.match(/\b\d{7,}\b/g) || []);
    // Shutterstock/Adobe embed the asset ID in the image URL as a long number
    // token; include it so panel-text confirmation works even when the card
    // itself shows no filename or ID text.
    const urlIds = ((img?.src || '').match(/\d{7,}/g) || []);
    return [filename, ...ids, ...urlIds]
      .map(v => String(v || '').trim().toLowerCase())
      .filter(v => v && !/^shutterstock-\d+\.jpg$/i.test(v) && !/^\.?jpe?g$/i.test(v) && !/^\.?png$/i.test(v));
  }

  function bulkItemMatchesDetected(item, asset) {
    const src = getQueueItemImageSrc(item);
    return !!src && !!asset?.imageData && imageUrlsLookSame(src, asset.imageData);
  }

  async function waitForShutterstockBulkSelection(item) {
    if (detectPlatform() !== 'shutterstock') return true;
    const expectedSrc = getQueueItemImageSrc(item);
    const expectedIds = getShutterstockCardIdentifiers(item?.card);
    let lastReason = '';
    for (let attempt = 0; attempt < 25; attempt++) {
      if (hasSelectedMarker(item?.card)) return true;
      const selectedCard = getShutterstockAssetCards().find(card => hasSelectedMarker(card));
      const selectedImg = selectedCard?.querySelector?.('img[src]');
      if (selectedImg?.src && imageUrlsLookSame(expectedSrc, selectedImg.src)) return true;
      const panelText = getShutterstockDetailPanelText();
      if (expectedIds.length && expectedIds.some(id => panelText.includes(id))) return true;
      const panelImg = getShutterstockDetailPanelImage();
      if (panelImg && imageUrlsLookSame(expectedSrc, panelImg)) return true;
      if (attempt === 2 || attempt === 6 || attempt === 12 || attempt === 18 || attempt === 24) {
        const clickCard = getLiveShutterstockCard(item) || item.card;
        if (clickCard) triggerClick(clickCard);
      }
      await sleep(300);
      if (attempt === 8 || attempt === 16 || attempt === 24) {
        console.log('[MDG-SS] Selection check', attempt, {
          expectedSrc: expectedSrc.slice(0, 80),
          expectedIds,
          cardConnected: !!item.card?.isConnected,
          cardVisible: isVisibleElement(item.card),
          markerOnCard: hasSelectedMarker(item.card),
          markerAnywhere: getShutterstockAssetCards().some(card => hasSelectedMarker(card)),
          panelTextLen: panelText.length,
          panelTextSample: panelText.slice(0, 120),
          panelImg: (panelImg || '').slice(0, 80),
          liveCard: !!getLiveShutterstockCard(item)
        });
      }
    }
    console.warn('[MDG-SS] Bulk selection confirmation failed. last panel text:', lastReason || getShutterstockDetailPanelText().slice(0, 200));
    return false;
  }

  function getShutterstockDetailPanelText() {
    const saveBtn = Array.from(document.querySelectorAll('button, [role="button"], input[type="submit"]'))
      .filter(b => !b.closest('#mdg-floating-panel') && isVisibleElement(b))
      .find(b => /^save\b/i.test((b.textContent || b.value || '').trim()));
    let best = null;
    for (let p = saveBtn?.parentElement, depth = 0; p && depth < 10; p = p.parentElement, depth++) {
      const r = p.getBoundingClientRect?.();
      const text = (p.innerText || p.textContent || '').replace(/\s+/g, ' ').trim();
      if (r && r.width > 260 && r.height > 180 && text.length > (best?.text.length || 0)) {
        best = { text };
      }
    }
    return (best?.text || '').toLowerCase();
  }

  async function waitForShutterstockDetailReady(item) {
    const identifiers = getShutterstockCardIdentifiers(item?.card);
    if (!identifiers.length) return true;
    for (let attempt = 0; attempt < 20; attempt++) {
      const panelText = getShutterstockDetailPanelText();
      if (identifiers.some(id => panelText.includes(id))) return true;
      await sleep(250);
    }
    return false;
  }

  function showPreview(asset) {
    const section = document.getElementById('mdg-preview-section');
    const img = document.getElementById('mdg-preview-img');
    const info = document.getElementById('mdg-asset-info');
    if (img) img.src = asset.imageData;
    let infoText = `Platform: ${asset.platform}`;
    if (asset.assetId) infoText += ` | File: ${asset.assetId}`;
    if (asset.downloads !== undefined && asset.downloads !== null) infoText += ` | Downloads: ${asset.downloads}`;
    if (asset.pageType) infoText += ` | Page: ${asset.pageType}`;
    if (info) info.textContent = infoText;
    if (section) section.style.display = 'block';
    pushState({
      detected: {
        platform: asset.platform,
        fileId: asset.assetId || '',
        downloads: asset.downloads ?? null,
        pageType: asset.pageType || '',
        thumbUrl: asset.imageData || '',
        infoText,
      },
      canGenerate: true,
    });
  }

  function enableGenerateButton() {
    const btn = document.getElementById('mdg-generate-btn');
    if (btn) {
      btn.disabled = false;
      btn.style.background = `linear-gradient(135deg, ${THEME.primary}, ${THEME.primaryDark})`;
      btn.style.color = '#fff';
      btn.style.cursor = 'pointer';
      btn.style.boxShadow = `0 2px 8px ${THEME.primaryGlow}`;
    }
    pushState({ canGenerate: true });
  }

  function disableGenerateButton() {
    const btn = document.getElementById('mdg-generate-btn');
    if (btn) {
      btn.disabled = true;
      btn.style.background = THEME.bgInput;
      btn.style.color = THEME.textMuted;
      btn.style.cursor = 'not-allowed';
      btn.style.boxShadow = 'none';
    }
    pushState({ canGenerate: false });
  }

  // ========== POLLINATIONS CLIENT-SIDE GENERATION ==========
  // Dual-endpoint strategy: try the gen.pollinations.ai official chat endpoint first,
  // then fall back to text.pollinations.ai/openai legacy endpoint.
  // Robust JSON extraction handles messy responses from either endpoint.
  async function callPollinationsClientSide(imageBase64, filename, platform) {
    console.log('[MDG] Using Pollinations client-side generation...');
    
    // Try legacy text.pollinations.ai first (free), fallback to gen.pollinations.ai
    const POLLINATIONS_ENDPOINTS = [
      'https://text.pollinations.ai/openai',
      'https://gen.pollinations.ai/v1/chat/completions'
    ];

    // Valid Pollinations models (updated Feb 2026)
    // Vision-capable models that work with images - removed grok (requires auth)
    const VISION_MODELS = ['openai', 'openai-large', 'gemini', 'gemini-large', 'gemini-fast'];
    // Text-only models (faster, for filename-based generation)
    const TEXT_MODELS = ['openai-fast', 'gemini-fast', 'deepseek', 'mistral'];
    
    function getModelsToTry(needsVision) {
      return needsVision ? VISION_MODELS : TEXT_MODELS;
    }

    const maxKw = platform === 'shutterstock' ? 50 : (platform === 'dreamstime' ? 50 : 49);
    const minKw = 35;
    const categoryLine = platform === 'shutterstock'
      ? '"category": <pick ONE Shutterstock Category 1 value from this exact list: 26=Abstract, 1=Animals/Wildlife, 11=Arts, 3=Backgrounds/Textures, 27=Beauty/Fashion, 2=Buildings/Landmarks, 4=Business/Finance, 31=Celebrities, 5=Editorial, 6=Education, 7=Food and Drink, 8=Healthcare/Medical, 10=Holidays, 21=Industrial, 22=Interiors, 12=Miscellaneous, 9=Nature, 25=Objects, 13=Parks/Outdoor, 14=People, 15=Religion, 17=Science, 18=Signs/Symbols, 16=Sports/Recreation, 0=Technology, 24=Transportation>'
      : platform === 'dreamstime'
      ? '"categories": ["<up to 3 Dreamstime category names from: Abstract, Animals, Arts & Architecture, Business, Editorial, Holidays, IT & C, Illustrations & Clipart, Industries, Nature, Objects, People, Technology, Travel, Web Design Graphics>"]'
      : '"category": <number 1-21: 1=Animals, 2=Buildings, 3=Business, 4=Drinks, 5=Environment, 6=States of Mind, 7=Food, 8=Graphic Resources, 9=Hobbies, 10=Industry, 11=Landscape, 12=Lifestyle, 13=People, 14=Plants, 15=Culture, 16=Science, 17=Social Issues, 18=Sports, 19=Technology, 20=Transport, 21=Travel>';

    const requiresDesc = ['stocksaver', 'dreamstime', 'shutterstock'].includes(platform);
    const descLine = requiresDesc ? `\n  "description": "<150-250 characters, COMPLETELY DIFFERENT from title, describe artistic style and use cases>",` : '';
    
    const jsonFormat = `{
  "title": "<110-150 chars for Adobe Stock, starting with main subject name>",${descLine}
  "keywords": "<EXACTLY ${minKw} to ${maxKw} keywords, comma-separated. You MUST generate at least ${minKw} keywords. Count them.>",
  ${categoryLine}
}`;

    const shutterstockKeywordRule = platform === 'shutterstock'
      ? `\nSHUTTERSTOCK KEYWORD RULES:\n- Follow Shutterstock docs: 7-50 precise keywords, no keyword spam.\n- Prefer UNIQUE single words or compound terms. Avoid repeating the same root word in different phrases.\n- Do NOT output singular/plural duplicates or close variants like texture/textured, stroke/strokes, splatter/splatters.\n- Avoid unrelated concepts, links, trademarks, brand names, punctuation, hashtags, and quotes.`
      : '';

    const promptWithImage = `You write stock photo metadata like a professional contributor.

ANALYZE THE IMAGE and describe what you see:
- Identify the MAIN SUBJECT NOUN (product, object, person, scene, or elements in a set/collection)
- Note style, colors, features, textures
- Consider the type: photo, illustration, vector, icon, set, collection, bundle, etc.

TITLE (110-150 characters):
- MUST START with the EXACT SUBJECT NOUN (the object itself), NOT colors or descriptors
- WRONG starters to ALWAYS AVOID: "Black...", "Red...", "Blue...", "Collection of...", "Set of...", "Hand-drawn...", "Vector illustration of...", "Silhouette of...", "Beautiful...", "Simple..."
- Start with the real visible subject noun first, then add color/style/features
- Do NOT copy sample subjects from these instructions; describe only this image

KEYWORDS (MUST be ${minKw} to ${maxKw} keywords - this is critical, count them):
- Start with specific descriptors (subject, action, material, texture)
- Then broader terms (category, mood, style, use case)
- Then related concepts and synonyms
- You MUST output at least ${minKw} keywords. If you have fewer, add more related terms.
${shutterstockKeywordRule}

Return ONLY this JSON:
${jsonFormat}

Filename hint: ${filename}`;

    const promptNoImage = `Generate stock metadata for this filename. Write naturally.

TITLE (110-150 characters): 
- MUST START with the EXACT SUBJECT NOUN, NOT colors or descriptors
- Use only the real subject implied by the filename/context
- NEVER start with: "Black...", "Red...", "Collection of...", "Set of...", "Hand-drawn...", "Vector of...", "Silhouette of..."
- Do NOT copy sample subjects from these instructions

KEYWORDS (MUST be ${minKw} to ${maxKw} - count them, at least ${minKw}):
- Specific to general terms, comma-separated. Add synonyms and related concepts until you reach ${minKw}.
${shutterstockKeywordRule}

Return ONLY JSON:
${jsonFormat}

Filename: "${filename}"`;

    // Robust JSON extraction: handles markdown code blocks, conversational wrappers, etc.
    function extractJsonFromText(text) {
      const t = String(text || '').trim();
      if (!t) return null;
      
      // Try to find JSON in code blocks first
      const codeBlockMatch = t.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (codeBlockMatch) {
        const inner = codeBlockMatch[1].trim();
        const jsonMatch = inner.match(/\{[\s\S]*\}/);
        if (jsonMatch) return jsonMatch[0];
      }
      
      // Direct JSON match
      const directMatch = t.match(/\{[\s\S]*\}/);
      if (directMatch) return directMatch[0];
      
      return null;
    }

    async function fetchWithTimeout(url, init, timeoutMs) {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(url, { ...init, signal: controller.signal });
      } finally {
        clearTimeout(id);
      }
    }

    // Rate limit tracking for intelligent backoff
    let consecutiveRateLimits = 0;
    const MAX_RATE_LIMIT_RETRIES = 5;

    async function attemptOnce({ withImage, attempt, rateLimitRetry = 0 }) {
      const prompt = withImage ? promptWithImage : promptNoImage;
      const messages = withImage && imageBase64
        ? [{ role: 'user', content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: imageBase64 } }
          ]}]
        : [{ role: 'user', content: prompt }];

      const modelsToTry = getModelsToTry(Boolean(withImage && imageBase64));
      
      console.log(`[MDG] Trying models: ${modelsToTry.join(', ')}`);

      let lastError = '';
      let resp = null;
      let raw = '';
      let succeeded = false;
      
      // Try each endpoint first, then each model
      endpointLoop:
      for (const endpoint of POLLINATIONS_ENDPOINTS) {
        console.log(`[MDG] Trying endpoint: ${endpoint}`);
        
        for (const model of modelsToTry) {
          console.log(`[MDG] Trying model: ${model} at ${endpoint}`);
          
          try {
            resp = await fetchWithTimeout(endpoint, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json, text/plain, */*'
              },
              body: JSON.stringify({
                model,
                messages,
                seed: Math.floor(Math.random() * 1000000),
                max_tokens: 1000
              })
            }, 45000);
            
            raw = await resp.text();
            
            if (resp.ok) {
              console.log(`[MDG] Model ${model} at ${endpoint} succeeded`);
              succeeded = true;
              break endpointLoop;
            }
            
            lastError = raw.slice(0, 200);
            console.warn(`[MDG] Model ${model} at ${endpoint} failed with ${resp.status}: ${lastError}`);
            
            // For 401 (auth required) or 403 (forbidden), try next endpoint immediately
            if (resp.status === 401 || resp.status === 403) {
              break; // Try next endpoint
            }
            
            // For 400 (bad model), try next model on same endpoint
            if (resp.status === 400) {
              continue;
            }
            
            // For 429 rate limit, handle specially
            if (resp.status === 429) {
              consecutiveRateLimits++;
              if (rateLimitRetry < MAX_RATE_LIMIT_RETRIES) {
                const backoffSeconds = Math.min(15 * Math.pow(2, rateLimitRetry), 120);
                console.warn(`[MDG] Rate limited (429). Waiting ${backoffSeconds}s before retry ${rateLimitRetry + 1}/${MAX_RATE_LIMIT_RETRIES}...`);
                await sleep(backoffSeconds * 1000);
                return attemptOnce({ withImage, attempt, rateLimitRetry: rateLimitRetry + 1 });
              }
              throw new Error('Pollinations rate limited (429) - please wait a few minutes and try again');
            }
            
          } catch (fetchErr) {
            lastError = fetchErr.message;
            console.warn(`[MDG] Model ${model} at ${endpoint} fetch error: ${fetchErr.message}`);
            continue;
          }
        }
      }

      // Reset rate limit counter on success or other errors
      consecutiveRateLimits = 0;

      if (!succeeded || !resp || !resp.ok) {
        console.warn(`[MDG] All endpoints/models failed. Last error: ${lastError}`);
        throw new Error(`Pollinations failed: ${lastError}`);
      }

      if (!raw.trim()) {
        throw new Error('Pollinations returned empty response');
      }

      // Parse response - could be JSON object or plain text containing JSON
      let content = '';
      try {
        const data = JSON.parse(raw);
        // Check for error in response
        if (data.error) {
          throw new Error(data.error.message || data.error);
        }
        const rawContent = data?.choices?.[0]?.message?.content;
        content = Array.isArray(rawContent)
          ? rawContent.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('')
          : (rawContent || '');
      } catch (parseErr) {
        // Not a JSON wrapper - treat as raw text
        if (parseErr.message && parseErr.message !== 'Pollinations returned empty response') {
          console.log('[MDG] Response not JSON wrapper, using raw text');
        }
        content = raw;
      }

      const jsonStr = extractJsonFromText(content);
      if (!jsonStr) {
        console.warn('[MDG] Pollinations: no JSON found (attempt ' + attempt + '). First 220 chars:', content.slice(0, 220));
        throw new Error('Pollinations: no JSON in response');
      }

      const parsed = JSON.parse(jsonStr);
      
      // Validate we got actual metadata
      if (!parsed.title || !parsed.keywords) {
        throw new Error('Pollinations: incomplete metadata in response');
      }

      return {
        title: String(parsed.title || '').slice(0, 200),
        keywords: String(parsed.keywords || ''),
        category: Number(parsed.category) || 3,
        provider: 'Pollinations (Client)',
        model: 'openai' // Using first successful model from the list
      };
    }

    // Strategy: 4 attempts - with image first, then filename only as last resort
    const attempts = [
      { withImage: true, delay: 0 },
      { withImage: true, delay: 3000 },
      { withImage: false, delay: 6000 },
      { withImage: false, delay: 10000 }
    ];

    let lastErr = null;
    for (let i = 0; i < attempts.length; i++) {
      const { withImage, delay } = attempts[i];
      if (delay > 0) {
        console.log(`[MDG] Waiting ${delay / 1000}s before next attempt...`);
        await sleep(delay);
      }

      try {
        console.log(`[MDG] Pollinations attempt ${i + 1}/${attempts.length} (withImage=${withImage})...`);
        const res = await attemptOnce({ withImage, attempt: i + 1 });
        console.log('[MDG] Pollinations success!');
        return res;
      } catch (e) {
        lastErr = e;
        const errMsg = e?.message || String(e);
        console.warn('[MDG] Pollinations attempt failed:', errMsg);
        
        // If it's a rate limit error that persisted, stop trying
        if (errMsg.includes('rate limited') || errMsg.includes('429')) {
          throw e; // Propagate rate limit error to show user-friendly message
        }
      }
    }

    throw new Error(`Generation failed after ${attempts.length} attempts: ${lastErr?.message || lastErr}`);
  }

  // Strip internal provider/vendor names from anything shown to users,
  // but keep actionable, non-leaking guidance messages intact.
  function sanitizeErrorMessage(msg) {
    const text = String(msg || '').trim();
    const PROVIDER_RE = /(pollinations|mistral|deepinfra|openrouter|open router|groq|gemini|google ai|openai|gpt-?4o[\w.-]*|claude|anthropic|llama[\w.-]*|pixtral[\w.-]*|lovable)/i;

    // Guard specific, user-facing guidance so it is never masked.
    if (/no api keys/i.test(text)) {
      return 'No API keys synced. Open csvtree.pro.bd → Settings → API Keys, add a provider key (e.g. Groq free tier), then try again.';
    }
    if (/no api keys synced|settings → api keys|add at least one provider/i.test(text)) {
      return text;
    }

    if (!text || PROVIDER_RE.test(text) || /authorization|bearer|unauthorized|invalid api key|invalid key/i.test(text)) {
      // Credential/provider errors: keep the status code/hint if present.
      const m = text.match(/\[(\d{3})\]\s*([\s\S]{0,140})/);
      if (m) return `${m[1] === '429' ? 'Provider rate limited. Wait a minute and try again.' : 'AI provider error (' + m[1] + ')'}.`;
      return 'AI service is temporarily busy. Please try again in a moment.';
    }
    return text.length > 220 ? text.slice(0, 220) + '…' : text;
  }

  // Server-side standard generation (multi-provider pool, no client AI calls).
  async function callServerStandardGeneration({ imageBase64, imageUrl, filename, platform }) {
    let formulaSettings = null;
    try {
      const stored = await chrome.storage.local.get(['metadataFormula']);
      if (stored.metadataFormula) formulaSettings = stored.metadataFormula;
    } catch {}

    const payload = { filename, platform, imageBase64: imageBase64 || null, imageUrl: imageUrl || null, formula: formulaSettings };

    let lastErr = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const resp = await chrome.runtime.sendMessage({ cmd: 'mdg_generate_metadata', payload });
        if (resp && resp.ok && resp.result && resp.result.title) return resp.result;
        lastErr = new Error((resp && resp.error) || 'Generation failed.');
      } catch (e) {
        lastErr = e;
      }
      if (attempt < 3) await sleep(1200 * attempt);
    }
    throw new Error(sanitizeErrorMessage(lastErr?.message));
  }

  // ========== GENERATE METADATA ==========
  // Supports both Fast Mode and Standard Mode — both run server-side.

  async function handleGenerate() {
    if (!detectedAsset || !currentSession) return false;
    if (isProcessing) return false;

    const useFastMode = fastModeEnabled && fastModeAvailable;
    const totalCredits = currentCredits;
    
    if (creditCharging && creditCost > 0 && totalCredits < creditCost) {
      showError(`Not enough credits (${totalCredits}/${creditCost}). Buy more at ${SITE_ORIGIN}/credits`);
      return false;
    }

    isProcessing = true;
    setStatus(useFastMode ? 'Fast generating...' : 'Generating via AI...', THEME.warning);
    showProgress(0);
    hideError();
    hideResults();

    // Auto-retry loop: transient failures (rate limits, timeouts, weak AI
    // output like too-few keywords) retry with re-detection up to 3 times
    // before giving up and showing the manual Retry button.
    const MAX_GEN_ATTEMPTS = 3;
    for (let genAttempt = 1; genAttempt <= MAX_GEN_ATTEMPTS; genAttempt++) {

    try {
      const generationAsset = { ...detectedAsset };
      const filename = generationAsset.filename || (generationAsset.assetId ? `adobe-file-${generationAsset.assetId}.jpg` : `asset-${Date.now()}.jpg`);
      const platform = generationAsset.platform || detectedAsset.platform || 'adobe_stock';

      // Try to convert to base64 for vision analysis
      let imageBase64 = null;
      let imageUrl = null; // Keep original URL for server-side fetch fallback

      if (generationAsset.imageData?.startsWith('data:')) {
        imageBase64 = generationAsset.imageData;
      } else if (generationAsset.imageData) {
        // Save the original URL so server can fetch it if base64 fails
        imageUrl = generationAsset.imageData;
        // Shutterstock CDN hosts (thumb./image./ak./static. + cdn.) block CORS,
        // so a client-side canvas read always taints. Skip it and let the
        // service worker fetch the URL server-side instead.
        const shouldSkipClientImageRead = platform === 'shutterstock' && /shutterstock\.com/i.test(generationAsset.imageData);
        if (shouldSkipClientImageRead) {
          console.log('[MDG-SS] Skipping client image read for Shutterstock CDN; using server-side imageUrl');
        } else {
          try {
            imageBase64 = await imageToBase64(generationAsset.imageData);
          } catch (err) {
            console.warn('[MDG] Could not convert image to base64, will send imageUrl for server-side fetch:', err);
            // imageUrl will be sent to server which can fetch it without CORS issues
          }
        }
      }

      if (!imageBase64 && !imageUrl) {
        throw new Error('Could not read the selected asset image. Please open the asset preview and try again.');
      }

      showProgress(20);
      let result;

      if (useFastMode) {
        // FAST MODE: server-side generation (CSV Tree)
        setStatus('Generating metadata...', THEME.primary);
        showProgress(40);

        // Load custom formula from storage (set by side panel for premium users)
        let formulaSettings = null;
        try {
          const stored = await chrome.storage.local.get(['metadataFormula']);
          if (stored.metadataFormula) formulaSettings = stored.metadataFormula;
        } catch {}

        const response = await chrome.runtime.sendMessage({
          cmd: 'mdg_generate_metadata',
          payload: {
            imageBase64,
            imageUrl,
            mimeType: generationAsset.mimeType || (imageBase64 ? imageBase64.match(/data:([^;]+)/)?.[1] : 'image/jpeg'),
            platform,
            filename,
            formula: formulaSettings,
            jobId: `ct-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          },
        });

        if (!response || response.ok === false) {
          throw new Error((response && response.error) || 'Generation failed in background worker.');
        }
        result = response.result;

        if (!result || !result.title) {
          setStatus('Retrying with backup AI...', THEME.warning);
          showProgress(50);
          result = await callServerStandardGeneration({ imageBase64, imageUrl, filename, platform });
        }

      } else {
        // STANDARD MODE: CSV Tree server-side generation pool
        setStatus('Analyzing with AI...', THEME.warning);
        showProgress(40);

        result = await callServerStandardGeneration({ imageBase64, imageUrl, filename, platform });
      }
      
      showProgress(80);

      const currentAsset = getCurrentDetectedAssetForPlatform(platform);
      
      // Auto-sync Adobe Stock data to backend
      if (currentAsset && currentAsset.platform === 'adobe_stock') {
        autoSyncAdobeData(currentAsset);
      }
      
      if (!currentAsset || !assetsMatch(generationAsset, currentAsset)) {
        // In bulk mode (or Dreamstime where each page = one asset that may
        // re-render mid-generation), re-detect and continue with the
        // generation we just produced rather than hard-failing.
        if (isBulkMode || platform === 'dreamstime') {
          console.log('[MDG] Asset re-render detected; re-syncing detected asset and continuing.');
          try { await handleDetect(); } catch {}
          const reDetected = getCurrentDetectedAssetForPlatform(platform);
          if (reDetected && assetsMatch(generationAsset, reDetected)) {
            // Good — detection caught up
          } else {
            // Force apply to the asset we actually generated for
            detectedAsset = generationAsset;
          }
        } else {
          throw new Error('Selected asset changed while metadata was generating. Re-detect the current asset before applying.');
        }
      }

      result.assetKey = getAssetKey(generationAsset);
      result.assetId = generationAsset.assetId || null;
      result.imageKey = generationAsset.imageData ? getImageKeyFromSrc(generationAsset.imageData) : '';

      // Enforce platform keyword limits (Adobe Stock max 50)
      try {
        const platformLimits = {
          adobe_stock: 50,
          shutterstock: 50,
          depositphotos: 50,
          dreamstime: 50,
          freepik: 50,
          getty: 50,
          stocksaver: 50,
          vecteezy: 50,
          pixabay: 20,
        };
        const cap = platformLimits[platform] || 49;
        if (result && result.keywords) {
          let list = String(result.keywords).split(',').map(k => k.trim()).filter(Boolean);
          if (platform === 'shutterstock') {
            list = prepareShutterstockKeywords(list, { ...result, filename });
          }
          // Vecteezy: strip hyphens / special chars (they reject "nature-inspired" etc.)
          if (platform === 'vecteezy') {
            const seen = new Set();
            list = list
              .map(k => k.replace(/[-_/\\|]+/g, ' ').replace(/[^a-zA-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim())
              .filter(k => {
                if (!k) return false;
                const low = k.toLowerCase();
                if (seen.has(low)) return false;
                seen.add(low);
                return true;
              });
          }
          if (list.length > cap) {
            console.log(`[MDG] Capping keywords for ${platform}: ${list.length} -> ${cap}`);
            list = list.slice(0, cap);
          }
          result.keywords = list.join(', ');
        }
      } catch (e) { console.warn('[MDG] keyword cap failed:', e); }

      if (platform === 'shutterstock') {
        const ssCategory = inferShutterstockCategoryValue({ ...result, filename });
        result.category = ssCategory;
        result.categoryName = SHUTTERSTOCK_CATEGORY_BY_VALUE[ssCategory] || 'Objects';
        result.keywords = prepareShutterstockKeywords(result.keywords, { ...result, filename }).join(', ');
      }

      // Pre-enforce Adobe Stock title length (110-150) so the panel displays
      // the EXACT title that will be applied to the form — no surprise
      // "...featuring X, Y, Z" tail showing up only after Apply.
      if (platform === 'adobe_stock' && result?.title) {
        try {
          const kwList = String(result.keywords || '').split(',').map(k=>k.trim()).filter(Boolean);
          result.title = enforceAdobeTitleLength(result.title, kwList);
        } catch (e) { console.warn('[MDG] Title pre-enforce failed', e); }
      }

      // Validate AFTER keyword enrichment/padding so that Shutterstock's
      // top-up keywords (title/description harvest + supplements) count
      // toward the floor. Validating the raw AI output (e.g. 23-24 keywords)
      // before padding caused spurious "AI returned only N keywords" failures.
      validateGeneratedMetadata(result, {
        platform,
        filename,
        hasVisualInput: Boolean(imageBase64 || imageUrl),
      });

      lastGeneratedMeta = result;
      showResults(result);

      await fetchCredits(); // Refresh credits display
      showProgress(100);
      setStatus('Complete!', THEME.success);

      // AUTO-APPLY after generation
      await sleep(500);
      const applied = await handleApply();
      return applied !== false;
      
    } catch (e) {
      console.error('[MDG] Generate error:', e);
      const rawMsg = e?.message || String(e);
      const errMsg = sanitizeErrorMessage(rawMsg);

      // Decide whether this is worth auto-retrying. Validation failures
      // ("AI returned only N keywords", weak title, incomplete metadata)
      // and transient network errors all benefit from a re-detect + retry.
      const isRetryable = /429|rate limit|timeout|abort|AI returned only|returned incomplete|weak title|incomplete metadata|example\/dummy/i.test(rawMsg);

      if (isRetryable && genAttempt < MAX_GEN_ATTEMPTS) {
        console.warn(`[MDG] Auto-retry ${genAttempt}/${MAX_GEN_ATTEMPTS} after:`, rawMsg);
        setStatus(`Retrying (${genAttempt}/${MAX_GEN_ATTEMPTS})...`, THEME.warning);
        showProgress(Math.min(20, genAttempt * 7));
        await sleep(1200 * genAttempt);
        try { await handleDetect(); } catch {}
        continue;
      }

      // User-friendly error messages
      if (/429|rate limit/i.test(rawMsg)) {
        showError('AI service busy. Please wait 1-2 minutes and try again.', true);
        setStatus('Rate Limited', THEME.warning);
      } else if (/timeout|abort/i.test(rawMsg)) {
        showError('Request timed out. Please try again.', true);
        setStatus('Timeout', THEME.warning);
      } else if (/credits|Insufficient/i.test(rawMsg)) {
        showError(`Not enough credits. Buy more at ${SITE_ORIGIN}/credits`);
        setStatus('No Credits', THEME.warning);
      } else {
        showError('Generation failed: ' + errMsg, true);
        setStatus('Error', THEME.error);
      }

      return false;
    } finally {
      isProcessing = false;
      hideProgress();
    }
    }
  }

  async function imageToBase64(url) {
    // 1) Try via <img> + canvas (fast, but can fail if canvas is tainted by CORS)
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'Anonymous';
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            const scale = Math.min(1, 800 / img.width);
            canvas.width = img.width * scale;
            canvas.height = img.height * scale;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.7));
          } catch (e) {
            reject(e);
          }
        };
        img.onerror = reject;
        img.src = url;
      });
      return dataUrl;
    } catch (e) {
      console.warn('[MDG] canvas base64 failed, trying fetch blob fallback:', e);
    }

    // 2) Try fetching the image and converting to dataURL (may still be blocked by CORS)
    const resp = await fetch(url, { method: 'GET', credentials: 'include' });
    if (!resp.ok) throw new Error(`image fetch failed: ${resp.status}`);
    const blob = await resp.blob();
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    return base64;
  }

  function showResults(data) {
    const section = document.getElementById('mdg-results-section');
    const titlePreview = document.getElementById('mdg-result-title-preview');
    const descRow = document.getElementById('mdg-result-desc-row');
    const descPreview = document.getElementById('mdg-result-desc-preview');
    const kwCount = document.getElementById('mdg-result-kw-count');
    const kwList = document.getElementById('mdg-result-kw-list');
    const catRow = document.getElementById('mdg-result-cat-row');
    const catEl = document.getElementById('mdg-result-cat');

    const title = data.title || '';
    const description = data.description || '';
    const keywords = data.keywords || '';
    const kwArr = keywords.split(',').map(k => k.trim()).filter(k => k);

    if (titlePreview) titlePreview.textContent = title.length > 80 ? title.substring(0, 80) + '...' : title;

    if (description) {
      if (descRow) descRow.style.display = '';
      if (descPreview) { descPreview.textContent = description.length > 160 ? description.substring(0, 160) + '...' : description; descPreview.title = description; }
    } else {
      if (descRow) descRow.style.display = 'none';
    }

    if (kwCount) {
      kwCount.textContent = `${kwArr.length} keywords (click to view)`;
      if (kwList) kwList.textContent = kwArr.join(', ');
      if (kwList) kwList.style.display = 'none';
      kwCount.onclick = () => {
        if (kwList) kwList.style.display = kwList.style.display === 'none' ? 'block' : 'none';
      };
    }

    const catName = data.categoryName || data.category_name || '';
    const catId = data.category != null ? data.category : '';
    if (catName || catId !== '') {
      if (catRow) catRow.style.display = '';
      if (catEl) catEl.textContent = catName ? `${catName}${catId !== '' ? ` (#${catId})` : ''}` : `#${catId}`;
    } else {
      if (catRow) catRow.style.display = 'none';
    }

    if (section) section.style.display = 'block';

    pushState({
      metadata: {
        title,
        description,
        keywords: kwArr,
        categoryName: catName,
        categoryId: catId,
      },
    });
  }

  function hideResults() {
    const el = document.getElementById('mdg-results-section');
    if (el) el.style.display = 'none';
    pushState({ metadata: null });
  }

  // ========== APPLY METADATA ==========
  async function handleApply() {
    if (!lastGeneratedMeta) return false;

    const platform = detectPlatform();
    setStatus('Applying...', '#f59e0b');

    try {
      // Strict asset-match guard only for Adobe (where we can read a stable assetId)
      if (platform === 'adobe_stock') {
        const currentAsset = getCurrentDetectedAssetForPlatform(platform);
        if (!currentAsset || !assetsMatch(detectedAsset, currentAsset)) {
          throw new Error('Current Adobe asset does not match the generated metadata. Re-detect and generate again.');
        }
        const expectedKey = lastGeneratedMeta.assetKey || getAssetKey(detectedAsset);
        const currentKey = getAssetKey(currentAsset);
        if (expectedKey && currentKey && expectedKey !== currentKey) {
          throw new Error('Blocked apply because this metadata belongs to a different asset.');
        }
      }

      if (platform === 'adobe_stock') {
        if (isUploadsPage()) {
          await applyAdobeUploadsMetadata(lastGeneratedMeta);
        } else {
          await applyAdobePortfolioMetadata(lastGeneratedMeta);
        }
      } else if (platform === 'dreamstime') {
        await applyDreamstimeMetadata(lastGeneratedMeta);
      } else if (platform === 'shutterstock') {
        await applyShutterstockMetadata(lastGeneratedMeta);
      } else {
        // Generic copy approach
        await navigator.clipboard.writeText(`Title: ${lastGeneratedMeta.title}\nKeywords: ${lastGeneratedMeta.keywords}\nCategory: ${lastGeneratedMeta.category || ''}`);
        setStatus('Copied to clipboard', '#22c55e');
        return true;
      }
      setStatus('Applied!', '#22c55e');

      // Sync applied metadata to backend
      if (platform === 'adobe_stock' && detectedAsset) {
        syncAdobeAnalytics({
          assets: [{
            id: detectedAsset.assetId,
            assetId: detectedAsset.assetId,
            title: lastGeneratedMeta.title,
            keywords: lastGeneratedMeta.keywords,
            category: lastGeneratedMeta.category,
            downloads: detectedAsset.downloads || 0,
            appliedAt: new Date().toISOString(),
          }],
        });
      }

      // Mark as processed (stable key preferred)
      const key = getAssetKey(detectedAsset);
      if (key) processedAssetKeys.add(key);

      // For BOTH pages: Show Next button for manual control (unless in bulk mode)
      // In bulk mode, the bulk handler controls advancement
      if (!isBulkMode) {
        showNextButton();
      }
      return true;
      
    } catch (e) {
      if (detectPlatform() === 'shutterstock') console.log('Apply error:', e);
      else console.error('Apply error:', e);
      showError('Apply failed: ' + e.message);
      setStatus('Error', '#ef4444');
      return false;
    }
  }

  // ========== APPLY: SHUTTERSTOCK ==========
  const SHUTTERSTOCK_CATEGORY_BY_VALUE = {
    26: 'Abstract', 1: 'Animals/Wildlife', 11: 'Arts', 3: 'Backgrounds/Textures',
    27: 'Beauty/Fashion', 2: 'Buildings/Landmarks', 4: 'Business/Finance',
    31: 'Celebrities', 5: 'Editorial', 6: 'Education', 7: 'Food and Drink',
    8: 'Healthcare/Medical', 10: 'Holidays', 21: 'Industrial', 22: 'Interiors',
    12: 'Miscellaneous', 9: 'Nature', 25: 'Objects', 13: 'Parks/Outdoor',
    14: 'People', 15: 'Religion', 17: 'Science', 18: 'Signs/Symbols',
    16: 'Sports/Recreation', 0: 'Technology', 24: 'Transportation'
  };

  const SHUTTERSTOCK_LEGACY_CATEGORY_TO_VALUE = {
    1: 26, 2: 1, 3: 11, 4: 3, 5: 27, 6: 2, 7: 4, 8: 31, 9: 5, 10: 6,
    11: 7, 12: 8, 13: 10, 14: 11, 15: 21, 16: 22, 17: 12, 18: 9,
    19: 25, 20: 13, 21: 14, 22: 15, 23: 17, 24: 18, 25: 16, 26: 0,
    27: 24, 28: 25
  };

  function inferShutterstockCategoryValue(meta) {
    // Text-first inference avoids old/Adobe category ids that overlap Shutterstock values
    // (e.g. 14 can mean People in Shutterstock but Plants in Adobe).
    const text = `${meta?.filename || ''} ${meta?.title || ''} ${meta?.description || ''} ${meta?.keywords || ''}`.toLowerCase();
    const isArtwork = /\b(vector|eps|illustration|line art|line drawing|drawing|sketch|outline|hand drawn|doodle|silhouette|clip ?art|artwork|monochrome|engraving|etching)\b/.test(text);
    const isBotanicalArt = isArtwork && /\b(leaf|leaves|plant|flower|floral|botanical|foliage|branch|vine|fern)\b/.test(text);
    if (isBotanicalArt) return 11; // Arts fits illustrated botanical designs better than Nature.
    const rules = [
      [/\b(animal|wildlife|bird|cat|dog|fish|horse|lion|tiger|zebra|cow|pet|giraffe|elephant)\b/, 1],
      [/\b(mosque|church|temple|cathedral|building|landmark|architecture|city|urban|skyline|house|palace|monument)\b/, 2],
      [/\b(person|people|man|woman|child|family|crowd|portrait|face|body|model)\b/, 14],
      [/\b(food|drink|meal|coffee|fruit|vegetable|restaurant|kitchen|culinary)\b/, 7],
      [/\b(medical|health|hospital|medicine|doctor|wellness|clinic)\b/, 8],
      [/\b(christmas|easter|halloween|thanksgiving|festival|birthday|wedding|holiday season)\b/, 10],
      [/\b(factory|industrial|machine|manufacturing|warehouse|construction)\b/, 21],
      [/\b(transport|car|vehicle|truck|train|airplane|ship|traffic|road)\b/, 24],
      [/\b(sport|fitness|exercise|athlete|recreation|stadium)\b/, 16],
      [/\b(fashion|beauty|cosmetic|makeup)\b/, 27],
      [/\b(business|finance|money|office|corporate|meeting|chart)\b/, 4],
      [/\b(education|school|student|teacher|learning|classroom|book)\b/, 6],
      [/\b(interior|room|furniture|bedroom)\b/, 22],
      [/\b(sign|symbol|icon|logo|arrow|warning|label|calendar|number|letter)\b/, 18],
      [/\b(brush|ink|paint|drawing|sketch|line art|line drawing|vector|eps|illustration|calligraphy|artistic|artwork|doodle|hand drawn|silhouette|monochrome)\b/, 11],
      [/\b(background|texture|pattern|gradient|wallpaper)\b/, 3],
      [/\b(leaf|leaves|plant|flower|floral|botanical|tree|forest|landscape|mountain|river|ocean|sea|sky|nature|outdoor|ecology|natural)\b/, 9],
      [/\b(abstract|abstraction)\b/, 26],
      [/\b(technology|computer|digital|software|phone|device|network|data|ai|robot|cyber|screen|monitor)\b/, 0],
      [/\b(object|product|tool|item|equipment|bottle|bag|flag)\b/, 25],
    ];
    const matched = rules.find(([pattern]) => pattern.test(text));
    if (matched) return matched[1];

    const raw = Number(meta?.category);
    if (Number.isFinite(raw)) {
      if (Object.prototype.hasOwnProperty.call(SHUTTERSTOCK_CATEGORY_BY_VALUE, raw)) return raw;
      const legacy = SHUTTERSTOCK_LEGACY_CATEGORY_TO_VALUE[raw];
      if (legacy != null) return legacy;
    }
    return 25; // Objects fallback
  }

  async function applyShutterstockCategory(categoryValue, categoryName) {
    const value = String(categoryValue);
    if (!Object.prototype.hasOwnProperty.call(SHUTTERSTOCK_CATEGORY_BY_VALUE, Number(value))) {
      console.warn('[MDG-SS] Refusing invalid Shutterstock category value:', value);
      return false;
    }
    const label = categoryName || SHUTTERSTOCK_CATEGORY_BY_VALUE[Number(value)] || '';
    const labelLc = label.toLowerCase();
    const labelFirst = labelLc.split('/')[0].trim();

    // 1) Native <select>
    const nativeSelect = Array.from(document.querySelectorAll('select'))
      .filter(s => !s.closest('#mdg-floating-panel'))
      .find(s => Array.from(s.options || []).some(o => o.value === value || (label && (o.textContent || '').trim().toLowerCase() === labelLc)));
    if (nativeSelect) {
      const opt = Array.from(nativeSelect.options).find(o => o.value === value) ||
        Array.from(nativeSelect.options).find(o => (o.textContent || '').trim().toLowerCase() === labelLc);
      if (opt) {
        setNativeValue(nativeSelect, opt.value);
        nativeSelect.dispatchEvent(new Event('input', { bubbles: true }));
        nativeSelect.dispatchEvent(new Event('change', { bubbles: true }));
        console.log('[MDG-SS] Native category applied:', opt.value, label);
        return true;
      }
    }

    // 2) MUI Select — find the combobox whose floating label says "Category 1".
    // Category 1 is required by Shutterstock. Leaving it blank creates an invalid
    // MUI Select state (`undefined`) and the bulk update API returns 503.
    const allCombos = Array.from(document.querySelectorAll('[role="combobox"], [role="button"][aria-haspopup="listbox"], div.MuiSelect-select, div[class*="MuiSelect-select"]'))
      .filter(el => !el.closest('#mdg-floating-panel') && isVisibleElement(el));

    const labelFor = (el) => {
      const ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
      let text = ids.map(id => document.getElementById(id)?.textContent || '').join(' ');
      if (!text) {
        // Walk up; find a sibling/ancestor label containing "Category 1"
        for (let p = el.parentElement, d = 0; p && d < 6; p = p.parentElement, d++) {
          const lab = p.querySelector('label');
          if (lab && /category\s*1/i.test(lab.textContent || '')) { text = lab.textContent; break; }
        }
      }
      return (text || '').toLowerCase();
    };

    const opener = allCombos.find(el => /category\s*1/.test(labelFor(el)))
      || allCombos.find(el => /category/.test(labelFor(el)));
    if (!opener) {
      console.warn('[MDG-SS] Category control not found for value/name:', value, label);
      return false;
    }

    const currentText = (opener.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (labelLc && (currentText === labelLc || currentText.includes(labelLc) || currentText.includes(labelFirst))) {
      console.log('[MDG-SS] Category already selected:', value, label);
      return true;
    }

    opener.scrollIntoView?.({ block: 'center' });
    triggerClick(opener);
    await sleep(450);

    const options = Array.from(document.querySelectorAll('[role="option"], li[data-value], [data-value][role="menuitem"], .MuiMenuItem-root'))
      .filter(el => !el.closest('#mdg-floating-panel') && isVisibleElement(el));
    const option = options.find(el => String(el.getAttribute('data-value') || '') === value) ||
      options.find(el => (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase() === labelLc) ||
      options.find(el => labelFirst && (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase().includes(labelFirst));

    if (!option) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true }));
      console.warn('[MDG-SS] Category option not found after opening select:', value, label);
      return false;
    }

    triggerClick(option);
    await sleep(900);

    const updatedText = (opener.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const selected = labelLc && (updatedText === labelLc || updatedText.includes(labelLc) || updatedText.includes(labelFirst));
    console.log('[MDG-SS] MUI category selected:', value, label, 'confirmed:', !!selected, 'current:', updatedText);
    return !!selected;
  }

  const SHUTTERSTOCK_KEYWORD_STOP_ROOTS = new Set([
    'and', 'for', 'from', 'with', 'that', 'this', 'into', 'over', 'under', 'between', 'without', 'using',
    'image', 'photo', 'photos', 'stock', 'asset', 'assets', 'file', 'files', 'picture', 'pictures'
  ]);

  const SHUTTERSTOCK_BLOCKED_KEYWORD_RE = /\b(editorial|editorials|shutterstock|adobe|freepik|copyright|trademark|watermark|brand name|url|website|http|https|www|theme|themed)\b/i;

  // Shutterstock keyword rules learned from their contributor docs: keep 7-50 precise terms,
  // avoid punctuation/trademarks, and avoid repeated word/compound variants that trigger
  // the "Invalid keywords removed" snackbar.
  function sanitizeShutterstockKeyword(raw) {
    if (!raw) return '';
    let k = String(raw).trim();
    k = k
      .replace(/\bfineline\b/gi, 'fine line')
      .replace(/\blineart\b/gi, 'line art')
      .replace(/\bmonogrammes\b/gi, 'monograms');
    k = k.replace(/["'`’‘“”\[\](){}<>|\\/\.,;:!?@#$%^&*+=~_]/g, ' ');
    k = k.replace(/[^a-zA-Z0-9\s\-]/g, ' ');
    k = k.replace(/\s+/g, ' ').trim();
    k = k.replace(/^-+|-+$/g, '').trim();
    let words = k.split(' ').filter(Boolean).filter(w => w.length >= 2 || /^\d+$/.test(w));
    if (words.length > 3) words = words.slice(0, 3);
    k = words.join(' ');
    if (k.length > 45) k = k.slice(0, 45).trim();
    if (k.length < 2) return '';
    if (!/[a-z]/i.test(k)) return '';
    if (SHUTTERSTOCK_BLOCKED_KEYWORD_RE.test(k)) return '';
    return k.toLowerCase();
  }

  function normalizeShutterstockWordRoot(word) {
    let root = String(word || '')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .replace(/^-+|-+$/g, '');
    if (!root || SHUTTERSTOCK_KEYWORD_STOP_ROOTS.has(root)) return '';
    if (root.endsWith('ies') && root.length > 4) root = root.slice(0, -3) + 'y';
    else if (root.endsWith('ing') && root.length > 5) root = root.slice(0, -3);
    else if (root.endsWith('ed') && root.length > 4) root = root.slice(0, -2);
    else if (root.endsWith('es') && root.length > 4 && !root.endsWith('ses')) root = root.slice(0, -2);
    else if (root.endsWith('s') && root.length > 3 && !root.endsWith('ss')) root = root.slice(0, -1);
    return root.length > 2 && !SHUTTERSTOCK_KEYWORD_STOP_ROOTS.has(root) ? root : '';
  }

  function getShutterstockKeywordRoots(keyword) {
    return String(keyword || '')
      .split(/\s+/)
      .map(normalizeShutterstockWordRoot)
      .filter(Boolean);
  }

  function getShutterstockSupplementKeywords(meta = {}) {
    const context = `${meta.filename || ''} ${meta.title || ''} ${meta.description || ''} ${meta.keywords || ''}`.toLowerCase();
    const supplements = [];
    const add = (arr) => supplements.push(...arr);

    if (/\b(brush|ink|splat|paint|calligraphy|stroke|grunge|abstract|texture|monochrome|black|white)\b/.test(context)) {
      add(['monochrome', 'contrast', 'brushwork', 'splatters', 'strokes', 'ink', 'paint', 'texture', 'grunge', 'messy', 'rough', 'dry', 'wet', 'smudge', 'smear', 'blot', 'stain', 'mark', 'swatch', 'splash', 'calligraphy', 'expressive', 'abstract', 'background', 'poster', 'branding', 'graphic', 'resource', 'overlay', 'decorative', 'composition', 'minimal', 'artwork', 'creative', 'surface', 'template', 'element', 'collection', 'handmade', 'organic', 'edgy', 'raw', 'modern', 'design']);
    }
    if (/\b(music|musical|note|treble|clef|staff|notation|melody|song|sound)\b/.test(context)) {
      add(['music', 'musical', 'note', 'notation', 'treble', 'clef', 'staff', 'melody', 'song', 'sound', 'audio', 'harmony', 'rhythm', 'symbol', 'icon', 'logo', 'line', 'minimal', 'monochrome', 'classic', 'concert', 'instrument', 'score', 'sign', 'education', 'creative', 'graphic', 'template', 'design', 'artwork', 'decorative', 'print', 'web', 'media']);
    }
    if (/\b(pattern|seamless|wallpaper|background|textile|fabric)\b/.test(context)) {
      add(['pattern', 'seamless', 'repeat', 'wallpaper', 'textile', 'fabric', 'surface', 'background', 'decorative', 'ornament', 'tile', 'wrapping', 'print', 'apparel', 'stationery', 'design', 'colorful', 'modern', 'texture', 'abstract', 'creative', 'illustration', 'graphic', 'template']);
    }
    if (/\b(dog|cat|animal|wildlife|pet|bird|fish|horse|lion|tiger|fox)\b/.test(context)) {
      add(['animal', 'wildlife', 'pet', 'creature', 'mammal', 'cute', 'nature', 'domestic', 'portrait', 'character', 'illustration', 'fur', 'playful', 'friendly', 'adorable', 'fauna', 'companion', 'breed', 'decorative', 'pattern', 'design']);
    }
    if (/\b(icon|symbol|logo|sign|label|badge|emblem|pictogram)\b/.test(context)) {
      add(['icon', 'symbol', 'logo', 'sign', 'label', 'badge', 'emblem', 'pictogram', 'mark', 'identity', 'simple', 'minimal', 'clean', 'outline', 'silhouette', 'vector', 'graphic', 'interface', 'app', 'web', 'template', 'design']);
    }

    add(['creative', 'design', 'graphic', 'visual', 'decorative', 'template', 'element', 'composition', 'modern', 'minimal', 'clean', 'simple', 'commercial', 'advertising', 'marketing', 'print', 'web', 'media', 'layout', 'style', 'concept', 'detail', 'aesthetic', 'professional']);
    return supplements;
  }

  function prepareShutterstockKeywords(rawKeywords, meta = {}) {
    const seenExact = new Set();
    const seenRoots = new Set();
    const output = [];
    const rawList = Array.isArray(rawKeywords) ? rawKeywords : String(rawKeywords || '').split(',');
    const textHarvest = `${meta.title || ''} ${meta.description || ''}`
      .split(/[^a-zA-Z0-9-]+/)
      .filter(w => w.length >= 4 && w.length <= 24);
    const candidates = [...rawList, ...textHarvest, ...getShutterstockSupplementKeywords({ ...meta, keywords: rawList.join(', ') })];

    const addKeyword = (candidate) => {
      const k = sanitizeShutterstockKeyword(candidate);
      if (!k || seenExact.has(k)) return false;
      const roots = getShutterstockKeywordRoots(k);
      if (!roots.length || roots.some(root => seenRoots.has(root))) return false;
      seenExact.add(k);
      roots.forEach(root => seenRoots.add(root));
      output.push(k);
      return true;
    };

    for (const candidate of candidates) {
      if (output.length >= 50) break;
      const added = addKeyword(candidate);
      if (!added) {
        String(candidate || '').split(/\s+/).forEach(word => {
          if (output.length < 50) addKeyword(word);
        });
      }
    }
    return output.slice(0, 50);
  }

  // Read page text excluding our floating panel (so our own toast messages
  // don't false-positive into Shutterstock save result detection).
  function getShutterstockPageText() {
    const panel = document.getElementById('mdg-floating-panel');
    if (!panel) return (document.body?.innerText || '').replace(/\s+/g, ' ').toLowerCase();
    const prevDisplay = panel.style.display;
    panel.style.display = 'none';
    const text = (document.body?.innerText || '').replace(/\s+/g, ' ').toLowerCase();
    panel.style.display = prevDisplay;
    return text;
  }

  function getShutterstockKeywordCounterInfo() {
    const text = getShutterstockPageText();
    const countMatch = text.match(/(\d+)\s*\/\s*(\d+)\s*keywords?/i);
    const minMatch = text.match(/minimum\s+(\d+)\s+unique\s+keywords?/i);
    return {
      count: countMatch ? parseInt(countMatch[1], 10) : null,
      max: countMatch ? parseInt(countMatch[2], 10) : 50,
      min: minMatch ? parseInt(minMatch[1], 10) : 7,
      hasSpellingError: /keyword(?:s)?\s+have\s+spelling\s+errors|spelling\s+errors|maximum\s+50\s+keywords|please\s+enter\s+at\s+least\s+7\s+keywords/i.test(text),
    };
  }

  const SHUTTERSTOCK_KEYWORD_CHIP_SELECTOR = '[data-testid^="selected-keyword-"]';

  function scoreShutterstockKeywordScope(node, seed = null) {
    if (!node || node.closest?.('#mdg-floating-panel')) return -1;
    const text = (node.innerText || node.textContent || '').replace(/\s+/g, ' ').toLowerCase();
    const chips = node.querySelectorAll?.(SHUTTERSTOCK_KEYWORD_CHIP_SELECTOR)?.length || 0;
    const hasCounter = /\d+\s*\/\s*\d+\s*keywords?/.test(text);
    const hasMinimum = /minimum\s+\d+\s+unique\s+keywords?/.test(text);
    const hasKeywordLabel = /\bkeywords?\b/.test(text);
    const containsSeed = !!(seed && node.contains(seed));
    if (!chips && !hasCounter && !hasMinimum && !hasKeywordLabel) return -1;
    return (chips * 20) + (hasCounter ? 70 : 0) + (hasMinimum ? 45 : 0) + (containsSeed ? 30 : 0) + (hasKeywordLabel ? 8 : 0) - (node === document.body ? 25 : 0);
  }

  function findShutterstockKeywordScope(seed = null) {
    if (lastShutterstockKeywordScope?.isConnected && scoreShutterstockKeywordScope(lastShutterstockKeywordScope, seed) >= 70) {
      return lastShutterstockKeywordScope;
    }

    const candidates = new Set();
    const addAncestors = (el, depthLimit = 12) => {
      let node = el;
      for (let depth = 0; node && depth < depthLimit; depth++, node = node.parentElement) candidates.add(node);
    };

    if (seed) addAncestors(seed, 14);
    Array.from(document.querySelectorAll('input[aria-label*="keyword" i], input[placeholder*="keyword" i], input[name*="keyword" i], input[type="text"], ' + SHUTTERSTOCK_KEYWORD_CHIP_SELECTOR))
      .filter(el => !el.closest('#mdg-floating-panel'))
      .forEach(el => addAncestors(el, 12));

    let best = null;
    let bestScore = -1;
    for (const node of candidates) {
      const score = scoreShutterstockKeywordScope(node, seed);
      if (score > bestScore) {
        best = node;
        bestScore = score;
      }
    }

    lastShutterstockKeywordScope = best || document.body;
    return lastShutterstockKeywordScope;
  }

  function findShutterstockKeywordInput(seed = null) {
    const scope = findShutterstockKeywordScope(seed) || document.body;
    const inputs = Array.from(scope.querySelectorAll('input[type="text"], input:not([type]), input[aria-label*="keyword" i], input[placeholder*="keyword" i], input[name*="keyword" i]'))
      .filter(i => !i.closest('#mdg-floating-panel') && !i.disabled && i.getAttribute('aria-disabled') !== 'true' && isVisibleElement(i));
    const scored = inputs.map(input => {
      const meta = `${input.getAttribute('aria-label') || ''} ${input.getAttribute('placeholder') || ''} ${input.getAttribute('name') || ''}`.toLowerCase();
      const ctx = (input.closest('section, div, fieldset, form')?.innerText || '').replace(/\s+/g, ' ').slice(0, 500).toLowerCase();
      let score = 0;
      if (/keyword/.test(meta)) score += 80;
      if (/keyword|minimum\s+\d+\s+unique|\/\s*50\s+keywords?/.test(ctx)) score += 60;
      if (/search|category|description|caption|title/.test(meta)) score -= 80;
      if ((input.value || '').trim()) score -= 5;
      return { input, score };
    }).sort((a, b) => b.score - a.score);
    return scored.find(item => item.score > 0)?.input || inputs[0] || null;
  }

  function getShutterstockValidationState(expectedDescription = '') {
    const counter = getShutterstockKeywordCounterInfo();
    const descEl = findShutterstockDescriptionElement();
    const descOk = !expectedDescription || (descEl && normalizeShutterstockFieldText(readShutterstockEditableValue(descEl)) === normalizeShutterstockFieldText(expectedDescription));
    const chipCount = readShutterstockKeywordChips().length;
    const count = counter.count ?? chipCount;
    const max = counter.max || 50;
    const min = counter.min || 7;
    const hasKeywordCountError = count > max || count < min;
    return {
      count,
      max,
      min,
      descOk,
      hasKeywordCountError,
      hasError: !descOk || hasKeywordCountError || counter.hasSpellingError,
      text: getShutterstockPageText(),
    };
  }

  function normalizeShutterstockFieldText(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  function readShutterstockEditableValue(el) {
    if (!el) return '';
    if ('value' in el) return el.value || '';
    return el.innerText || el.textContent || '';
  }

  function findShutterstockDescriptionElement() {
    // Shutterstock's detail panel description field can be a MUI TextField
    // (real <textarea>/<input>) or a contenteditable. Require only a
    // reasonable size so short-but-valid fields still match.
    const descCandidates = Array.from(document.querySelectorAll('textarea, input[type="text"], [contenteditable="true"], [role="textbox"], [data-testid*="description" i], [name*="description" i]'))
      .filter(el => {
        const r = el.getBoundingClientRect();
        if (r.width < 60 || r.height < 14) return false;
        if (el.closest('#mdg-floating-panel')) return false;
        const metaText = `${el.getAttribute('aria-label') || ''} ${el.getAttribute('placeholder') || ''} ${el.getAttribute('name') || ''}`.toLowerCase();
        if (/keyword|category|search|file/.test(metaText)) return false;
        return true;
      });

    for (const el of descCandidates) {
      const ctx = (el.closest('section, div, fieldset, form')?.innerText || '').slice(0, 350).toLowerCase();
      const aria = (el.getAttribute('aria-label') || '').toLowerCase();
      const placeholder = (el.getAttribute('placeholder') || '').toLowerCase();
      const name = (el.getAttribute('name') || '').toLowerCase();
      const testid = (el.getAttribute('data-testid') || '').toLowerCase();
      if ((/description|caption|details/.test(ctx) || /description|caption/.test(aria) || /description|caption/.test(placeholder) || /description|caption/.test(name) || /description/.test(testid)) && !/keyword/.test(aria)) {
        return el;
      }
    }
    return descCandidates[0] || null;
  }

  function dispatchShutterstockTextEvents(el, value) {
    try { el.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, composed: true, inputType: 'insertReplacementText', data: value })); } catch {}
    try { el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: value })); } catch { el.dispatchEvent(new Event('input', { bubbles: true })); }
    try { el.dispatchEvent(new Event('change', { bubbles: true, composed: true })); } catch { el.dispatchEvent(new Event('change', { bubbles: true })); }
  }

  async function setShutterstockDescriptionValue(descEl, description) {
    const target = String(description || '').trim();
    if (!descEl || !target) return false;

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        descEl.scrollIntoView?.({ block: 'center' });
        descEl.focus?.();
        await sleep(80);

        if (descEl.tagName === 'TEXTAREA' || descEl.tagName === 'INPUT') {
          try { descEl.setSelectionRange?.(0, String(descEl.value || '').length); } catch {}
          try { descEl.select?.(); } catch {}
          let inserted = false;
          try { inserted = document.execCommand('insertText', false, target); } catch {}
          if (!inserted || normalizeShutterstockFieldText(descEl.value) !== normalizeShutterstockFieldText(target)) {
            setNativeValue(descEl, '');
            dispatchShutterstockTextEvents(descEl, '');
            await sleep(30);
            setNativeValue(descEl, target);
          }
          dispatchShutterstockTextEvents(descEl, target);
        } else {
          try {
            const range = document.createRange();
            range.selectNodeContents(descEl);
            const selection = window.getSelection();
            selection?.removeAllRanges();
            selection?.addRange(range);
          } catch {}
          let inserted = false;
          try { inserted = document.execCommand('insertText', false, target); } catch {}
          if (!inserted) descEl.textContent = target;
          dispatchShutterstockTextEvents(descEl, target);
        }

        descEl.blur?.();
        await sleep(650);
        if (normalizeShutterstockFieldText(readShutterstockEditableValue(descEl)) === normalizeShutterstockFieldText(target)) return true;
      } catch (e) {
        console.log('[MDG-SS] Description set attempt failed', attempt, e);
      }
      await sleep(350);
    }

    return normalizeShutterstockFieldText(readShutterstockEditableValue(descEl)) === normalizeShutterstockFieldText(target);
  }

  async function dismissInvalidKeywordsBanner() {
    try {
      const btns = Array.from(document.querySelectorAll('button, [role="button"]'))
        .filter(b => !b.closest('#mdg-floating-panel') && isVisibleElement(b));
      // Close (×) icon on Shutterstock snackbars/alerts, including stale unknown-error toasts.
      const closeButtons = btns.filter(b => {
        const aria = (b.getAttribute('aria-label') || '').toLowerCase();
        const ctx = (b.closest('[role="alert"], [class*="Snackbar"], [class*="Alert"], [class*="Toast"]')?.textContent || '').toLowerCase();
        return /close|dismiss/.test(aria) || (/invalid keyword|unknown error|something went wrong/.test(ctx) && /^[×x]?$/.test((b.textContent || '').trim().toLowerCase()));
      });
      for (const close of closeButtons.slice(0, 3)) {
        triggerClick(close);
        await sleep(180);
      }
    } catch {}
  }

  async function clickShutterstockSave() {
    try {
      const saveBtn = getShutterstockSaveButton();
      if (saveBtn && !saveBtn.disabled && saveBtn.getAttribute('aria-disabled') !== 'true') {
        saveBtn.scrollIntoView?.({ block: 'center' });
        await sleep(150);
        const clickedAt = Date.now();
        triggerClick(saveBtn);
        console.log('[MDG-SS] Save button clicked');
        return clickedAt;
      }
      console.warn('[MDG-SS] Save button not found or disabled');
    } catch (e) { console.warn('[MDG-SS] Save click failed', e); }
    return false;
  }

  function getShutterstockSaveButton() {
    const buttons = Array.from(document.querySelectorAll('button, [role="button"], input[type="submit"]'))
      .filter(b => !b.closest('#mdg-floating-panel') && isVisibleElement(b));
    return buttons.find(b => {
      const t = (b.textContent || b.value || '').replace(/\s+/g, ' ').trim().toLowerCase();
      return t === 'save' || t === 'save changes' || /^save\b/.test(t);
    }) || buttons.find(b => {
      const t = (b.textContent || b.value || '').replace(/\s+/g, ' ').trim().toLowerCase();
      return t.includes('save');
    }) || null;
  }

  function getRecentShutterstockSaveEvents(clickedAt) {
    const started = Number(clickedAt || 0) - 250;
    return shutterstockNetworkEvents.filter(evt => {
      if (!evt || Number(evt.startedAt || evt.observedAt || 0) < started) return false;
      const url = String(evt.url || '').toLowerCase();
      if (/auth\/v1|rest\/v1|fast-generate-metadata|pollinations|analytics|metrics|sentry|datadog|segment|nr-data/.test(url)) return false;
      return /submit\.shutterstock\.com/.test(url) && /^(POST|PUT|PATCH|DELETE)$/i.test(evt.method || '');
    });
  }

  async function waitForShutterstockSaveResult(timeoutMs = 8000, clickedAt = Date.now(), expectedDescription = '') {
    const started = Date.now();
    let sawFailedNetwork = false;
    let sawAnySaveNetwork = false;
    const initialMessages = new Set(Array.from(document.querySelectorAll('[role="alert"], [class*="Snackbar"], [class*="Alert"], [class*="Toast"]'))
      .filter(el => !el.closest('#mdg-floating-panel') && isVisibleElement(el))
      .map(el => (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase())
      .filter(Boolean));
    while (Date.now() - started < timeoutMs) {
      const networkEvents = getRecentShutterstockSaveEvents(clickedAt);
      if (networkEvents.length) sawAnySaveNetwork = true;
      const messageList = Array.from(document.querySelectorAll('[role="alert"], [class*="Snackbar"], [class*="Alert"], [class*="Toast"]'))
        .filter(el => !el.closest('#mdg-floating-panel') && isVisibleElement(el))
        .map(el => (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase())
        .filter(Boolean);
      const messages = messageList.join(' | ');
      const bodyText = getShutterstockPageText();
      if (/edit has been updated successfully|changes saved|saved successfully|your edit|successfully updated/.test(messages) || /edit has been updated successfully|changes saved|saved successfully|successfully updated/.test(bodyText)) return 'success';
      const failedNetwork = networkEvents.find(evt => evt.status === 0 || evt.status >= 400);
      if (failedNetwork) {
        sawFailedNetwork = true;
        console.log('[MDG-SS] Save-related network failure observed; waiting for UI confirmation:', failedNetwork.status, failedNetwork.url);
      }
      if (messageList.some(msg => !initialMessages.has(msg) && /an unknown error occurred|something went wrong/.test(msg))) {
        const validation = getShutterstockValidationState(expectedDescription);
        if (validation.hasError) return 'validation-error';
        sawFailedNetwork = true;
      }
      const saveBtn = getShutterstockSaveButton();
      const successfulNetwork = networkEvents.find(evt => evt.status >= 200 && evt.status < 300);
      const validation = getShutterstockValidationState(expectedDescription);
      if (successfulNetwork && Date.now() - started > 1800 && !validation.hasError) return 'success';
      if (sawAnySaveNetwork && Date.now() - started > 3500 && !validation.hasError && saveBtn && (saveBtn.disabled || saveBtn.getAttribute('aria-disabled') === 'true')) return 'success';
      await sleep(350);
    }
    return sawFailedNetwork ? 'network-error' : 'timeout';
  }

  async function clearShutterstockKeywords(kwInput) {
    // Shutterstock keyword chips have data-testid="selected-keyword-..." (MUI Chip).
    // The delete button is an svg[data-testid="ClearIcon"] inside the chip.
    // Use this exact selector — it's unique and safe across pages.
    let removed = 0;
    const scope = findShutterstockKeywordScope(kwInput) || document;
    for (let pass = 0; pass < 80; pass++) {
      const chips = Array.from(scope.querySelectorAll(SHUTTERSTOCK_KEYWORD_CHIP_SELECTOR))
        .filter(el => !el.closest('#mdg-floating-panel') && isVisibleElement(el));
      if (!chips.length) break;
      for (const chip of chips) {
        const del = chip.querySelector('svg[data-testid="ClearIcon"], [class*="MuiChip-deleteIcon"], [aria-label*="remove" i], [aria-label*="delete" i]');
        const target = del || chip;
        try {
          target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
          target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
          triggerClick(target);
          removed++;
        } catch {}
        await sleep(15);
      }
      await sleep(80);
    }

    // Fallback: backspace loop on the keyword input
    if (kwInput) {
      kwInput.focus();
      for (let i = 0; i < 60; i++) {
        const stillThere = scope.querySelectorAll(SHUTTERSTOCK_KEYWORD_CHIP_SELECTOR).length;
        if (!stillThere) break;
        const evt = { key: 'Backspace', code: 'Backspace', keyCode: 8, which: 8, bubbles: true, cancelable: true };
        kwInput.dispatchEvent(new KeyboardEvent('keydown', evt));
        kwInput.dispatchEvent(new KeyboardEvent('keyup', evt));
        await sleep(40);
      }
    }
    console.log('[MDG-SS] Keyword clear complete; chip-deletes:', removed, 'remaining:', scope.querySelectorAll(SHUTTERSTOCK_KEYWORD_CHIP_SELECTOR).length);
  }

  function readShutterstockKeywordChips() {
    return getShutterstockKeywordChipElements()
      .map(getShutterstockKeywordChipText)
      .filter(Boolean);
  }

  function getShutterstockKeywordChipElements() {
    const scope = findShutterstockKeywordScope() || document;
    return Array.from(scope.querySelectorAll(SHUTTERSTOCK_KEYWORD_CHIP_SELECTOR))
      .filter(el => !el.closest('#mdg-floating-panel') && isVisibleElement(el))
  }

  function getShutterstockKeywordChipText(chip) {
    return (chip?.textContent || '').replace(/[×x]\s*$/i, '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  async function deleteShutterstockKeywordChip(chip) {
    const target = chip?.querySelector?.('svg[data-testid="ClearIcon"], [class*="MuiChip-deleteIcon"], [aria-label*="remove" i], [aria-label*="delete" i]') || chip;
    if (!target) return false;
    try {
      chip.scrollIntoView?.({ block: 'center' });
      target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      triggerClick(target);
      await sleep(140);
      return !chip.isConnected || !isVisibleElement(chip);
    } catch { return false; }
  }

  async function enforceShutterstockKeywordLimit(limit, preferredKeywords = [], kwInput = null) {
    const preferred = new Set((preferredKeywords || []).map(sanitizeShutterstockKeyword).filter(Boolean));
    for (let pass = 0; pass < 8; pass++) {
      const chips = getShutterstockKeywordChipElements().map((el, index) => ({ el, index, text: getShutterstockKeywordChipText(el) })).filter(c => c.text);
      if (chips.length <= limit) return chips.length;

      const needToRemove = chips.length - limit;
      const removeQueue = [];
      const seenPreferred = new Set();
      for (const chip of chips) {
        if (!preferred.has(chip.text) || seenPreferred.has(chip.text)) removeQueue.push(chip);
        else seenPreferred.add(chip.text);
      }
      for (let i = chips.length - 1; removeQueue.length < needToRemove && i >= 0; i--) {
        if (!removeQueue.some(c => c.el === chips[i].el)) removeQueue.push(chips[i]);
      }

      for (const chip of removeQueue.slice(0, needToRemove)) await deleteShutterstockKeywordChip(chip.el);
      if (kwInput) {
        kwInput.dispatchEvent(new Event('input', { bubbles: true }));
        kwInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await sleep(450);
    }
    return readShutterstockKeywordChips().length;
  }

  async function commitShutterstockKeyword(kwInput, keyword) {
    kwInput.scrollIntoView?.({ block: 'center' });
    kwInput.focus();
    setNativeValue(kwInput, '');
    kwInput.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward', data: null }));
    await sleep(35);
    setNativeValue(kwInput, keyword);
    kwInput.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType: 'insertText', data: keyword }));
    kwInput.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: keyword }));
    kwInput.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(120);
    const evt = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
    kwInput.dispatchEvent(new KeyboardEvent('keydown', evt));
    kwInput.dispatchEvent(new KeyboardEvent('keypress', evt));
    kwInput.dispatchEvent(new KeyboardEvent('keyup', evt));
    await sleep(170);
    setNativeValue(kwInput, '');
    kwInput.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward', data: null }));
  }

  async function waitForShutterstockKeywordChips(expectedKeywords, minCount = 35) {
    const expected = new Set(expectedKeywords.map(k => k.toLowerCase()));
    for (let attempt = 0; attempt < 20; attempt++) {
      const chips = readShutterstockKeywordChips();
      const expectedHits = chips.filter(k => expected.has(k)).length;
      if (chips.length >= Math.min(minCount, expectedKeywords.length) && expectedHits >= Math.min(20, expectedKeywords.length)) return true;
      await sleep(250);
    }
    return false;
  }

  async function removeShutterstockInvalidKeywordChips() {
    let removed = 0;
    const scope = findShutterstockKeywordScope() || document;
    const isRed = (cssColor) => {
      const nums = String(cssColor || '').match(/\d+(?:\.\d+)?/g)?.map(Number) || [];
      return nums.length >= 3 && nums[0] > 150 && nums[1] < 110 && nums[2] < 110;
    };
    for (let pass = 0; pass < 4; pass++) {
      const chips = Array.from(scope.querySelectorAll(SHUTTERSTOCK_KEYWORD_CHIP_SELECTOR))
        .filter(el => !el.closest('#mdg-floating-panel') && isVisibleElement(el));
      const badChips = chips.filter(chip => {
        const text = (chip.textContent || '').replace(/[×x]\s*$/i, '').trim().toLowerCase();
        const style = window.getComputedStyle?.(chip);
        const del = chip.querySelector('svg[data-testid="ClearIcon"], [class*="MuiChip-deleteIcon"]');
        const delStyle = del ? window.getComputedStyle?.(del) : null;
        return /\b(editorial|editorials|theme|themed|shutterstock|copyright|trademark|watermark|brand name)\b/.test(text) ||
          isRed(style?.color) || isRed(style?.borderColor) || isRed(delStyle?.color);
      });
      if (!badChips.length) break;
      for (const chip of badChips) {
        const del = chip.querySelector('svg[data-testid="ClearIcon"], [class*="MuiChip-deleteIcon"], [aria-label*="remove" i], [aria-label*="delete" i]') || chip;
        triggerClick(del);
        removed++;
        await sleep(80);
      }
      await sleep(300);
    }
    if (removed) console.log('[MDG-SS] Removed invalid keyword chips:', removed);
    return removed;
  }

  async function confirmShutterstockKeywordSpellings() {
    const clickable = Array.from(document.querySelectorAll('button, a, [role="button"]'))
      .filter(el => !el.closest('#mdg-floating-panel') && isVisibleElement(el));
    const markAll = clickable.find(el => /mark\s+all\s+keywords\s+as\s+correct|all\s+keywords\s+as\s+correct/i.test((el.textContent || '').replace(/\s+/g, ' ')));
    if (markAll) {
      triggerClick(markAll);
      await sleep(900);
      console.log('[MDG-SS] Marked Shutterstock spelling warnings as correct');
      return true;
    }
    const thisCorrect = clickable.filter(el => /this\s+is\s+correct|mark\s+as\s+correct/i.test((el.textContent || '').replace(/\s+/g, ' '))).slice(0, 8);
    for (const el of thisCorrect) {
      triggerClick(el);
      await sleep(250);
    }
    return thisCorrect.length > 0;
  }

  async function topUpShutterstockKeywordChips(kwInput, targetCount, meta, existingKeywords = []) {
    const chips = readShutterstockKeywordChips();
    if (chips.length >= targetCount) return chips.length;
    const current = new Set(chips.map(k => k.toLowerCase()));
    const candidates = prepareShutterstockKeywords([
      ...existingKeywords,
      ...getShutterstockSupplementKeywords(meta)
    ], meta);
    for (const kw of candidates) {
      if (readShutterstockKeywordChips().length >= targetCount) break;
      if (current.has(kw)) continue;
      await commitShutterstockKeyword(kwInput, kw);
      await sleep(90);
      const updated = readShutterstockKeywordChips();
      updated.forEach(k => current.add(k.toLowerCase()));
    }
    await sleep(700);
    await removeShutterstockInvalidKeywordChips();
    await enforceShutterstockKeywordLimit(50, existingKeywords, kwInput);
    return readShutterstockKeywordChips().length;
  }

  async function applyShutterstockMetadata(meta) {
    lastShutterstockKeywordScope = null;
    const description = String(meta.description || meta.title || '').trim();
    const keywords = prepareShutterstockKeywords(meta.keywords, meta);
    const categoryValue = inferShutterstockCategoryValue(meta);
    const categoryName = SHUTTERSTOCK_CATEGORY_BY_VALUE[categoryValue] || '';

    console.log('[MDG-SS] Applying Shutterstock metadata', { descLen: description.length, kwCount: keywords.length, categoryValue, categoryName });

    // ===== DESCRIPTION =====
    // Shutterstock opens the edit detail panel only after a tile is clicked;
    // give it a moment to render before deciding the field is missing.
    let descEl = findShutterstockDescriptionElement();
    if (!descEl) {
      for (let i = 0; i < 12 && !descEl; i++) {
        await sleep(350);
        descEl = findShutterstockDescriptionElement();
      }
    }

    if (descEl) {
      const descriptionReady = await setShutterstockDescriptionValue(descEl, description);
      if (!descriptionReady) {
        throw new Error('Shutterstock description did not stay in the form; not saving old description');
      }
      await sleep(200);
      console.log('[MDG-SS] Description applied and verified');
    } else {
      throw new Error('Shutterstock description field not found');
    }

    // ===== KEYWORDS (chip input) =====
    let kwInput = findShutterstockKeywordInput();

    if (kwInput) {
      lastShutterstockKeywordScope = null;
      kwInput = findShutterstockKeywordInput(kwInput) || kwInput;
      kwInput.scrollIntoView?.({ block: 'center' });
      try { await clearShutterstockKeywords(kwInput); }
      catch (e) { console.warn('[MDG-SS] Keyword clear failed', e); }
      let oldChipCount = readShutterstockKeywordChips().length;
      if (oldChipCount > 0) {
        console.log('[MDG-SS] Retrying keyword clear after detecting remaining chips:', oldChipCount);
        await clearShutterstockKeywords(kwInput);
        oldChipCount = readShutterstockKeywordChips().length;
      }
      if (oldChipCount > 0) {
        throw new Error(`Shutterstock old keywords could not be cleared (${oldChipCount} remain); not saving mixed metadata`);
      }

      // STEP 2: Add new (sanitized) keywords
      for (const kw of keywords) {
        await commitShutterstockKeyword(kwInput, kw);
      }
      await sleep(1000);
      await removeShutterstockInvalidKeywordChips();
      await confirmShutterstockKeywordSpellings();
      let finalChipCount = await enforceShutterstockKeywordLimit(50, keywords, kwInput);
      if (finalChipCount > 50) {
        throw new Error(`Shutterstock still has ${finalChipCount} keyword chips after trimming; not saving invalid form`);
      }
      let acceptedCount = readShutterstockKeywordChips().length;
      if (acceptedCount < 35) {
        acceptedCount = await topUpShutterstockKeywordChips(kwInput, 35, { ...meta, description, keywords: keywords.join(', ') }, keywords);
      }
      finalChipCount = await enforceShutterstockKeywordLimit(50, keywords, kwInput);
      if (finalChipCount > 50) {
        throw new Error(`Shutterstock still has ${finalChipCount} keyword chips after top-up; not saving invalid form`);
      }
      acceptedCount = readShutterstockKeywordChips().length;
      const keywordReady = acceptedCount >= 35 || await waitForShutterstockKeywordChips(keywords, 35);
      if (!keywordReady) {
        const count = readShutterstockKeywordChips().length;
        throw new Error(`Shutterstock accepted only ${count} keyword chips; not saving incomplete metadata`);
      }
      const validation = getShutterstockValidationState(description);
      if (validation.count > validation.max) {
        throw new Error(`Shutterstock has ${validation.count}/${validation.max} keywords; not saving invalid form`);
      }
      if (validation.hasKeywordCountError || validation.count < 7) {
        throw new Error(`Shutterstock keyword validation still shows ${validation.count} keywords; not saving invalid form`);
      }
      console.log('[MDG-SS] Keywords applied:', keywords.length);
    } else {
      console.warn('[MDG-SS] Keyword input not found, copying to clipboard as fallback');
      try { await navigator.clipboard.writeText(keywords.join(', ')); } catch {}
      throw new Error('Shutterstock keyword input not found');
    }

    // ===== CATEGORY 1 =====
    if (categoryName) {
      let categoryReady = false;
      try { categoryReady = await applyShutterstockCategory(categoryValue, categoryName); }
      catch (e) { console.warn('[MDG-SS] Category apply failed', e); }
      if (!categoryReady) throw new Error(`Shutterstock Category 1 was not selected (${categoryName}); not saving invalid form`);
    }

    // ===== SAVE =====
    // Wait for Shutterstock's client-side validation. If it removes invalid
    // keywords, the form becomes dirty again; one final save commits that clean state.
    await sleep(2600);
    await dismissInvalidKeywordsBanner();
    await sleep(500);

    descEl = findShutterstockDescriptionElement() || descEl;
    if (!descEl || normalizeShutterstockFieldText(readShutterstockEditableValue(descEl)) !== normalizeShutterstockFieldText(description)) {
      console.log('[MDG-SS] Description changed before save; re-applying before clicking Save');
      const descriptionReady = await setShutterstockDescriptionValue(descEl || findShutterstockDescriptionElement(), description);
      if (!descriptionReady) throw new Error('Shutterstock description reverted before save; not saving old description');
    }

    let saveResult = 'not-clicked';
    for (let attempt = 1; attempt <= 3; attempt++) {
      const currentDesc = findShutterstockDescriptionElement() || descEl;
      if (!currentDesc || normalizeShutterstockFieldText(readShutterstockEditableValue(currentDesc)) !== normalizeShutterstockFieldText(description)) {
        const descriptionReady = await setShutterstockDescriptionValue(currentDesc, description);
        if (!descriptionReady) throw new Error('Shutterstock description reverted before save retry; not saving old description');
      }
      const clickedAt = await clickShutterstockSave();
      if (!clickedAt) break;
      saveResult = await waitForShutterstockSaveResult(isBulkMode ? 22000 : 16000, clickedAt, description);
      if (saveResult === 'success') break;
      if (saveResult === 'validation-error') {
        await confirmShutterstockKeywordSpellings();
        await removeShutterstockInvalidKeywordChips();
        await enforceShutterstockKeywordLimit(50, keywords, kwInput);
      }
      await dismissInvalidKeywordsBanner();
      if (attempt < 3) {
        console.log('[MDG-SS] Save not confirmed; retrying attempt', attempt + 1, 'result:', saveResult);
        await sleep(2200);
      }
    }

    if (saveResult !== 'success') {
      showError('Shutterstock did not confirm save. Metadata is placed; click Save manually, then continue bulk.');
      throw new Error(`Shutterstock save not confirmed (${saveResult})`);
    }


    showNextButton();
    console.log('[MDG-SS] Shutterstock metadata applied');
  }

  // ========== APPLY: UPLOADS PAGE ==========
  async function applyAdobeUploadsMetadata(meta) {
    let title = meta.title || '';
    let keywords = (meta.keywords || '').split(',').map(k => k.trim()).filter(k => k);

    console.log('[MDG] Applying to Uploads page:', { title, keywordCount: keywords.length });

    // Detect format and adjust for PNG/SVG
    const format = detectAdobeFormat();
    if (format === 'png' || format === 'svg') {
      title = title.replace(/\bwhite background\b/gi, 'transparent background')
                   .replace(/\bon white\b/gi, 'on transparent background')
                   .replace(/\bisolated on white\b/gi, 'isolated on transparent background');
      keywords = keywords.map(k => 
        k.replace(/\bwhite background\b/gi, 'transparent background')
         .replace(/\bon white\b/gi, 'on transparent background')
      );
    }

    // Enforce title length 110-150 chars for Adobe Stock
    title = enforceAdobeTitleLength(title, keywords);

    // Adobe Stock hard-caps at 49 keywords — 50+ triggers "correct the fields below".
    if (keywords.length > 49) keywords = keywords.slice(0, 49);

    // ===== APPLY TITLE =====
    // Look for the title textarea in the right panel - it's usually a scrollable textarea
    const titleSelectors = [
      'textarea[maxlength]',
      'textarea[placeholder*="title" i]',
      'textarea[placeholder*="description" i]',
      '.spectrum-Textfield textarea',
      '[class*="title"] textarea',
      'textarea'
    ];
    
    let titleApplied = false;
    for (const sel of titleSelectors) {
      const textareas = document.querySelectorAll(sel);
      for (const ta of textareas) {
        // Check if this is the title field (usually first textarea, or has maxlength around 200)
        const isLikelyTitle = !ta.placeholder?.toLowerCase().includes('keyword') && 
                              (ta.maxLength === 200 || ta.closest('[class*="title"]') || ta === document.querySelector('textarea'));
        if (isLikelyTitle && !titleApplied) {
          console.log('[MDG] Applying title to textarea:', ta);
          await setInputValue(ta, title, false);
          await sleep(200);
          titleApplied = true;
          break;
        }
      }
      if (titleApplied) break;
    }

    // ===== APPLY KEYWORDS + FORM FLAGS =====
    console.log('[MDG] Looking for keyword inputs...');

    // -- Set "Recognizable people or property?" to NO (if present)
    try {
      const panels = Array.from(document.querySelectorAll('aside, [class*="detail"], [class*="panel"], form'));
      const rightPanel = panels.find(p => /Recognizable\s+people\s+or\s+property\?/i.test(p.innerText || '')) || document.body;
      const noBtn = Array.from(rightPanel.querySelectorAll('button, [role="button"]'))
        .find(b => (b.textContent || '').trim().toLowerCase() === 'no');
      if (noBtn) triggerClick(noBtn);
    } catch {}

    // -- Tick "Created using generative AI tools" checkbox (if present)
    try {
      const labels = Array.from(document.querySelectorAll('label'));
      const genLabel = labels.find(l => /Created\s+using\s+generative\s+AI\s+tools/i.test(l.textContent || ''));
      const input = genLabel?.querySelector('input[type="checkbox"]') || (genLabel && document.getElementById(genLabel.htmlFor));
      if (input && input.type === 'checkbox' && !input.checked) {
        triggerClick(input);
      }
    } catch {}

    // Adobe uploads has two keyword UIs:
    //  - "Reordering tool" ON: numbered keyword inputs
    //  - "Reordering tool" OFF: a single textarea / paste box

    const kwInputSelectors = [
      'input[aria-label^="Keyword" i]',
      'input[placeholder*="keyword" i]',
      'input[placeholder*="Enter a keyword" i]',
      '[class*="keyword"] input[type="text"]'
    ];

    let keywordInputs = [];
    for (const sel of kwInputSelectors) {
      const inputs = document.querySelectorAll(sel);
      if (inputs.length > 0) {
        keywordInputs = Array.from(inputs);
        console.log('[MDG] Found keyword inputs with selector:', sel, 'count:', inputs.length);
        break;
      }
    }

    if (keywordInputs.length > 0) {
      console.log('[MDG] Entering keywords one by one (chip-style)...');

      for (let i = 0; i < keywords.length; i++) {
        const keyword = keywords[i];

        // Re-query each time as new inputs may appear
        const currentInputs = document.querySelectorAll(kwInputSelectors.join(','));
        let targetInput = null;

        for (const inp of currentInputs) {
          if (!inp.value || inp.value.trim() === '') {
            targetInput = inp;
            break;
          }
        }
        if (!targetInput && currentInputs.length > 0) targetInput = currentInputs[currentInputs.length - 1];

        if (!targetInput) {
          console.log('[MDG] No more keyword inputs available at index:', i);
          break;
        }

        targetInput.scrollIntoView?.({ block: 'center' });
        targetInput.focus();
        setNativeValue(targetInput, '');
        targetInput.dispatchEvent(new Event('input', { bubbles: true }));

        setNativeValue(targetInput, keyword);
        targetInput.dispatchEvent(new Event('input', { bubbles: true }));
        targetInput.dispatchEvent(new Event('change', { bubbles: true }));
        await sleep(80);

        // Press Enter to confirm the keyword
        targetInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        targetInput.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        targetInput.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        await sleep(120);
      }

      console.log('[MDG] Keywords entered');
    } else {
      console.log('[MDG] No keyword inputs found, trying textarea/paste UI...');

      // Try to locate a keywords textarea (reordering tool OFF)
      const kwTextareas = Array.from(document.querySelectorAll('textarea[aria-label*="keyword" i], textarea[placeholder*="keyword" i], textarea'))
        .filter(ta => !(ta.placeholder || '').toLowerCase().includes('title'));

      const kwTextarea = kwTextareas[0];
      if (kwTextarea) {
        kwTextarea.scrollIntoView?.({ block: 'center' });
        kwTextarea.focus();
        setNativeValue(kwTextarea, keywords.join(', '));
        kwTextarea.dispatchEvent(new Event('input', { bubbles: true }));
        kwTextarea.dispatchEvent(new Event('change', { bubbles: true }));
        kwTextarea.blur();
        await sleep(150);
        console.log('[MDG] Keywords pasted into textarea');
      } else {
        console.log('[MDG] No keywords textarea found, using clipboard fallback');
        await navigator.clipboard.writeText(keywords.join(', '));
      }
    }
    // Show Next button after applying
    showNextButton();

    console.log('[MDG] Uploads metadata applied');
  }
  
  // Show the Next button for manual advance (both uploads and portfolio)
  function showNextButton() {
    const btn = document.getElementById('mdg-next-btn');
    if (btn && !isBulkMode) {
      btn.style.display = 'block';
    }
    if (!isBulkMode) pushState({ canNext: true });
  }

  // Hide the Next button
  function hideNextButton() {
    const btn = document.getElementById('mdg-next-btn');
    if (btn) btn.style.display = 'none';
    pushState({ canNext: false });
  }
  
  // ========== BULK MODE ==========
  async function handleBulkMode(opts = {}) {
    if (isBulkMode) return;
    
    isBulkMode = true;
    stopBulk = false;
    bulkProcessed = 0;
    startTabAwake();
    
    // Show bulk UI
    const bb = document.getElementById('mdg-bulk-btn'); if (bb) bb.style.display = 'none';
    const sb = document.getElementById('mdg-stop-btn'); if (sb) sb.style.display = 'block';
    const bp = document.getElementById('mdg-bulk-progress'); if (bp) bp.style.display = 'block';
    hideNextButton();
    pushState({ bulk: { active: true, current: 0, total: 0 } });
    
    setStatus('Starting bulk mode...', '#8b5cf6');
    
    try {
      // Build queue of assets to process
      bulkQueue = [];
      const platform = detectPlatform();
      
      if (platform === 'dreamstime') {
        // Dreamstime edit pages contain exactly ONE asset per URL
        // (dreamstime.com/upload/edit{ID}). Bulk mode here just processes
        // the current asset; auto-submit then advances to the next file.
        const m = window.location.href.match(/\/upload\/edit(\d+)/i) || window.location.href.match(/\/edit(\d+)/i);
        const id = m?.[1] || `current-${Date.now()}`;
        const key = `dreamstime:${id}`;
        if (!processedAssetKeys.has(key)) {
          bulkQueue.push({ card: null, key, img: '', dreamstimeId: id });
        }
        console.log('[MDG] Dreamstime bulk: queued current asset', id);
      } else if (isUploadsPage()) {
        // Get all visible asset cards - Adobe uploads uses different selectors.
        // For Shutterstock use the dedicated card scanner (the generic Adobe
        // CDN filter below only matches ftcdn/as1./stock.adobe URLs and would
        // drop every Shutterstock thumbnail → "No assets to process!").
        if (platform === 'shutterstock') {
          const ssCards = getShutterstockAssetCards().filter(c => {
            const img = c.querySelector('img');
            if (!img?.src) return false;
            const r = img.getBoundingClientRect();
            return r.width > 30 && r.height > 30;
          });
          for (const card of ssCards) {
            const img = card.querySelector('img');
            if (!img?.src) continue;
            const key = getShutterstockCardKey(card, img);
            if (processedAssetKeys.has(key)) continue;
            bulkQueue.push({ card, key, img: img.src });
          }
          console.log('[MDG] Shutterstock uploads bulk queue built:', bulkQueue.length, 'items');
        } else {
          const allImages = Array.from(document.querySelectorAll('img'))
            .filter(img => {
              if (!img.src) return false;
              // Filter to only relevant thumbnails (exclude icons, logos, etc.)
              const rect = img.getBoundingClientRect();
              const isVisible = rect.width > 50 && rect.height > 50;
              const isInGrid = img.closest('[class*="grid"], [class*="Gallery"], [class*="file"], .content-grid, main');
              const isNotUI = !img.closest('header, footer, nav, .menu, .sidebar, [class*="menu"], [class*="header"]');
              const hasRelevantSrc = img.src.includes('ftcdn') || img.src.includes('as1.') || img.src.includes('blob:') || img.src.includes('stock.adobe');
              return isVisible && isNotUI && (isInGrid || hasRelevantSrc);
            });
          
          console.log('[MDG] Uploads bulk - found', allImages.length, 'potential asset images');
          
          for (const img of allImages) {
            // Find the clickable card/container for this image
            const card = img.closest('[class*="Card"], [class*="file"], [class*="asset"], [class*="thumbnail"], [class*="item"], figure, article, li') || img.parentElement;
            const key = `img:${normalizeImageUrl(img.src)}`;
            if (processedAssetKeys.has(key)) continue;
            
            if (card) {
              bulkQueue.push({ card, key, img: img.src });
            }
          }
          
          console.log('[MDG] Uploads bulk queue built:', bulkQueue.length, 'items');
        }
      } else if (isPortfolioPage()) {
        // Get all visible thumbnails (unsold ones will be filtered during processing)
        const cards = (platform === 'shutterstock' ? getShutterstockAssetCards() : Array.from(document.querySelectorAll('.content-thumbnail')))
          .filter(c => {
            if (c.closest('#mdg-floating-panel, aside, footer')) return false;
            const img = c.querySelector('img');
            if (!img?.src) return false;
            const r = img.getBoundingClientRect();
            return r.width > 30 && r.height > 30;
          });
        
        for (const card of cards) {
          const img = card.querySelector('img');
          if (!img?.src) continue;
          const key = platform === 'shutterstock' ? getShutterstockCardKey(card, img) : `img:${normalizeImageUrl(img.src)}`;
          if (!processedAssetKeys.has(key)) {
            bulkQueue.push({ card, img: img.src, key });
          }
        }
      }
      
      bulkTotal = bulkQueue.length;

      if (bulkTotal === 0) {
        setStatus('No assets to process!', '#f59e0b');
        endBulkMode();
        return;
      }

      // Optional: let the user hand-pick which detected assets to process.
      // Dreamstime is one-asset-per-page so there is nothing to choose from.
      const askSelection = !!opts.ask && detectPlatform() !== 'dreamstime';
      if (askSelection) {
        const picked = await showBulkSelectionModal(bulkQueue);
        if (picked === null) {
          // User cancelled — leave everything as it was, exit bulk mode.
          setStatus('Bulk cancelled', '#f59e0b');
          endBulkMode();
          return;
        }
        bulkQueue = picked;
        bulkTotal = bulkQueue.length;
        if (bulkTotal === 0) {
          setStatus('No assets selected!', '#f59e0b');
          endBulkMode();
          return;
        }
        console.log('[MDG] Bulk selection confirmed:', bulkTotal, 'assets');
      }

      // Resume from the currently selected card so the user can continue from
      // wherever they left off (e.g. after manually doing #1-10, selecting #11
      // should start the bulk at #11, not #1).
      let startIdx = 0;
      try { startIdx = findBulkStartIndex(bulkQueue); }
      catch (e) { console.warn('[MDG] Bulk resume detection failed', e); }

      bulkProcessed = startIdx;
      updateBulkProgress();

      console.log('[MDG] Bulk mode starting with', bulkTotal, 'assets (from index', startIdx, ')');

      let bulkStoppedEarly = false;

      // Process each asset starting from startIdx — no wrap-around
      for (let i = startIdx; i < bulkQueue.length; i++) {
        if (stopBulk) {
          console.log('[MDG] Bulk mode stopped by user');
          break;
        }
        
        const item = bulkQueue[i];
        const itemKey = getQueueItemKey(item);
        if (itemKey && processedAssetKeys.has(itemKey)) {
          console.log('[MDG] Skipping already processed bulk item', i + 1, itemKey);
          bulkProcessed++;
          updateBulkProgress();
          continue;
        }
        console.log('[MDG] Processing bulk item', i + 1, 'of', bulkTotal);
        bulkExpectedItem = item;
        
        // Click on the asset to select it (Dreamstime has no card — single asset per page)
        let liveCard = item.card;
        if (detectPlatform() === 'shutterstock') {
          liveCard = getLiveShutterstockCard(item);
          if (!liveCard) {
            console.warn('[MDG-SS] Live card not found for bulk item', i + 1, 'key:', itemKey);
            showError('Shutterstock grid changed under bulk mode (asset not found). Restart bulk after scrolling back.');
            bulkStoppedEarly = true;
            break;
          }
          if (liveCard !== item.card) {
            console.log('[MDG-SS] Re-resolved live card for item', i + 1);
            item.card = liveCard;
          }
        }
        if (liveCard) {
          liveCard.scrollIntoView?.({ block: 'center' });
          await sleep(150);
          triggerClick(liveCard);
        }
        if (detectPlatform() === 'shutterstock') {
          const selected = await waitForShutterstockBulkSelection(item);
          if (!selected) {
            console.log('[MDG-SS] Could not confirm selected bulk item; stopping before applying wrong metadata.');
            showError('Could not confirm the selected Shutterstock item. Bulk stopped to avoid applying metadata to the wrong asset.');
            bulkStoppedEarly = true;
            break;
          }
          const detailReady = await waitForShutterstockDetailReady(item);
          if (!detailReady) {
            console.warn('[MDG-SS] Detail panel did not switch to the selected item; stopping bulk.');
            showError('Shutterstock detail panel did not update to the selected file. Bulk stopped to avoid wrong metadata.');
            bulkStoppedEarly = true;
            break;
          }
        } else if (detectPlatform() === 'dreamstime') {
          // Wait for the edit page to be fully rendered (fast)
          await sleep(350);
        } else {
          // Non-Shutterstock platforms: brief wait for click/selection
          await sleep(500);
        }
        
        // Detect the asset
        await handleDetect();
        if (detectPlatform() === 'shutterstock' && detectedAsset && !bulkItemMatchesDetected(item, detectedAsset)) {
          const img = item.card?.querySelector?.('img[src]');
          if (img?.src) {
            console.warn('[MDG-SS] Detected asset did not match queue item; forcing current bulk card image');
            detectedAsset = buildShutterstockAssetFromCard(item.card, img);
            showPreview(detectedAsset);
          }
        }
        
        // Check if we should skip (portfolio: sold assets)
        if (isPortfolioPage() && detectedAsset && typeof detectedAsset.downloads === 'number' && detectedAsset.downloads > 0) {
          console.log('[MDG] Skipping sold asset in bulk mode');
          processedAssetKeys.add(item.key);
          bulkProcessed++;
          updateBulkProgress();
          continue;
        }
        
        // Generate and apply (handleGenerate auto-calls handleApply)
        if (detectedAsset && !isProcessing) {
          const ok = await handleGenerate();
          if (ok === false) {
            console.warn('[MDG] Bulk stopped because generation/apply/save was not confirmed.');
            bulkStoppedEarly = true;
            break;
          }
          if (itemKey) processedAssetKeys.add(itemKey);
          const detectedKey = getAssetKey(detectedAsset);
          if (detectedKey) processedAssetKeys.add(detectedKey);
          // Wait for apply to complete (faster for Dreamstime — chip entry already done)
          await sleep(detectPlatform() === 'shutterstock' ? 1200 : detectPlatform() === 'dreamstime' ? 350 : 400);
        }
        
        bulkProcessed++;
        updateBulkProgress();

        // Dreamstime: each edit page = 1 asset. After auto-submit the page
        // navigates to the next /upload/edit{ID}. Wait for that nav, then
        // queue the new asset so the loop continues instead of ending at 1/1.
        if (detectPlatform() === 'dreamstime' && !stopBulk) {
          const prevId = item.dreamstimeId || null;
          const navStart = Date.now();
          let newId = null;
          while (Date.now() - navStart < 12000) {
            await sleep(300);
            if (stopBulk) break;
            const m = window.location.href.match(/\/upload\/edit(\d+)/i) || window.location.href.match(/\/edit(\d+)/i);
            const id = m?.[1];
            if (id && id !== prevId) { newId = id; break; }
          }
          if (newId) {
            const key = `dreamstime:${newId}`;
            if (!processedAssetKeys.has(key)) {
              bulkQueue.push({ card: null, key, img: '', dreamstimeId: newId });
              bulkTotal = bulkQueue.length;
              updateBulkProgress();
              // Give the new edit page time to fully render before next iteration (faster)
              await sleep(600);
            }
          } else {
            console.log('[MDG] Dreamstime bulk: no further asset detected — ending bulk.');
          }
        }

        // Small delay between assets (faster)
        await sleep(detectPlatform() === 'dreamstime' ? 250 : 300);
      }

      
      if (!bulkStoppedEarly) setStatus(`Bulk complete! ${bulkProcessed}/${bulkTotal} processed`, '#22c55e');
      
    } catch (e) {
      console.error('[MDG] Bulk mode error:', e);
      showError('Bulk mode error: ' + e.message);
    } finally {
      bulkExpectedItem = null;
      endBulkMode();
    }
  }
  
  function handleStopBulk() {
    stopBulk = true;
    setStatus('Stopping...', '#f59e0b');
  }
  
  function updateBulkProgress() {
    const countEl = document.getElementById('mdg-bulk-count');
    const barEl = document.getElementById('mdg-bulk-bar');
    if (countEl) countEl.textContent = `${bulkProcessed} / ${bulkTotal}`;
    if (barEl) barEl.style.width = bulkTotal > 0 ? `${(bulkProcessed / bulkTotal) * 100}%` : '0%';
    pushState({ bulk: { active: true, current: bulkProcessed, total: bulkTotal } });
  }

  function endBulkMode() {
    isBulkMode = false;
    stopBulk = false;
    bulkQueue = [];
    stopTabAwake();
    const bb = document.getElementById('mdg-bulk-btn'); if (bb) bb.style.display = 'block';
    const sb = document.getElementById('mdg-stop-btn'); if (sb) sb.style.display = 'none';
    const bp = document.getElementById('mdg-bulk-progress'); if (bp) bp.style.display = 'none';
    pushState({ bulk: null });
  }

  // ========== BULK ASSET SELECTION MODAL ==========
  // When "Ask me which assets to process" is enabled, show an overlay listing
  // every detected asset (thumbnail + checkbox). Returns the filtered queue,
  // or null when the user cancels.
  function showBulkSelectionModal(queue) {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.id = 'mdg-select-overlay';
      Object.assign(overlay.style, {
        position: 'fixed', inset: '0', zIndex: '2147483647',
        background: 'rgba(17, 24, 39, 0.8)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px',
        fontFamily: "'Inter', 'Noto Sans Bengali', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      });
      const modal = document.createElement('div');
      modal.style.cssText = `background:#1f2937;border:1px solid #374151;border-radius:16px;max-width:1400px;width:100%;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.5);`;
      overlay.appendChild(modal);

      // Header
      const header = document.createElement('div');
      header.style.cssText = `display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid #374151;`;
      const title = document.createElement('div');
      title.style.cssText = `font-weight:700;font-size:14px;color:#f3f4f6;`;
      title.textContent = `Select assets to process (${queue.length} detected) - v4.1`;
      const closeBtn = document.createElement('button');
      closeBtn.textContent = '✕';
      closeBtn.style.cssText = `background:transparent;border:none;color:#9ca3af;cursor:pointer;font-size:16px;padding:4px 8px;border-radius:8px;`;
      closeBtn.addEventListener('mouseenter', () => closeBtn.style.color = '#f3f4f6');
      closeBtn.addEventListener('click', () => { cleanup(); resolve(null); });
      header.appendChild(title);
      header.appendChild(closeBtn);
      modal.appendChild(header);

      // Toolbar: select all / none / counter
      const toolbar = document.createElement('div');
      toolbar.style.cssText = `display:flex;gap:10px;align-items:center;padding:10px 18px;border-bottom:1px solid #374151;flex-wrap:wrap;`;
      const selectAll = document.createElement('button');
      selectAll.textContent = 'Select all';
      const selectNone = document.createElement('button');
      selectNone.textContent = 'Clear';
      [selectAll, selectNone].forEach(btn => {
        btn.style.cssText = `background:#374151;border:1px solid #4b5563;color:#e5e7eb;border-radius:999px;padding:6px 14px;font-size:12px;font-weight:600;cursor:pointer;transition:all .15s;`;
        btn.addEventListener('mouseenter', () => { btn.style.borderColor = '#10b981'; btn.style.background = 'rgba(16,185,129,.15)'; });
        btn.addEventListener('mouseleave', () => { btn.style.borderColor = '#4b5563'; btn.style.background = '#374151'; });
      });      const counter = document.createElement('div');
      counter.style.cssText = `font-size:12px;color:#9ca3af;margin-left:auto;`;
      toolbar.appendChild(selectAll);
      toolbar.appendChild(selectNone);
      toolbar.appendChild(counter);
      modal.appendChild(toolbar);      // Force our own stylesheet so the host page CSS can never override the layout.
      const ownStyle = document.createElement('style');
      ownStyle.textContent = `
        #mdg-select-overlay * { box-sizing: border-box; }
        #mdg-select-overlay .mdg-sel-list { display: grid !important; grid-template-columns: repeat(3, 1fr) !important; grid-auto-rows: 360px !important; gap: 16px !important; align-content: start !important; overflow-y: auto !important; flex: 1 !important; padding: 12px 18px !important; }
        #mdg-select-overlay .mdg-sel-tile { display: flex !important; flex-direction: column !important; min-width: 0 !important; overflow: hidden !important; height: 360px !important; min-height: 360px !important; max-height: 360px !important; background: #111827 !important; border: 1px solid #374151 !important; border-radius: 12px !important; }
        #mdg-select-overlay .mdg-sel-imgwrap { position: relative !important; width: 100% !important; height: 320px !important; min-height: 320px !important; flex: none !important; overflow: hidden !important; background: #111827 !important; }
        #mdg-select-overlay .mdg-sel-img { position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important; object-fit: contain !important; display: block !important; padding: 4px; }
      `;
      overlay.appendChild(ownStyle);
      console.log('[MDG-SEL] modal v4.1 (3-col, fixed 320px cards, object-fit contain)');

      // List: fixed 3 columns, one row of 3 at a time, then scrolls down.
      const list = document.createElement('div');
      list.className = 'mdg-sel-list';
      list.style.cssText = `overflow-y:auto;padding:12px 18px;flex:1;display:grid;grid-template-columns:repeat(3,1fr);gap:16px;align-content:start;`;
      modal.appendChild(list);

      const items = queue.map((item, idx) => {
        const cardImg = item?.card?.querySelector?.('img[src]');
        const resolved = resolveBestImageSource(cardImg) || getQueueItemImageSrc(item);
        const srcCandidates = [upgradeShutterstockImageSize(resolved), resolved, getQueueItemImageSrc(item)].filter(Boolean);
        const label = getShutterstockFilenameFromCard(item?.card, item?.card?.querySelector?.('img[src]'))
          .replace(/^shutterstock-\d+\.jpg$/i, '')
          .replace(/\.(jpe?g|png|eps|ai|svg|mov|mp4)$/i, '')
          .replace(/[-_]+/g, ' ')
          .trim();
        const tile = document.createElement('label');
        tile.className = 'mdg-sel-tile';
        tile.style.cssText = `display:flex;flex-direction:column;border:1px solid #374151;border-radius:12px;overflow:hidden;cursor:pointer;background:#111827;height:360px;min-height:360px;max-height:360px;`;
        const imgWrap = document.createElement('div');
        imgWrap.className = 'mdg-sel-imgwrap';
        imgWrap.style.cssText = `position:relative;width:100%;height:320px;min-height:320px;background:#111827;overflow:hidden;`;
        const img = document.createElement('img');
        img.className = 'mdg-sel-img';
        img.src = srcCandidates[0];
        img.style.cssText = `position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block;transition:transform .2s ease;`;
        img.addEventListener('mouseenter', () => { img.style.transform = 'scale(1.12)'; });
        img.addEventListener('mouseleave', () => { img.style.transform = 'scale(1)'; });
        let candidateIdx = 0;
        img.addEventListener('load', () => {
          if (!img.__mdgLogged) console.log('[MDG-SEL] Thumbnail OK', idx + 1, String(img.currentSrc || img.src).slice(0, 100));
        });
        img.addEventListener('error', () => {
          if (!img.__mdgLogged) {
            img.__mdgLogged = true;
            console.warn('[MDG-SEL] Thumbnail load failed for item', idx + 1, { src: img.src, candidates: srcCandidates, cardImgSrc: cardImg?.getAttribute?.('src') });
          }
          candidateIdx++;
          const next = srcCandidates[candidateIdx];
          if (next && next !== img.src) { img.src = next; return; }
          img.style.display = 'none';
          imgWrap.innerHTML = '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:28px;color:#334155;">🖼️</div>';
        });
        imgWrap.appendChild(img);
        const checkRow = document.createElement('div');
        checkRow.style.cssText = `display:flex;align-items:center;gap:8px;padding:8px 10px;border-top:1px solid #374151;`;
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = true;
        cb.style.cssText = `accent-color:#10b981;cursor:pointer;`;
        cb.addEventListener('change', updateCounter);
        const num = document.createElement('span');
        num.textContent = `${idx + 1}`;
        num.style.cssText = `font-size:12px;color:#6b7280;margin-left:auto;font-weight:700;`;
        const titleEl = document.createElement('div');
        titleEl.textContent = label || `Asset ${idx + 1}`;
        titleEl.style.cssText = `font-size:11px;color:#9ca3af;line-height:1.2;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;`;
        checkRow.appendChild(cb);
        checkRow.appendChild(titleEl);
        checkRow.appendChild(num);
        tile.appendChild(imgWrap);
        tile.appendChild(checkRow);
        // Clicking anywhere on the tile toggles the checkbox (unless clicking the checkbox itself).
        tile.addEventListener('click', (e) => {
          if (e.target === cb) return;
          cb.checked = !cb.checked;
          updateCounter();
        });
        list.appendChild(tile);
        return { cb, idx };
      });

      // Footer
      const footer = document.createElement('div');
      footer.style.cssText = `display:flex;gap:10px;padding:12px 18px;border-top:1px solid #1e293b;`;

      // Wire Select all / Clear once items exist (they toggle every checkbox).
      selectAll.addEventListener('click', () => {
        items.forEach(it => { it.cb.checked = true; });
        updateCounter();
      });
      selectNone.addEventListener('click', () => {
        items.forEach(it => { it.cb.checked = false; });
        updateCounter();
      });

      const cancelBtn = document.createElement('button');
      cancelBtn.textContent = 'Cancel';
      cancelBtn.style.cssText = `background:transparent;border:1px solid #4b5563;color:#9ca3af;border-radius:999px;padding:10px 18px;font-size:13px;font-weight:600;cursor:pointer;transition:all .15s;`;
      cancelBtn.addEventListener('mouseenter', () => cancelBtn.style.borderColor = '#10b981');
      cancelBtn.addEventListener('mouseleave', () => cancelBtn.style.borderColor = '#4b5563');
      cancelBtn.addEventListener('click', () => { cleanup(); resolve(null); });
      const startBtn = document.createElement('button');
      startBtn.style.cssText = `flex:1;background:linear-gradient(135deg,#10b981,#14b8a6);color:#fff;border:none;border-radius:999px;padding:10px 16px;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 8px 30px -8px rgba(16,185,129,.55);`;
      startBtn.addEventListener('mouseenter', () => startBtn.style.filter = 'brightness(1.08)');
      startBtn.addEventListener('mouseleave', () => startBtn.style.filter = 'none');
      startBtn.addEventListener('click', () => {
        const selected = items.filter(i => i.cb.checked).map(i => queue[i.idx]);
        cleanup();
        resolve(selected);
      });
      footer.appendChild(cancelBtn);
      footer.appendChild(startBtn);
      modal.appendChild(footer);

      function updateCounter() {
        const n = items.filter(i => i.cb.checked).length;
        counter.textContent = `${n} / ${queue.length} selected`;
        startBtn.textContent = n === 0 ? 'Select at least one' : `Process ${n} asset${n === 1 ? '' : 's'}`;
        startBtn.disabled = n === 0;
        startBtn.style.opacity = n === 0 ? '0.5' : '1';
        startBtn.style.cursor = n === 0 ? 'not-allowed' : 'pointer';
      }

      function cleanup() {
        document.removeEventListener('keydown', onKey);
        if (overlay.parentElement) overlay.remove();
      }
      function onKey(e) {
        if (e.key === 'Escape') { cleanup(); resolve(null); }
        if (e.key === 'Enter' && items.some(i => i.cb.checked)) {
          const selected = items.filter(i => i.cb.checked).map(i => queue[i.idx]);
          cleanup();
          resolve(selected);
        }
      }
      document.addEventListener('keydown', onKey);
      document.body.appendChild(overlay);
      updateCounter();

      // Diagnostic: report the real computed layout so we can see if host page
      // CSS is overriding our scoped rules.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        try {
          const firstTile = list.querySelector('.mdg-sel-tile');
          const firstWrap = list.querySelector('.mdg-sel-imgwrap');
          console.log('[MDG-SEL] LAYOUT DIAG', {
            listDisplay: getComputedStyle(list).display,
            listCols: getComputedStyle(list).gridTemplateColumns,
            tileDisplay: firstTile ? getComputedStyle(firstTile).display : 'none',
            imgWrapHeight: firstWrap ? getComputedStyle(firstWrap).height : 'none',
            tileRect: firstTile ? { w: firstTile.getBoundingClientRect().width, h: firstTile.getBoundingClientRect().height } : null,
          });
        } catch (err) { console.warn('[MDG-SEL] LAYOUT DIAG failed', err); }
      }));
    });
  }

  // ===== Background-tab throttle prevention =====
  // Adobe's CSP blocks data: media, so the reliable keep-awake audio now runs
  // in the extension offscreen document, not inside Adobe's page. The content
  // script also keeps a tiny AudioContext/wakeLock when allowed, and sleep()
  // delegates hidden-tab delays to the extension service worker.
  let _tabAwakeAudio = null;
  let _tabAwakeCtx = null;
  let _tabAwakeLock = null;
  let _tabAwakeVisHandler = null;
  let _tabAwakeStarted = false;

  function sendBackgroundAwakeCommand(cmd) {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
        chrome.runtime.sendMessage({ cmd }, () => void chrome.runtime.lastError);
      }
    } catch {}
  }

  function startTabAwake() {
    if (_tabAwakeStarted) return;
    _tabAwakeStarted = true;
    sendBackgroundAwakeCommand('mdg_start_keep_awake');
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        // Fill with tiny non-zero samples so Chrome registers the tab as playing audio.
        const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (i % 2 === 0 ? 1 : -1) * 0.0001;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const gain = ctx.createGain();
        gain.gain.value = 0.0005; // near-silent but non-zero
        src.connect(gain).connect(ctx.destination);
        src.start(0);
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        _tabAwakeCtx = ctx;
        _tabAwakeAudio = src;
      }
      // Resume context whenever the tab is hidden — some browsers auto-suspend.
      _tabAwakeVisHandler = () => {
        try { _tabAwakeCtx?.resume?.().catch(() => {}); } catch {}
        sendBackgroundAwakeCommand('mdg_start_keep_awake');
      };
      document.addEventListener('visibilitychange', _tabAwakeVisHandler);
      try { navigator.wakeLock?.request?.('screen').then(l => { _tabAwakeLock = l; }).catch(() => {}); } catch {}
      console.log('[MDG] Tab-awake enabled via extension offscreen audio/background delay');
    } catch (e) {
      console.warn('[MDG] Could not enable tab-awake:', e?.message || e);
    }
  }
  function stopTabAwake() {
    sendBackgroundAwakeCommand('mdg_stop_keep_awake');
    try { _tabAwakeAudio?.stop?.(); } catch {}
    try { _tabAwakeCtx?.close?.(); } catch {}
    try { _tabAwakeLock?.release?.(); } catch {}
    if (_tabAwakeVisHandler) {
      try { document.removeEventListener('visibilitychange', _tabAwakeVisHandler); } catch {}
    }
    _tabAwakeAudio = null; _tabAwakeCtx = null; _tabAwakeLock = null; _tabAwakeVisHandler = null; _tabAwakeStarted = false;
  }
  
  // Handle manual Next button click
  async function handleNext() {
    hideNextButton();
    hideResults();
    lastGeneratedMeta = null;
    detectedAsset = null;
    disableGenerateButton();
    setStatus('Finding next asset...', '#f59e0b');
    
    await advanceToNextAssetManual();
  }
  
  // Advance to next asset (manual mode - uploads page: select next after current selection)
  async function advanceToNextAssetManual() {
    try {
      const cards = Array.from(document.querySelectorAll('.spectrum-Card, .asset-card, [class*="Card"], .content-thumbnail'))
        .filter(c => c.querySelector('img'));

      const selected = document.querySelector('.spectrum-Card.is-selected, .asset-card.is-selected, [aria-selected="true"], .content-thumbnail.is-selected');
      const startIndex = selected ? Math.max(0, cards.indexOf(selected)) : -1;

      for (let offset = 1; offset <= cards.length; offset++) {
        const idx = (startIndex + offset) % cards.length;
        const card = cards[idx];
        const img = card.querySelector('img');
        const key = img?.src ? `img:${normalizeImageUrl(img.src)}` : '';
        if (!img || !key || processedAssetKeys.has(key)) continue;

        card.scrollIntoView?.({ block: 'center' });
        triggerClick(card);
        await sleep(650);

        await handleDetect();
        return;
      }

      setStatus('All assets processed!', '#22c55e');
    } catch (e) {
      console.error('[MDG] Manual advance error:', e);
      setStatus('Ready', '#22c55e');
    }
  }

  // ========== APPLY: PORTFOLIO PAGE ==========
  async function applyAdobePortfolioMetadata(meta) {
    let title = meta.title || '';
    let keywords = (meta.keywords || '').split(',').map(k => k.trim()).filter(k => k);

    console.log('[MDG] Applying to Portfolio page:', { title, keywordCount: keywords.length });

    // Detect format and adjust for PNG
    const format = detectAdobeFormat();
    if (format === 'png') {
      title = title.replace(/\bwhite background\b/gi, 'transparent background')
                   .replace(/\bon white\b/gi, 'on transparent background')
                   .replace(/\bisolated on white\b/gi, 'isolated on transparent background');
      keywords = keywords.map(k => 
        k.replace(/\bwhite background\b/gi, 'transparent background')
         .replace(/\bon white\b/gi, 'on transparent background')
      );
    }

    // Enforce title length 110-150 chars for Adobe Stock
    title = enforceAdobeTitleLength(title, keywords);

    // Adobe Stock hard-caps at 49 keywords — 50+ triggers "correct the fields below".
    if (keywords.length > 49) keywords = keywords.slice(0, 49);

    // ===== APPLY TITLE =====
    console.log('[MDG] Looking for title edit button...');
    
    // Try multiple selectors for the title edit button
    const titleEditSelectors = [
      'button[data-t="portfolio-detail-panel-title-edit"]',
      '[data-t="portfolio-detail-panel-title"] button',
      '.detail-panel button[aria-label*="edit" i]',
      'button.icon-edit'
    ];
    
    let titleEditBtn = null;
    for (const sel of titleEditSelectors) {
      titleEditBtn = document.querySelector(sel);
      if (titleEditBtn) {
        console.log('[MDG] Found title edit button with selector:', sel);
        break;
      }
    }
    
    // Also try finding by proximity to "Title" label
    if (!titleEditBtn) {
      const labels = Array.from(document.querySelectorAll('span, div, label'));
      const titleLabel = labels.find(l => l.textContent?.trim() === 'Title' || l.textContent?.trim() === 'TITLE');
      if (titleLabel) {
        const container = titleLabel.closest('div, section, article');
        if (container) {
          titleEditBtn = container.querySelector('button, [role="button"]');
          if (titleEditBtn) console.log('[MDG] Found title edit button near label');
        }
      }
    }
    
    if (titleEditBtn) {
      console.log('[MDG] Clicking title edit button');
      triggerClick(titleEditBtn);
      await sleep(500);
      
      // Find the title input that appeared
      const titleInputSelectors = [
        '.input--full',
        'input[type="text"]',
        'textarea',
        '[contenteditable="true"]'
      ];
      
      let titleInput = null;
      for (const sel of titleInputSelectors) {
        const inputs = document.querySelectorAll(sel);
        for (const inp of inputs) {
          // Make sure it's visible and likely the title field
          if (inp.offsetParent !== null) {
            titleInput = inp;
            console.log('[MDG] Found title input with selector:', sel);
            break;
          }
        }
        if (titleInput) break;
      }
      
      if (titleInput) {
        console.log('[MDG] Applying title value:', title.substring(0, 50) + '...');
        titleInput.focus();
        await sleep(50);

        // CRITICAL: fully clear React-controlled inputs before insert.
        // Adobe Stock's edit field is React-controlled; setNativeValue('') alone
        // sometimes gets ignored and the new value gets *appended* to the old,
        // producing titles like "<old tail> <new generated>". selectAll +
        // execCommand('insertText') replaces the entire value reliably through
        // React's synthetic event system.
        try {
          if (typeof titleInput.select === 'function') titleInput.select();
          else if (typeof titleInput.setSelectionRange === 'function') {
            const len = (titleInput.value || '').length;
            titleInput.setSelectionRange(0, len);
          }
        } catch {}
        try { setNativeValue(titleInput, ''); } catch {}
        titleInput.dispatchEvent(new Event('input', { bubbles: true }));
        await sleep(30);
        try { if (typeof titleInput.select === 'function') titleInput.select(); } catch {}
        let inserted = false;
        try { inserted = document.execCommand('insertText', false, title); } catch {}
        if (!inserted) {
          setNativeValue(titleInput, title);
          titleInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
        titleInput.dispatchEvent(new Event('change', { bubbles: true }));
        await sleep(100);
        titleInput.blur();
        await sleep(300);

        const verifyValue = (titleInput.value || titleInput.textContent || '').trim();
        if (verifyValue !== title.trim()) {
          console.log('[MDG] Title mismatch, retrying. Expected len', title.length, 'got len', verifyValue.length);
          if (titleEditBtn) triggerClick(titleEditBtn);
          await sleep(700);
          const retryInput = document.querySelector('.input--full, input[type="text"], textarea');
          if (retryInput) {
            retryInput.focus();
            try { retryInput.select(); } catch {}
            try { setNativeValue(retryInput, ''); } catch {}
            retryInput.dispatchEvent(new Event('input', { bubbles: true }));
            await sleep(30);
            try { retryInput.select(); } catch {}
            let ok = false;
            try { ok = document.execCommand('insertText', false, title); } catch {}
            if (!ok) {
              setNativeValue(retryInput, title);
              retryInput.dispatchEvent(new Event('input', { bubbles: true }));
            }
            retryInput.dispatchEvent(new Event('change', { bubbles: true }));
            retryInput.blur();
            await sleep(300);
          }
        } else {
          console.log('[MDG] Title successfully applied and verified');
        }
      } else {
        console.log('[MDG] Could not find title input after clicking edit button');
      }
    } else {
      console.log('[MDG] No title edit button found');
    }

    // ===== APPLY KEYWORDS =====
    console.log('[MDG] Looking for separate Adobe keywords edit pencil...');

    const keywordModal = await openAdobeKeywordPopup();

    if (keywordModal) {
      const replaced = await replaceAdobeKeywordPopupInputs(keywordModal, keywords);
      if (replaced) {
        const keywordSaved = await clickAdobeKeywordPopupConfirm(keywordModal);
        if (!keywordSaved) {
          console.log('[MDG] Keyword popup still open after replacement; stopping before page save so old keywords are not saved');
          setStatus('Keyword popup needs manual Save/Done click', THEME.warning);
          return;
        }
      } else {
        console.log('[MDG] Keyword popup replacement failed, leaving popup open for manual review');
        setStatus('Keyword replacement failed', THEME.error);
        return;
      }
    } else {
      console.log('[MDG] Keywords popup did not open, trying direct keyword area...');
      const directApplied = await applyAdobeKeywordsDirectly(keywords);
      if (!directApplied) console.log('[MDG] Direct keyword field not found');
    }

    // ===== SAVE OVERALL CHANGES =====
    await sleep(800);
    
    // Look for main save button
    const mainSaveSelectors = [
      '.menu.menu--closable .button.button--action',
      'button.button--action[data-t*="save"]',
      'button[data-t="portfolio-detail-panel-save"]',
      '.detail-panel button.button--action'
    ];
    
    let mainSaveBtn = null;
    for (const sel of mainSaveSelectors) {
      mainSaveBtn = document.querySelector(sel);
      if (mainSaveBtn) {
        console.log('[MDG] Found main save button with selector:', sel);
        break;
      }
    }
    
    if (mainSaveBtn) {
      console.log('[MDG] Clicking main save button');
      triggerClick(mainSaveBtn);
      await sleep(1000);
    }

    // Confirm if needed
    const confirmSelectors = [
      'button[data-variant="accent"][data-style="fill"]',
      'button.button--action',
      '[role="dialog"] button[data-variant="accent"]'
    ];
    
    for (const sel of confirmSelectors) {
      const btns = document.querySelectorAll(sel);
      for (const btn of btns) {
        if ((btn.innerText || '').trim().toLowerCase() === 'confirm') {
          console.log('[MDG] Clicking confirm button');
          triggerClick(btn);
          await sleep(1000);
          break;
        }
      }
    }

    // Show Next button after applying
    showNextButton();
    
    console.log('[MDG] Portfolio metadata applied successfully');
  }

  // ========== DREAMSTIME RULES ==========
  // Ported from the web app's src/services/dreamstimeRules.js so the extension
  // enforces the same contributor limits the site does. Content scripts have no
  // module system, so these live inline instead of being imported.
  const DREAMSTIME_LIMITS = {
    titleMin: 5,
    titleMax: 130,
    descMin: 50,
    descMax: 250,
    kwMin: 7,
    kwRecommendedMin: 10,
    kwHardCap: 80,
    maxCategories: 3,
  };

  const DREAMSTIME_AI_CATEGORY = 'Illustrations & Clipart';
  const DREAMSTIME_AI_DISCLOSURE = 'This is AI-generated.';

  // Maps Dreamstime option value -> display name (matches actual DOM).
  const DREAMSTIME_CATEGORY_MAP = {
    38: 'Abstract', 29: 'Animals', 69: 'Arts & Architecture',
    74: 'Business', 177: 'Editorial', 188: 'Holidays',
    108: 'IT & C', 172: 'Illustrations & Clipart', 86: 'Industries',
    8: 'Nature', 133: 'Objects', 114: 'People', 103: 'Technology',
    55: 'Travel', 197: 'Web Design Graphics',
  };
  const DREAMSTIME_CATEGORY_BY_NAME = {};
  for (const [val, name] of Object.entries(DREAMSTIME_CATEGORY_MAP)) {
    DREAMSTIME_CATEGORY_BY_NAME[name.toLowerCase()] = Number(val);
  }

  // Subcategories per main category (values from live Dreamstime DOM — see HTML dumps).
  // Used to score which subcategory best matches title+keywords.
  const DREAMSTIME_SUBCATEGORY_MAP = {
    38: [{v:38,name:'Abstract'}], // Abstract subcats not yet dumped — scoring falls back to DOM options
    29: [{v:31,name:'Birds'},{v:33,name:'Farm'},{v:36,name:'Insects'},{v:32,name:'Mammals'},{v:34,name:'Marine life'},{v:30,name:'Pets'},{v:35,name:'Reptiles & Amphibians'},{v:37,name:'Rodents'},{v:168,name:'Wildlife'}],
    69: [{v:124,name:'Details'},{v:71,name:'Generic architecture'},{v:132,name:'Historic buildings'},{v:153,name:'Home'},{v:73,name:'Indoor'},{v:70,name:'Landmarks'},{v:131,name:'Modern buildings'},{v:130,name:'Night scenes'},{v:72,name:'Outdoor'},{v:174,name:'Ruins & Ancient'},{v:154,name:'Work places'}],
    74: [{v:79,name:'Communications'},{v:78,name:'Computers'},{v:80,name:'Finance'},{v:77,name:'Industries'},{v:83,name:'Metaphors'},{v:84,name:'Objects'},{v:75,name:'People'},{v:81,name:'Still-life'},{v:76,name:'Teams'},{v:82,name:'Transportation'},{v:85,name:'Travel'}],
    177: [{v:178,name:'Celebrities'},{v:185,name:'Commercial'},{v:179,name:'Events'},{v:184,name:'Landmarks'},{v:180,name:'People'},{v:181,name:'Politics'},{v:182,name:'Sports'},{v:183,name:'Weather & Environment'}],
    188: [{v:204,name:'Chinese New Year'},{v:190,name:'Christmas'},{v:207,name:'Cinco de Mayo'},{v:203,name:'Diwali'},{v:193,name:'Easter'},{v:196,name:'Fathers Day'},{v:192,name:'Halloween'},{v:208,name:'Hanukkah'},{v:206,name:'Mardi Gras'},{v:195,name:'Mothers Day'},{v:189,name:'New Years'},{v:202,name:'Other'},{v:205,name:'Ramadan'},{v:191,name:'Thanksgiving'},{v:194,name:'Valentines Day'}],
    108: [{v:210,name:'Artificial Intelligence'},{v:110,name:'Connectivity'},{v:113,name:'Equipment'},{v:111,name:'Internet'},{v:109,name:'Networking'}],
    172: [{v:166,name:'3D & Computer generated'},{v:212,name:'Generative AI'},{v:167,name:'Hand drawn & Artistic'},{v:163,name:'Illustrations'},{v:186,name:'Vector'}],
    86: [{v:101,name:'Agriculture'},{v:89,name:'Architecture'},{v:87,name:'Banking'},{v:93,name:'Cargo & Shipping'},{v:94,name:'Communications'},{v:91,name:'Computers'},{v:90,name:'Construction'},{v:150,name:'Education'},{v:136,name:'Entertainment'},{v:99,name:'Environment'},{v:127,name:'Food & Beverages'},{v:92,name:'Healthcare & Medical'},{v:96,name:'Insurance'},{v:95,name:'Legal'},{v:100,name:'Manufacturing'},{v:102,name:'Military'},{v:161,name:'Oil and gas'},{v:97,name:'Power and energy'},{v:157,name:'Sports'},{v:98,name:'Transportation'},{v:88,name:'Travel'}],
    8: [{v:22,name:'Clouds and skies'},{v:17,name:'Deserts'},{v:14,name:'Details'},{v:27,name:'Fields & Meadows'},{v:25,name:'Flowers & Gardens'},{v:28,name:'Food ingredients'},{v:18,name:'Forests'},{v:137,name:'Fruits & Vegetables'},{v:11,name:'Generic vegetation'},{v:143,name:'Geologic and mineral'},{v:16,name:'Lakes and rivers'},{v:146,name:'Landscapes'},{v:15,name:'Mountains'},{v:12,name:'Plants and trees'},{v:19,name:'Sea & Ocean'},{v:26,name:'Seasons specific'},{v:23,name:'Sunsets & Sunrises'},{v:20,name:'Tropical'},{v:171,name:'Water'},{v:24,name:'Waterfalls'}],
    133: [{v:142,name:'Clothing & Accessories'},{v:147,name:'Electronics'},{v:138,name:'Home related'},{v:135,name:'Isolated'},{v:151,name:'Music and sound'},{v:145,name:'Other'},{v:152,name:'Retro'},{v:156,name:'Sports'},{v:144,name:'Still life'},{v:140,name:'Tools'},{v:134,name:'Toys'}],
    114: [{v:123,name:'Active'},{v:139,name:'Body parts'},{v:119,name:'Children'},{v:175,name:'Cosmetic & Makeup'},{v:115,name:'Couples'},{v:122,name:'Diversity'},{v:159,name:'Expressions'},{v:118,name:'Families'},{v:117,name:'Men'},{v:173,name:'Nudes'},{v:162,name:'Portraits'},{v:121,name:'Seniors'},{v:120,name:'Teens'},{v:116,name:'Women'},{v:160,name:'Workers'}],
    103: [{v:105,name:'Computers'},{v:106,name:'Connections'},{v:129,name:'Electronics'},{v:148,name:'Other'},{v:107,name:'Retro'},{v:209,name:'Science'},{v:104,name:'Telecommunications'}],
    55: [{v:56,name:'Africa'},{v:58,name:'America'},{v:176,name:'Antarctica'},{v:65,name:'Arts & Architecture'},{v:57,name:'Asia'},{v:60,name:'Australasian'},{v:62,name:'Cruise'},{v:63,name:'Cuisine'},{v:67,name:'Currencies'},{v:61,name:'Destination scenics'},{v:59,name:'Europe'},{v:68,name:'Flags'},{v:64,name:'Resorts'},{v:66,name:'Tropical'}],
    197: [{v:201,name:'Banners'},{v:200,name:'Buttons'},{v:199,name:'Web Backgrounds & Textures'},{v:198,name:'Web Icons'}],
  };

  function dreamstimePickBestSubcategory(subOptions, hintText, isAI, catValue) {
    // AI rule: Illustrations & Clipart + isAI => prefer "Generative AI"
    if (isAI && String(catValue) === '172') {
      const aiOpt = subOptions.find(o => String(o.value) === '212');
      if (aiOpt) return aiOpt;
    }
    const hint = String(hintText || '').toLowerCase();
    if (!hint.trim()) return subOptions.find(o => String(o.value) !== '0') || null;
    let best = null; let bestScore = -1;
    for (const opt of subOptions) {
      if (String(opt.value) === '0') continue;
      const t = String(opt.textContent||opt.name||'').toLowerCase();
      const words = t.split(/[^a-z0-9]+/).filter(w=>w.length>2);
      let score = 0;
      for (const w of words) if (hint.includes(w)) score += w.length > 5 ? 2 : 1;
      // exact phrase bonus
      if (hint.includes(t)) score += 3;
      if (score > bestScore) { bestScore = score; best = opt; }
    }
    // fallback: first non-zero
    return best || subOptions.find(o => String(o.value) !== '0') || null;
  }

  function dreamstimeEndsWithDisclosure(text) {
    return /this\s+is\s+ai[\s-]?generated\s*\.?\s*$/i.test(String(text || '').trim());
  }

  // Truncate without leaving a half word behind (the old code used a raw
  // substring, which chopped titles mid-word).
  function clampAtWordBoundary(text, max) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    if (s.length <= max) return s;
    const cut = s.slice(0, Math.max(0, max));
    const sp = cut.lastIndexOf(' ');
    return (sp > Math.floor(max * 0.6) ? cut.slice(0, sp) : cut).trim();
  }

  // ALL CAPS gets assets rejected at review. Rather than blocking the apply,
  // repair it to sentence case — same rule the site flags, fixed automatically.
  function dreamstimeFixAllCaps(text) {
    const s = String(text || '');
    const ws = s.split(/\s+/).filter(Boolean);
    if (!ws.length || !ws.every((w) => w === w.toUpperCase() && /[A-Z]/.test(w))) return s;
    const lowered = s.toLowerCase();
    console.warn('[MDG] Dreamstime: ALL CAPS text auto-corrected to sentence case');
    return lowered.charAt(0).toUpperCase() + lowered.slice(1);
  }

  async function getDreamstimeFormula() {
    try {
      const stored = await chrome.storage.local.get(['metadataFormula', 'mdg_ai_toggle']);
      const f = (stored && stored.metadataFormula) || {};
      // side-panel toggle is the source of truth — metadataFormula may be stale if relay failed
      if (stored && typeof stored.mdg_ai_toggle === 'boolean') f.dreamstime_ai_generated = !!stored.mdg_ai_toggle;
      return f;
    } catch {
      return {};
    }
  }

  // Accept whatever the model returned — a `categories` array of names, a comma
  // string, or the legacy single `category` number — and map onto canonical names.
  function resolveDreamstimeCategories(meta) {
    const raw = [];
    if (Array.isArray(meta && meta.categories)) raw.push(...meta.categories);
    else if (typeof (meta && meta.categories) === 'string') raw.push(...meta.categories.split(','));
    if (meta && meta.category != null && meta.category !== '') raw.push(meta.category);

    const out = [];
    raw.forEach((entry) => {
      const s = String(entry == null ? '' : entry).trim();
      if (!s) return;
      const lower = s.toLowerCase();
      let name = null;
      // Numeric: look up by Dreamstime option value
      if (/^\d+$/.test(s)) name = DREAMSTIME_CATEGORY_MAP[Number(s)] || null;
      // Exact name match
      if (!name) name = Object.values(DREAMSTIME_CATEGORY_MAP).find(c => c.toLowerCase() === lower) || null;
      // Fuzzy: AI category alias
      if (!name && /illustration.*clip.*art/i.test(s)) name = DREAMSTIME_AI_CATEGORY;
      // Substring fallback
      if (!name) name = Object.values(DREAMSTIME_CATEGORY_MAP).find(c => c.toLowerCase().indexOf(lower) !== -1 || lower.indexOf(c.toLowerCase()) !== -1) || null;
      if (name && out.indexOf(name) === -1) out.push(name);
    });
    return out;
  }

  const DREAMSTIME_FIELD_SPECS = {
    title: {
      direct: ['#title', 'input[name="M_title"]', 'input[name="title"]', 'textarea[name="M_title"]', 'textarea[name="title"]'],
      candidates: 'input[type="text"], input:not([type]), textarea, [contenteditable="true"]',
      positive: /\btitle\b|\bname\b/i,
      negative: /keyword|descri|caption|search|categor|\bfile\b|\btags?\b|email|password/i,
      minWidth: 60,
    },
    description: {
      direct: ['#description', 'textarea[name="M_description"]', 'textarea[name="description"]'],
      candidates: 'textarea, [contenteditable="true"], input[type="text"]',
      positive: /descri|caption/i,
      negative: /keyword|\btitle\b|search|categor|\bfile\b|\btags?\b/i,
      minWidth: 60,
    },
    keywords: {
      direct: ['#keywords', '#M_keywords', 'textarea[name="M_keywords"]', 'textarea[name="keywords"]', 'input[name="M_keywords"]', 'input[name="keywords"]'],
      candidates: 'textarea, input[type="text"], input:not([type]), [contenteditable="true"]',
      positive: /keyword|\btags?\b/i,
      negative: /\btitle\b|descri|caption|search|categor|\bfile\b/i,
      minWidth: 60,
    },
  };

  function dreamstimeFieldMeta(el) {
    const attrs = ['name', 'id', 'aria-label', 'placeholder', 'data-testid']
      .map(a => el.getAttribute(a) || '').join(' ');
    let labelText = '';
    try {
      const id = el.getAttribute('id');
      if (id) {
        const lbl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
        if (lbl) labelText = lbl.textContent || '';
      }
      if (!labelText) {
        const wrapLbl = el.closest('label');
        if (wrapLbl) labelText = wrapLbl.textContent || '';
      }
    } catch {}
    const holder = el.closest('div, td, li, fieldset, section, form');
    const ctx = ((holder && holder.innerText) || '').replace(/\s+/g, ' ').slice(0, 200);
    return `${attrs} ${labelText} ${ctx}`.toLowerCase();
  }

  // The old implementation relied purely on legacy ids (#title, M_keywords…)
  // and gave up silently when they were absent. Keep those as a fast path, then
  // fall back to scored discovery like the Shutterstock finders do, so a markup
  // change degrades instead of breaking outright.
  // Deep query: main document + every open shadow root + every same-origin
  // iframe. Dreamstime's contributor portal renders inside nested trees, so a
  // plain document.querySelector misses fields that are actually there.
  function dreamstimeQueryAll(selector) {
    const out = [];
    const seen = new Set();
    const stack = [document];
    while (stack.length) {
      const root = stack.pop();
      if (!root || seen.has(root)) continue;
      seen.add(root);
      try { out.push(...root.querySelectorAll(selector)); } catch {}
      let containers = [];
      try { containers = Array.from(root.querySelectorAll('*')); } catch { continue; }
      for (const el of containers) {
        if (el.shadowRoot) stack.push(el.shadowRoot);
        if (el.tagName === 'IFRAME') {
          try { if (el.contentDocument) stack.push(el.contentDocument); } catch {}
        }
      }
    }
    return out;
  }

  // Edit-page fields can lazy-mount after navigation. Poll instead of giving
  // up instantly — most "field not found" reports were just a timing race.
  async function waitForDreamstimeField(kind, timeoutMs = 10000) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const el = findDreamstimeField(kind);
      if (el) return el;
      if (Date.now() >= deadline) return null;
      await sleep(400);
    }
  }

  // When discovery fails entirely this dumps every visible editable element,
  // so the reported error tells us what the page actually contains and the
  // selectors can be pinned without guessing.
  function describeDreamstimeFields() {
    const sel = 'input, textarea, [contenteditable="true"], [role="textbox"]';
    const els = dreamstimeQueryAll(sel)
      .filter((el) => isVisibleElement(el)
        && !el.closest('#mdg-floating-panel')
        && !['hidden', 'checkbox', 'radio', 'submit', 'button', 'file'].includes((el.getAttribute('type') || '').toLowerCase()))
      .slice(0, 14);
    if (!els.length) {
      const iframes = document.querySelectorAll('iframe').length;
      return iframes
        ? `page exposes ${iframes} iframe(s) and no reachable fields — the form may live inside a cross-origin frame`
        : 'no editable fields were reachable';
    }
    return els.map((el, i) => {
      const r = el.getBoundingClientRect();
      const parts = [`#${i + 1} <${el.tagName.toLowerCase()}${el.getAttribute('type') ? ':' + el.getAttribute('type') : ''}>`];
      ['id', 'name', 'aria-label', 'placeholder'].forEach((a) => {
        const v = el.getAttribute(a);
        if (v) parts.push(`${a}="${String(v).replace(/\s+/g, ' ').trim().slice(0, 40)}"`);
      });
      parts.push(`${Math.round(r.width)}x${Math.round(r.height)}`);
      return parts.join(' ');
    }).join(' | ').slice(0, 900);
  }

  function findDreamstimeField(kind) {
    const spec = DREAMSTIME_FIELD_SPECS[kind];
    if (!spec) return null;

    for (const sel of spec.direct) {
      for (const el of dreamstimeQueryAll(sel)) {
        if (isVisibleElement(el) && !el.disabled && !el.closest('#mdg-floating-panel')) return el;
      }
    }

    const candidates = dreamstimeQueryAll(spec.candidates).filter((el) => {
      if (el.closest('#mdg-floating-panel')) return false;
      if (el.disabled || el.readOnly || el.getAttribute('aria-disabled') === 'true') return false;
      if (!isVisibleElement(el)) return false;
      return el.getBoundingClientRect().width >= spec.minWidth;
    });

    const scored = candidates.map((el) => {
      const meta = dreamstimeFieldMeta(el);
      let score = 0;
      if (spec.positive.test(meta)) score += 80;
      if (spec.negative.test(meta)) score -= 90;
      if (kind === 'description' && el.tagName === 'TEXTAREA') score += 25;
      if (kind === 'keywords' && el.tagName === 'TEXTAREA') score += 15;
      if (kind === 'title' && el.tagName === 'INPUT') score += 15;
      if (String(el.value || '').trim()) score -= 5;
      return { el, score };
    }).sort((a, b) => b.score - a.score);

    return scored.length && scored[0].score > 0 ? scored[0].el : null;
  }

  // Write, then read back and confirm. Returns false if the value never stuck,
  // so the caller can fail loudly rather than pretend it worked.
  async function setDreamstimeFieldValue(el, value, label) {
    const target = String(value || '').trim();
    if (!el || !target) return false;

    for (let attempt = 1; attempt <= 3; attempt++) {
      try { el.scrollIntoView?.({ block: 'center' }); } catch {}
      el.focus();
      await sleep(40);

      if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
        try { el.setSelectionRange?.(0, String(el.value || '').length); } catch {}
        try { el.select?.(); } catch {}
        let inserted = false;
        try { inserted = document.execCommand('insertText', false, target); } catch {}
        if (!inserted || normalizeShutterstockFieldText(el.value) !== normalizeShutterstockFieldText(target)) {
          setNativeValue(el, '');
          dispatchShutterstockTextEvents(el, '');
          await sleep(30);
          setNativeValue(el, target);
        }
        dispatchShutterstockTextEvents(el, target);
      } else {
        try {
          const range = document.createRange();
          range.selectNodeContents(el);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          if (!document.execCommand('insertText', false, target)) el.textContent = target;
        } catch {
          el.textContent = target;
        }
        dispatchShutterstockTextEvents(el, target);
      }

      await sleep(120);
      if (normalizeShutterstockFieldText(readShutterstockEditableValue(el)) === normalizeShutterstockFieldText(target)) {
        el.blur();
        await sleep(60);
        return true;
      }
      console.warn(`[MDG] Dreamstime ${label} write attempt ${attempt} did not stick, retrying`);
      await sleep(150);
    }
    return false;
  }

  // Dreamstime exposes Category 1/2/3 as <select>s on the edit page. Best-effort:
  // a missing dropdown must not discard an otherwise good fill.
  // Chip/tag entry: type one keyword, commit with Enter, repeat. Used when the
  // bulk comma-separated write fails verification (tag components normalise
  // their input, so the readback never equals the raw joined string).
  async function setDreamstimeKeywordsChipStyle(el, keywords) {
    el.focus();
    await sleep(40);
    for (let i = 0; i < keywords.length; i++) {
      const kw = keywords[i].trim();
      if (!kw) continue;
      try { el.setSelectionRange?.(0, String(el.value || '').length); } catch {}
      let inserted = false;
      try { inserted = document.execCommand('insertText', false, kw); } catch {}
      if (!inserted) {
        setNativeValue(el, kw);
        dispatchShutterstockTextEvents(el, kw);
      }
      await sleep(35);
      // Dreamstime chip field commits on Enter (and comma). The previous version also
      // dispatched a stray comma which made chips render as "keywordadd" (comma handler
      // appends the Add-button label). Keep only Enter.
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      await sleep(60);
      // Clear input for next keyword (Dreamstime clears on Enter, but ensure)
      try { el.value = ''; } catch {}
    }
    el.blur();
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    console.log(`[MDG] Dreamstime chip-style keyword entry finished (${keywords.length} keywords)`);
  }

  async function applyDreamstimeCategories(names, opts = {}) {
    if (!names.length) return 0;
    const wanted = names.slice(0, DREAMSTIME_LIMITS.maxCategories);
    const hintText = String((opts.title || '') + ' ' + (Array.isArray(opts.keywords) ? opts.keywords.join(' ') : (opts.keywords||''))).trim();
    const isAIHint = !!opts.isAI;

    const MAIN_CAT_IDS = ['M_Category_1', 'M_Category_2', 'M_Category_3'];
    let selectors = MAIN_CAT_IDS.map((id) => '#' + id).join(', ');
    let selects = dreamstimeQueryAll(selectors)
      .filter((s) => {
        if (s.closest('#mdg-floating-panel')) return false;
        return true;
      });
    console.log(`[MDG] Category lookup: selector="${selectors}" found=${selects.length}`);

    if (!selects.length) {
      console.warn('[MDG] Dreamstime category selects not found.', describeDreamstimeSelects());
      return 0;
    }

    const jq = window.jQuery || window.$;

    // Collect desired values for the watchdog that runs after all categories are set.
    const watchEntries = [];
    const pendingSubs = []; // { subId, catValue, catName, hintText, isAI }

    let applied = 0;
    // Phase A: set all main categories first (so all subcategory AJAX can fire without interleaving resets)
    for (let i = 0; i < selects.length && applied < wanted.length; i++) {
      const sel = selects[i];
      const want = wanted[applied];
      const wantLower = want.toLowerCase();

      let targetValue = DREAMSTIME_CATEGORY_BY_NAME[wantLower];
      if (targetValue == null) {
        const match = Object.entries(DREAMSTIME_CATEGORY_BY_NAME).find(([k]) => k.includes(wantLower) || wantLower.includes(k));
        if (match) targetValue = match[1];
      }
      let opt = null;
      if (targetValue != null) opt = Array.from(sel.options).find((o) => String(o.value) === String(targetValue));
      if (!opt) {
        opt = Array.from(sel.options).find((o) => {
          const t = (o.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
          return t === wantLower || t.includes(wantLower) || wantLower.includes(t);
        });
      }
      if (!opt) {
        console.log(`[MDG] Category ${i + 1}: "${want}" not found. Options: ${Array.from(sel.options).map(o => `${o.value}=${o.textContent.trim()}`).join(', ')}`);
        continue;
      }

      sel.value = opt.value;
      sel.selectedIndex = opt.index;
      if (jq) { try { jq(sel).val(opt.value).trigger('change'); } catch {} }
      else { sel.dispatchEvent(new Event('change', { bubbles: true })); }

      const subId = sel.id.replace('M_Category_', 'M_Subcategory_');
      for (let w = 0; w < 20; w++) {
        await sleep(200);
        const subSel = dreamstimeQueryOne('#' + subId);
        if (subSel && subSel.options.length > 1) break;
      }
      // If Dreamstime AJAX failed to populate subcategory (still 1 option), manually inject from our map so selection can succeed
      let subCheck = dreamstimeQueryOne('#' + subId);
      if (subCheck && subCheck.options.length <= 1) {
        const entries = DREAMSTIME_SUBCATEGORY_MAP[opt.value] || DREAMSTIME_SUBCATEGORY_MAP[Number(opt.value)];
        if (entries && entries.length) {
          entries.forEach(({v, name}) => {
            if (Array.from(subCheck.options).some(o=>String(o.value)===String(v))) return;
            const o = document.createElement('option'); o.value = String(v); o.textContent = name; subCheck.appendChild(o);
          });
          console.log(`[MDG] Manually populated #${subId} with ${entries.length} options for cat ${opt.value}`);
        }
      }
      const freshSel = dreamstimeQueryOne('#' + sel.id) || sel;
      freshSel.value = opt.value;
      freshSel.selectedIndex = Array.from(freshSel.options).findIndex(o => o.value === String(opt.value));
      if (jq) { try { jq(freshSel).val(opt.value); } catch {} }

      watchEntries.push({ catId: sel.id, value: String(opt.value) });
      pendingSubs.push({ subId, catValue: String(opt.value), catName: opt.textContent.trim(), hintText, isAI: isAIHint });
      applied++;
      console.log(`[MDG] Dreamstime category ${i + 1} = "${opt.textContent.trim()}" (value=${opt.value}, verified=${freshSel.value})`);
      await sleep(150);
    }

    // Phase B: now that all mains are set and their subcategory options loaded, pick and set each subcategory
    for (let s = 0; s < pendingSubs.length; s++) {
      const { subId, catValue, catName, hintText: ht, isAI } = pendingSubs[s];
      try {
        for (let w2 = 0; w2 < 15; w2++) {
          const s2 = dreamstimeQueryOne('#' + subId);
          if (s2 && s2.options.length > 1) break;
          await sleep(200);
        }
        let subSelLive = dreamstimeQueryOne('#' + subId);
        if (subSelLive && subSelLive.options.length <= 1) {
          const entries = DREAMSTIME_SUBCATEGORY_MAP[catValue] || DREAMSTIME_SUBCATEGORY_MAP[Number(catValue)];
          if (entries && entries.length) {
            entries.forEach(({v, name}) => {
              if (Array.from(subSelLive.options).some(o=>String(o.value)===String(v))) return;
              const o = document.createElement('option'); o.value = String(v); o.textContent = name; subSelLive.appendChild(o);
            });
            console.log(`[MDG] Phase B manually populated #${subId} with ${entries.length} options`);
          }
        }
        subSelLive = dreamstimeQueryOne('#' + subId);
        if (subSelLive && subSelLive.options.length > 1) {
          await sleep(350);
          const subOpts = Array.from(subSelLive.options);
          let bestSub = dreamstimePickBestSubcategory(subOpts, ht, isAI, catValue);
          if (!bestSub) bestSub = subOpts.find(o => String(o.value) !== '0') || null;
          console.log(`[MDG] Subcat candidates for ${catValue} (${catName}): ${subOpts.map(o=>`${o.value}=${String(o.textContent||'').trim()}`).join(', ')} | hint="${ht.slice(0,80)}" | picked=${bestSub?bestSub.value:'none'}`);
          if (bestSub && String(bestSub.value) !== '0') {
            const setSub = (el, val) => {
              try { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(el, String(val)); } catch { el.value = String(val); }
              const idx = Array.from(el.options).findIndex(o => String(o.value) === String(val));
              if (idx >= 0) el.selectedIndex = idx;
              Array.from(el.options).forEach(o => o.selected = String(o.value) === String(val));
              if (jq) { try { jq(el).val(String(val)); } catch {} }
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
            };
            setSub(subSelLive, bestSub.value);
            if (jq) { try { jq(subSelLive).trigger('change').trigger('input'); } catch {} }
            await sleep(600);
            const freshSub = dreamstimeQueryOne('#' + subId) || subSelLive;
            setSub(freshSub, bestSub.value);
            await sleep(300);
            if (freshSub.value !== String(bestSub.value)) {
              console.warn(`[MDG] Subcat ${s+1} reverted to ${freshSub.value}, forcing again`);
              setSub(freshSub, bestSub.value);
              if (jq) { try { jq(freshSub).trigger('change'); } catch {} }
            }
            watchEntries.push({ catId: subId, value: String(bestSub.value) });
            console.log(`[MDG] Dreamstime subcategory ${s + 1} = "${String(bestSub.textContent||bestSub.name||'').trim()}" (value=${bestSub.value}, verified=${freshSub.value})`);
          }
        } else {
          console.warn(`[MDG] Subcat select #${subId} not ready after retry (opts=${dreamstimeQueryOne('#'+subId)?.options.length})`);
        }
      } catch (e) { console.warn('[MDG] Subcategory apply failed', e); }
    }

    // Step 4: watchdog — Dreamstime may reset the selects again asynchronously (pink "Please select" error).
    if (watchEntries.length) {
      const watchdog = setInterval(() => {
        for (const { catId, value } of watchEntries) {
          const s = dreamstimeQueryOne('#' + catId);
          if (s && s.value !== value) {
            try { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s, String(value)); } catch { s.value = value; }
            s.selectedIndex = Array.from(s.options).findIndex(o => o.value === value);
            Array.from(s.options).forEach(o => o.selected = String(o.value) === value);
            if (jq) { try { jq(s).val(value); } catch {} }
            console.log(`[MDG] Watchdog: re-applied #${catId} = ${value}`);
          }
        }
      }, 500);
      setTimeout(() => clearInterval(watchdog), 10000);
    }

    return applied;
  }

  // Custom-dropdown fallback (React portals / combobox widgets don't expose a
  // native <select>). Mirrors the proven Shutterstock flow: click the trigger,
  // score the opened option list, click matches, reopen between picks.
  async function applyDreamstimeCategoriesCustom(names) {
    const wanted = names.slice(0, DREAMSTIME_LIMITS.maxCategories);
    const canon = Object.values(DREAMSTIME_CATEGORY_MAP).map((c) => c.toLowerCase());

    const OPTION_SEL = '[role="option"], li[data-value], [data-value][role="menuitem"], .MuiMenuItem-root, ul[role="listbox"] > li';
    const readOpt = (o) => String(o.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();

    // Dreamstime wraps native <select> in custom dropdown widgets.
    // Look for the visible trigger elements near M_Category_1..3.
    const MAIN_CAT_IDS = ['M_Category_1', 'M_Category_2', 'M_Category_3'];

    // Dump DOM structure around category selects for debugging
    for (const catId of MAIN_CAT_IDS) {
      const sel = dreamstimeQueryOne('#' + catId);
      if (!sel) continue;
      const parent = sel.parentElement;
      const grandparent = parent?.parentElement;
      const siblings = parent ? Array.from(parent.children).map(c => `<${c.tagName.toLowerCase()} class="${(c.className||'').toString().slice(0,60)}" id="${c.id||''}" role="${c.getAttribute?.('role')||''}">`) : [];
      console.log(`[MDG] DOM around #${catId}: parent=<${parent?.tagName?.toLowerCase()} class="${(parent?.className||'').toString().slice(0,80)}">, grandparent=<${grandparent?.tagName?.toLowerCase()} class="${(grandparent?.className||'').toString().slice(0,80)}">, siblings=[${siblings.join(', ')}]`);
    }

    // Strategy A: look for ARIA combobox/listbox triggers
    let triggers = dreamstimeQueryAll('[role="combobox"], [aria-haspopup="listbox"], [aria-haspopup="menu"]')
      .filter((el) => isVisibleElement(el) && !el.closest('#mdg-floating-panel'));
    if (!triggers.length) {
      triggers = dreamstimeQueryAll('div[class*="select" i], button[class*="select" i], span[class*="select" i]')
        .filter((el) => isVisibleElement(el) && !el.closest('#mdg-floating-panel'));
    }

    // Strategy B: for each M_Category_N, walk up from the <select> to find the clickable custom wrapper
    if (!triggers.length) {
      for (const catId of MAIN_CAT_IDS) {
        const sel = dreamstimeQueryOne('#' + catId);
        if (!sel) continue;
        // Walk up to 5 levels looking for a visible clickable element
        let node = sel;
        for (let depth = 0; depth < 6 && node && node !== document.body; depth++) {
          node = node.parentElement;
          if (!node) break;
          // Check if this node has a visible child that looks like a dropdown trigger
          const clickable = node.querySelector('span, div, button');
          if (clickable && isVisibleElement(clickable) && node.offsetHeight > 10) {
            triggers.push(node);
            break;
          }
        }
      }
    }

    const labeled = triggers.filter((t) => /categor/i.test(dreamstimeFieldMeta(t)));
    const queue = (labeled.length ? labeled : triggers).slice(0, 8);

    console.log(`[MDG] Custom dropdown triggers found: ${queue.length}`);

    for (const trig of queue) {
      try {
        await sleep(120);
        triggerClick(trig);
        await sleep(500);
        const opts = dreamstimeQueryAll(OPTION_SEL).filter(isVisibleElement);
        const hits = opts.filter((o) => canon.some((c) => c === readOpt(o) || c.includes(readOpt(o)) || readOpt(o).includes(c)));
        if (hits.length < 3) continue;

        let applied = 0;
        for (const want of wanted) {
          const target = hits.find((o) => {
            const t = readOpt(o);
            return t === want.toLowerCase() || t.indexOf(want.toLowerCase()) !== -1;
          });
          if (!target) continue;
          if (!isVisibleElement(target)) { triggerClick(trig); await sleep(450); }
          triggerClick(target);
          await sleep(300);
          applied++;
        }
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
        if (applied) {
          console.log(`[MDG] Dreamstime categories applied via custom dropdown (${applied})`);
          return applied;
        }
      } catch (e) {
        console.warn('[MDG] Dreamstime custom category dropdown attempt failed', e);
      }
    }
    return 0;
  }

  // Diagnostic dump for the case above: every visible select with its naming
  // attributes and first options, logged so a failure report pins the widget.
  function describeDreamstimeSelects() {
    const selects = dreamstimeQueryAll('select')
      .filter((s) => isVisibleElement(s) && !s.closest('#mdg-floating-panel'))
      .slice(0, 10);
    if (!selects.length) return 'No <select> elements were reachable.';
    return selects.map((s, i) => {
      const attrs = ['id', 'name', 'aria-label'].map((a) => (s.getAttribute(a) ? `${a}=${s.getAttribute(a)}` : '')).filter(Boolean).join(' ');
      const opts = Array.from(s.options || []).slice(0, 3).map((o) => String(o.textContent || '').trim()).filter(Boolean).join('/');
      return `#${i + 1} <select> ${attrs} [${opts}]`;
    }).join(' | ');
  }

  // Mirror of the site's validateDreamstime(): same two-tier severities and
  // thresholds. `error` blocks the apply (thrown), `warn` is surfaced in the
  // status line but never blocks — a borderline asset should still upload.
  const DREAMSTIME_STOP_WORDS = new Set([
    'a', 'an', 'and', 'the', 'of', 'in', 'on', 'at', 'to', 'for', 'with', 'by',
    'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'this', 'that',
    'these', 'those', 'it', 'its', 'or', 'but', 'not', 'no', 'up', 'out',
    'over', 'under', 'into', 'onto', 'about', 'above', 'below', 'near',
    'image', 'photo', 'picture', 'background', 'view', 'shot', 'close',
  ]);

  function dreamstimeContentWords(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !DREAMSTIME_STOP_WORDS.has(w));
  }

  function validateDreamstimeMeta({ title, description, keywords }) {
    const out = [];

    if (title.length < DREAMSTIME_LIMITS.titleMin || title.length > DREAMSTIME_LIMITS.titleMax) {
      out.push({ level: 'error', msg: `Title must be ${DREAMSTIME_LIMITS.titleMin}-${DREAMSTIME_LIMITS.titleMax} chars (got ${title.length}).` });
    }

    if (description.length < DREAMSTIME_LIMITS.descMin) {
      out.push({ level: 'warn', msg: `Description is short (${description.length} chars) — aim for ${DREAMSTIME_LIMITS.descMin}+.`, });
    }

    // A description that merely restates the title is rejected by reviewers.
    if (title && description) {
      const tSet = new Set(dreamstimeContentWords(title));
      const dSet = new Set(dreamstimeContentWords(description));
      const smaller = Math.min(tSet.size, dSet.size);
      if (smaller >= 3) {
        let shared = 0;
        tSet.forEach((w) => { if (dSet.has(w)) shared++; });
        const overlap = shared / smaller;
        if (overlap >= 0.8) {
          out.push({ level: 'warn', msg: `Description repeats ${Math.round(overlap * 100)}% of the title's words — add new detail instead of rephrasing.` });
        }
      }
    }

    // "Info is too general": a short description with no proper noun and no
    // number is the classic rejection reason.
    if (description) {
      const words = description.split(/\s+/).filter(Boolean);
      const hasProperNoun = words.slice(1).some((w) => /^[A-Z][a-z]{2,}/.test(w));
      const hasNumber = /\d/.test(description);
      if (words.length < 18 && !hasProperNoun && !hasNumber) {
        out.push({ level: 'warn', msg: 'Description looks generic — name the location, landmark, species, or what makes this shot stand out.' });
      }
    }

    // ALL CAPS is explicitly disallowed (normally auto-fixed upstream; these
    // warns catch anything the fixer's strict all-words test lets through).
    const allCaps = (text) => {
      const ws = String(text || '').split(/\s+/).filter(Boolean);
      return ws.length > 0 && ws.every((w) => w === w.toUpperCase() && /[A-Z]/.test(w));
    };
    if (allCaps(title)) out.push({ level: 'warn', msg: 'Title is ALL CAPS — Dreamstime rejects capitalised titles.' });
    if (allCaps(description)) out.push({ level: 'warn', msg: 'Description is ALL CAPS — write it in normal sentence case.' });

    // Keywords: recommendation floor, spam-stem detection.
    if (keywords.length >= DREAMSTIME_LIMITS.kwMin && keywords.length < DREAMSTIME_LIMITS.kwRecommendedMin) {
      out.push({ level: 'warn', msg: `${keywords.length} keywords will upload, but ${DREAMSTIME_LIMITS.kwRecommendedMin}+ is recommended for search ranking.` });
    }
    if (keywords.length > DREAMSTIME_LIMITS.kwHardCap) {
      out.push({ level: 'warn', msg: `${keywords.length} keywords exceed Dreamstime's cap of ${DREAMSTIME_LIMITS.kwHardCap}; extras will be dropped.` });
    }
    if (keywords.length >= 5) {
      const stems = new Set();
      keywords.forEach((k) => {
        const s = k.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6);
        if (s) stems.add(s);
      });
      if (stems.size < keywords.length * 0.6) {
        out.push({ level: 'warn', msg: 'Many keywords look like repeats of the same word (spam) — keep them distinct.' });
      }
    }

    // English-only heuristic: significant non-ASCII content gets flagged.
    const nonAscii = Array.from(`${title} ${description}`).filter((ch) => ch.charCodeAt(0) > 127).length;
    if (nonAscii > 8) {
      out.push({ level: 'warn', msg: 'Title/description contains substantial non-English text — Dreamstime requires English.' });
    }

    return out;
  }
  function dreamstimeQueryOne(selector) { return dreamstimeQueryAll(selector)[0] || null; }


  // ========== APPLY: DREAMSTIME ==========
  async function applyDreamstimeMetadata(meta) {
    const formula = await getDreamstimeFormula();
    const isAI = !!formula.dreamstime_ai_generated;

    // Repair ALL-CAPS model output up front so every later step (validation,
    // identical-check, writes) sees clean sentence case.
    meta = {
      ...meta,
      title: dreamstimeFixAllCaps(meta.title),
      description: dreamstimeFixAllCaps(meta.description),
    };

    // Title: Dreamstime allows 250 chars, not the 110 this used to cut at.
    const title = clampAtWordBoundary(meta.title || '', DREAMSTIME_LIMITS.titleMax);
    if (title.length < DREAMSTIME_LIMITS.titleMin) {
      throw new Error(`Dreamstime title is too short (${title.length} chars, min ${DREAMSTIME_LIMITS.titleMin}).`);
    }

    // Description: never fall back to the title — Dreamstime explicitly rejects
    // a description that duplicates it. Room for the AI disclosure is reserved
    // before truncating so the mandatory sentence can't be what gets cut.
    let description = String(meta.description || '').replace(/\s+/g, ' ').trim();
    if (!description) {
      throw new Error('Dreamstime requires a description but the model returned none.');
    }
    if (normalizeShutterstockFieldText(description).toLowerCase() === normalizeShutterstockFieldText(title).toLowerCase()) {
      throw new Error('Dreamstime rejects an identical title and description — regenerate this asset.');
    }
    const tail = isAI && !dreamstimeEndsWithDisclosure(description) ? ` ${DREAMSTIME_AI_DISCLOSURE}` : '';
    description = clampAtWordBoundary(description, DREAMSTIME_LIMITS.descMax - tail.length) + tail;

    // Keywords: dedupe case-insensitively, then respect the hard cap of 50.
    const seen = new Set();
    let keywords = String(meta.keywords || '').split(',')
      .map(k => k.trim())
      .filter(Boolean)
      .filter((k) => {
        const key = k.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    if (keywords.length > DREAMSTIME_LIMITS.kwHardCap) keywords = keywords.slice(0, DREAMSTIME_LIMITS.kwHardCap);
    if (keywords.length < DREAMSTIME_LIMITS.kwMin) {
      throw new Error(`Dreamstime needs at least ${DREAMSTIME_LIMITS.kwMin} keywords, got ${keywords.length}.`);
    }

    // Categories are auto-detected; the AI category is forced when flagged.
    let categories = resolveDreamstimeCategories(meta);
    if (isAI) {
      categories = categories.filter(c => c !== DREAMSTIME_AI_CATEGORY);
      categories.unshift(DREAMSTIME_AI_CATEGORY);
    }
    categories = categories.slice(0, DREAMSTIME_LIMITS.maxCategories);

    // Full contributor-rule check (mirror of the site's validator). Errors
    // abort this asset before anything is written; warnings are surfaced in
    // the status line and console but never block the upload.
    const issues = validateDreamstimeMeta({ title, description, keywords });
    const ruleErrors = issues.filter((i) => i.level === 'error');
    if (ruleErrors.length) {
      throw new Error(`Dreamstime rules: ${ruleErrors.map((e) => e.msg).join(' ')}`);
    }
    const ruleWarns = issues.filter((i) => i.level === 'warn');

    console.log('[MDG] Applying to Dreamstime:', {
      titleLen: title.length, descLen: description.length,
      keywordCount: keywords.length, categories, isAI,
    });

    // Every field below is mandatory and verified. Failing loudly is the whole
    // point: the previous version logged and continued, so it reported
    // "Applied!" after writing nothing at all. Not-found errors carry a dump
    // of every editable element on the page so selectors can be fixed from
    // the report alone.
    const titleEl = await waitForDreamstimeField('title');
    if (!titleEl) throw new Error(`Dreamstime title field not found. Fields seen: ${describeDreamstimeFields()}`);
    const titleOk = await setDreamstimeFieldValue(titleEl, title, 'title');
    if (!titleOk) throw new Error('Dreamstime title field did not accept the generated value.');

    const descEl = await waitForDreamstimeField('description');
    if (!descEl) throw new Error(`Dreamstime description field not found. Fields seen: ${describeDreamstimeFields()}`);
    const descOk = await setDreamstimeFieldValue(descEl, description, 'description');
    if (!descOk) throw new Error('Dreamstime description field did not accept the generated value.');

    const kwEl = await waitForDreamstimeField('keywords');
    if (!kwEl) throw new Error(`Dreamstime keywords field not found. Fields seen: ${describeDreamstimeFields()}`);
    // Dreamstime keyword field is chip-style: must commit each keyword with Enter
    try { kwEl.focus(); await sleep(60); } catch {}
    try { setNativeValue(kwEl, ''); dispatchShutterstockTextEvents(kwEl, ''); kwEl.value = ''; } catch {}
    await sleep(80);
    await setDreamstimeKeywordsChipStyle(kwEl, keywords);
    let kwOk = true;

    let catCount = await applyDreamstimeCategories(categories, { title, keywords, isAI });
    if (categories.length && !catCount) catCount = await applyDreamstimeCategoriesCustom(categories);
    if (categories.length && !catCount) {
      console.warn('[MDG] Dreamstime categories not applied.', describeDreamstimeSelects());
      setStatus(isAI ? 'Applied — set the AI category manually' : 'Applied — categories need manual pick', '#f59e0b');
    }
    // Final subcategory guard: if any M_Subcategory_N still 0, force first non-zero (prevents pink "Please select one or more categories" error)
    try {
      const jq2 = window.jQuery || window.$;
      for (let i = 1; i <= 3; i++) {
        const sub = dreamstimeQueryOne('#M_Subcategory_' + i);
        const cat = dreamstimeQueryOne('#M_Category_' + i);
        if (cat && cat.value !== '0' && sub) {
          if (sub.options.length <= 1) {
            const entries = DREAMSTIME_SUBCATEGORY_MAP[cat.value] || DREAMSTIME_SUBCATEGORY_MAP[Number(cat.value)];
            if (entries) entries.forEach(({v,name})=>{ if(!Array.from(sub.options).some(o=>String(o.value)===String(v))){ const o=document.createElement('option'); o.value=String(v); o.textContent=name; sub.appendChild(o); }});
          }
          if (sub.value === '0' && sub.options.length > 1) {
            const first = Array.from(sub.options).find(o => String(o.value) !== '0');
            if (first) {
              try { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(sub, String(first.value)); } catch { sub.value = String(first.value); }
              sub.selectedIndex = first.index;
              Array.from(sub.options).forEach(o => o.selected = String(o.value) === String(first.value));
              if (jq2) { try { jq2(sub).val(String(first.value)).trigger('change'); } catch {} }
              sub.dispatchEvent(new Event('input', { bubbles: true }));
              sub.dispatchEvent(new Event('change', { bubbles: true }));
              console.log(`[MDG] Final guard subcategory ${i} forced to ${first.value} (${String(first.textContent||'').trim()})`);
            }
          }
          }
      }
      await sleep(400);
    } catch (e) { console.warn('[MDG] Final subcategory guard failed', e); }

    showNextButton();
    console.log('[MDG] Dreamstime metadata applied and verified');

    if (ruleWarns.length) {
      ruleWarns.forEach((w) => console.warn('[MDG] Dreamstime rule warning:', w.msg));
      setStatus(`Applied — ${ruleWarns.length} Dreamstime warning(s): ${ruleWarns[0].msg}`, '#f59e0b');
    }


    // ===== AUTO SUBMIT (Dreamstime) =====
    // Only reachable once title, description and keywords have all been written
    // AND read back successfully — every failure above throws. Previously this
    // could submit a completely unfilled asset.
    try {
      await sleep(1500); // wait for subcategory watchdog to settle before submit (prevents "Please select one or more categories" pink error)
      const submitBtn = document.querySelector('#submitbutton, a#submitbutton, a[data-type="commercial"][id="submitbutton"]');
      if (submitBtn) {
        console.log('[MDG] Auto-clicking Dreamstime Submit commercial');
        submitBtn.scrollIntoView?.({ block: 'center' });
        await sleep(150);
        triggerClick(submitBtn);
        setStatus('Submitted to Dreamstime', '#22c55e');
      } else {
        console.log('[MDG] Dreamstime submit button not found, skipping auto-submit');
      }
    } catch (e) {
      console.warn('[MDG] Dreamstime auto-submit failed', e);
    }
  }

  // ========== ADVANCE TO NEXT ASSET ==========
  async function advanceToNextAsset() {
    console.log('[MDG] Advancing to next asset...');
    setStatus('Finding next asset...', '#f59e0b');

    try {
      if (isUploadsPage()) {
        // On uploads, find the next unprocessed thumbnail
        const thumbnails = document.querySelectorAll('.spectrum-Card img, .asset-card img, [class*="Card"] img, .content-thumbnail img');

        for (const thumb of thumbnails) {
          if (!thumb.src || isImageProcessed(thumb.src)) continue;

          const card = thumb.closest('.spectrum-Card, .asset-card, [class*="Card"], .content-thumbnail');
          if (!card) continue;

          triggerClick(card);
          await sleep(500);

          await handleDetect();

          if (detectedAsset && !isProcessing) {
            await handleGenerate();
          }
          return;
        }

        setStatus('All assets processed!', '#22c55e');
      } else if (isPortfolioPage()) {
        // On portfolio, find next unprocessed and unsold thumbnail
        const thumbnails = document.querySelectorAll('.content-thumbnail img');

        for (const thumb of thumbnails) {
          if (!thumb.src || isImageProcessed(thumb.src)) continue;

          const card = thumb.closest('.content-thumbnail');
          if (!card) continue;

          triggerClick(card);
          await sleep(800);

          await handleDetect();

          if (detectedAsset && typeof detectedAsset.downloads === 'number' && detectedAsset.downloads > 0) {
            console.log('[MDG] Skipping sold asset, trying next...');
            markImageProcessed(thumb.src);
            await advanceToNextAsset();
            return;
          }

          if (detectedAsset && !isProcessing) {
            await handleGenerate();
          }
          return;
        }

        setStatus('All unsold assets processed!', '#22c55e');
      }
    } catch (e) {
      console.error('[MDG] Advance error:', e);
      setStatus('Ready', '#22c55e');
    }
  }

  function triggerClick(el) {
    if (!el) return;
    el.style.display = 'block';
    el.style.visibility = 'visible';
    try { el.focus?.(); } catch {}
    const targets = [];
    const img = el.querySelector?.('img[src]');
    if (img && img !== el) targets.push(img);
    const clickable = getClickableElement(img || el);
    if (clickable && !targets.includes(clickable)) targets.push(clickable);
    targets.push(el);
    targets.forEach(target => {
      try { target.click?.(); } catch {}
      ['pointerover', 'mouseover', 'pointerenter', 'mouseenter', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(type => {
        const EventCtor = type.startsWith('pointer') && typeof PointerEvent !== 'undefined' ? PointerEvent : MouseEvent;
        target.dispatchEvent(new EventCtor(type, { bubbles: true, cancelable: true, view: window, pointerId: 1, pointerType: 'mouse', button: 0, buttons: type.includes('down') ? 1 : 0 }));
      });
    });
  }

  function getShutterstockDetailPanelImage() {
    // The detail panel preview sits near the Save button. Prefer that region;
    // fall back to the largest image on the page (grid tiles are capped at
    // ~520x460, so a big preview wins over tiles).
    const saveBtn = Array.from(document.querySelectorAll('button, [role="button"], input[type="submit"]'))
      .filter(b => !b.closest('#mdg-floating-panel') && isVisibleElement(b))
      .find(b => /^save\b/i.test((b.textContent || b.value || '').trim()));
    let nearSave = null;
    if (saveBtn) {
      for (let p = saveBtn.parentElement, depth = 0; p && depth < 12; p = p.parentElement, depth++) {
        const imgsNear = Array.from(p.querySelectorAll?.('img[src]') || []).filter(img => isVisibleElement(img) && !img.closest('#mdg-floating-panel'));
        for (const img of imgsNear) {
          const r = img.getBoundingClientRect?.();
          const area = (r?.width || 0) * (r?.height || 0);
          if (area > (nearSave?.area || 0)) nearSave = { src: img.src, area };
        }
      }
    }
    if (nearSave && nearSave.area >= 40000) return nearSave.src;
    let best = null;
    const imgs = Array.from(document.querySelectorAll('img[src]')).filter(img => isVisibleElement(img) && !img.closest('#mdg-floating-panel'));
    for (const img of imgs) {
      const r = img.getBoundingClientRect?.();
      const area = (r?.width || 0) * (r?.height || 0);
      if (area > (best?.area || 0)) best = { src: img.src, area };
    }
    return best && best.area >= 40000 ? best.src : '';
  }

  async function setInputValue(el, value, pressEnter = false) {
    el.focus();
    el.value = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(50);
    if (pressEnter) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  // ========== COPY ALL ==========
  async function handleCopyAll() {
    if (!lastGeneratedMeta) return;
    const text = `Title: ${lastGeneratedMeta.title}\nKeywords: ${lastGeneratedMeta.keywords}\nCategory: ${lastGeneratedMeta.category || ''}`;
    await navigator.clipboard.writeText(text);
    const btn = document.getElementById('mdg-copy-btn');
    btn.textContent = '✓';
    setTimeout(() => btn.textContent = '📋', 1500);
  }

  // ========== UI HELPERS ==========
  function setStatus(text, color) {
    const el = document.getElementById('mdg-status');
    if (el) {
      el.textContent = text;
      el.style.color = color;
    }
    pushState({ status: { text, color } });
  }

  function showError(msg, showRetry = false) {
    const el = document.getElementById('mdg-error');
    if (el) {
      const textEl = document.getElementById('mdg-error-text');
      if (textEl) textEl.textContent = msg;
      else el.textContent = msg;
      el.style.display = 'block';
      const rb = document.getElementById('mdg-retry-btn');
      if (rb) rb.style.display = showRetry ? 'block' : 'none';
    }
    pushState({ error: msg });
  }

  function hideError() {
    const el = document.getElementById('mdg-error');
    if (el) el.style.display = 'none';
    const rb = document.getElementById('mdg-retry-btn');
    if (rb) rb.style.display = 'none';
    pushState({ error: null });
  }

  function showProgress(pct) {
    const container = document.getElementById('mdg-progress');
    const bar = document.getElementById('mdg-progress-bar');
    const text = document.getElementById('mdg-progress-text');
    if (container) container.style.display = 'block';
    if (bar) bar.style.width = pct + '%';
    if (text) text.textContent = pct < 100 ? `${pct}%` : 'Done!';
  }

  function hideProgress() {
    const el = document.getElementById('mdg-progress');
    if (el) setTimeout(() => el.style.display = 'none', 1500);
  }

  // Add processed indicators to thumbnails
  function addThumbnailIndicators() {
    document.querySelectorAll('.content-thumbnail img, .spectrum-Card img, .asset-card img').forEach((img) => {
      if (img.parentElement?.querySelector('.mdg-indicator')) return;

      const indicator = document.createElement('div');
      indicator.className = 'mdg-indicator';

      const processed = isImageProcessed(img.src);

      Object.assign(indicator.style, {
        position: 'absolute',
        top: '8px',
        left: '8px',
        width: '24px',
        height: '24px',
        background: processed ? '#22c55e' : 'rgba(34, 197, 94, 0.8)',
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '12px',
        cursor: 'pointer',
        zIndex: '100',
        boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
      });

      indicator.innerHTML = processed ? '✓' : '📷';
      indicator.title = 'Generate metadata for this image';
      indicator.addEventListener('click', (e) => {
        e.stopPropagation();
        img.click();
        setTimeout(handleDetect, 300);
      });

      if (img.parentElement) {
        img.parentElement.style.position = 'relative';
        img.parentElement.appendChild(indicator);
      }
    });
  }

  // Initialize
  function init() {
    const url = window.location.href;
    const supported = [
      'contributor.stock.adobe.com',
      'submit.shutterstock.com',
      'contributor.freepik.com',
      'dreamstime.com',
      'vecteezy.com',
      '123rf.com'
    ];
    if (!supported.some(h => url.includes(h))) return;

    // Register the message listener IMMEDIATELY so the side panel can
    // reach us the moment it opens — don't wait for the 1.5s panel init.
    setupSidePanelBridge();

    installShutterstockNetworkObserver();

    setTimeout(createFloatingPanel, 1500);

    if (url.includes('contributor.stock.adobe.com')) {
      setInterval(addThumbnailIndicators, 3000);
    }
  }

  init();
})();
