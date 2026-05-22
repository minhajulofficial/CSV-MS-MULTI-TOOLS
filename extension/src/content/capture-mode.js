// capture-mode.js — content script that runs on every http(s) page.
//
// Two independent modes, both controlled by chrome.storage.local.settings:
//
//   1. captureMode (default: off) — when ON, every <img> on the page is
//      clickable as a "capture target". Clicking the image:
//        • preventDefault() + stopPropagation() so the page doesn't
//          navigate or follow the wrapping <a>
//        • sends the image URL to the background SW
//        • flashes the image (orange outline pulse + checkmark toast)
//      A persistent "Capturing — click any image" pill is pinned to the
//      bottom-right so the user knows the mode is active.
//
//   2. hoverOverlayEnabled (default: off) — legacy mode. Shows a floating
//      wand button on top-right of every image on hover. Click the wand
//      to send the URL. Kept for users who don't want global click
//      interception. Mutually compatible with captureMode but redundant
//      when captureMode is on.
//
// Both modes share the same fetch / generate pipeline in the background
// SW (MSG.GENERATE_FROM_URL).
//
// The script is always injected (cheap), but it only attaches listeners
// when at least one mode is enabled. It listens for OVERLAY_TOGGLE /
// CAPTURE_TOGGLE messages so toggling in the side panel takes effect
// without a page reload.

(() => {
  const OVERLAY_ATTR = 'data-csvtree-overlay';
  const CAPTURED_ATTR = 'data-csvtree-captured';
  const STYLE_ID = 'csvtree-capture-styles';
  const PILL_ID = 'csvtree-capture-pill';

  let captureEnabled = false;
  let overlayEnabled = false;
  let currentTarget = null;
  let overlayEl = null;
  let pillEl = null;
  let toastEl = null;

  // ---------------------------------------------------------------------
  // Shared helpers
  // ---------------------------------------------------------------------

  function isUsableImage(el) {
    if (!el || el.tagName !== 'IMG') return false;
    if (el.hasAttribute(OVERLAY_ATTR)) return false;
    const w = el.naturalWidth || el.width || 0;
    const h = el.naturalHeight || el.height || 0;
    // Skip 1×1 trackers / tiny sprites. 64 is small enough to allow
    // grid thumbnails but big enough to keep favicons out.
    return w >= 64 && h >= 64;
  }

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      img[${CAPTURED_ATTR}] {
        outline: 3px solid rgba(251, 146, 60, 0.95) !important;
        outline-offset: 2px !important;
        animation: csvtree-flash 0.6s ease-out !important;
      }
      @keyframes csvtree-flash {
        0%   { box-shadow: 0 0 0 0 rgba(251, 146, 60, 0.75); }
        100% { box-shadow: 0 0 0 20px rgba(251, 146, 60, 0); }
      }
      html.csvtree-capture-active img:not([${OVERLAY_ATTR}]) {
        cursor: crosshair !important;
      }
      html.csvtree-capture-active img:not([${OVERLAY_ATTR}]):hover {
        outline: 2px dashed rgba(251, 146, 60, 0.85) !important;
        outline-offset: 2px !important;
      }
    `;
    document.documentElement.appendChild(style);
  }

  function ensurePill() {
    if (pillEl) return pillEl;
    pillEl = document.createElement('div');
    pillEl.id = PILL_ID;
    pillEl.setAttribute(OVERLAY_ATTR, '1');
    Object.assign(pillEl.style, {
      position: 'fixed',
      bottom: '16px',
      right: '16px',
      zIndex: '2147483647',
      display: 'none',
      alignItems: 'center',
      gap: '8px',
      padding: '8px 14px',
      borderRadius: '999px',
      background: 'linear-gradient(135deg, #fbbf24 0%, #ea580c 100%)',
      color: '#1f1408',
      fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
      fontSize: '12px',
      fontWeight: '600',
      boxShadow: '0 6px 24px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.2)',
      cursor: 'default',
      userSelect: 'none',
    });
    pillEl.innerHTML = `
      <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#1f1408;animation:csvtree-pulse 1.4s ease-in-out infinite"></span>
      <span>CSV Tree · click any image</span>
    `;
    // Inject pulse keyframe (idempotent).
    if (!document.getElementById('csvtree-pulse-style')) {
      const s = document.createElement('style');
      s.id = 'csvtree-pulse-style';
      s.textContent = `@keyframes csvtree-pulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50%      { opacity: 0.3; transform: scale(0.6); }
      }`;
      document.documentElement.appendChild(s);
    }
    document.documentElement.appendChild(pillEl);
    return pillEl;
  }

  function setPillVisible(v) {
    if (v) ensurePill().style.display = 'inline-flex';
    else if (pillEl) pillEl.style.display = 'none';
  }

  function showToast(message, kind = 'success') {
    // Re-use a single toast element so rapid clicks don't stack.
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.setAttribute(OVERLAY_ATTR, '1');
      Object.assign(toastEl.style, {
        position: 'fixed',
        bottom: '64px',
        right: '16px',
        zIndex: '2147483647',
        padding: '10px 14px',
        borderRadius: '8px',
        fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
        fontSize: '12px',
        fontWeight: '500',
        color: '#fff',
        boxShadow: '0 6px 24px rgba(0,0,0,0.4)',
        opacity: '0',
        transition: 'opacity 200ms ease, transform 200ms ease',
        transform: 'translateY(8px)',
        pointerEvents: 'none',
        maxWidth: '320px',
      });
      document.documentElement.appendChild(toastEl);
    }
    toastEl.style.background = kind === 'error' ? '#dc2626' : '#16a34a';
    toastEl.textContent = message;
    requestAnimationFrame(() => {
      toastEl.style.opacity = '1';
      toastEl.style.transform = 'translateY(0)';
    });
    clearTimeout(toastEl.__hideTimer);
    toastEl.__hideTimer = setTimeout(() => {
      if (toastEl) {
        toastEl.style.opacity = '0';
        toastEl.style.transform = 'translateY(8px)';
      }
    }, 2400);
  }

  function flashImage(img) {
    if (!img) return;
    img.setAttribute(CAPTURED_ATTR, '1');
    setTimeout(() => img.removeAttribute(CAPTURED_ATTR), 700);
  }

  function sendGenerateFromUrl(imageUrl) {
    try {
      chrome.runtime.sendMessage(
        {
          type: 'generate-from-url',
          imageUrl,
          sourceUrl: location.href,
        },
        () => void chrome.runtime.lastError,
      );
    } catch {
      // Extension context invalidated during reload — silently drop.
    }
  }

  // ---------------------------------------------------------------------
  // Capture mode — global click interception
  // ---------------------------------------------------------------------

  function onCaptureClick(e) {
    if (!captureEnabled) return;
    // Walk up to find an <img> (so clicks on a transparent <a> wrapping
    // the image still hit the image).
    let el = e.target;
    let img = null;
    for (let depth = 0; el && depth < 4; depth++, el = el.parentElement) {
      if (el.tagName === 'IMG') { img = el; break; }
      // Also accept <picture> / <a> wrappers: look for a child <img>.
      if (el.tagName === 'PICTURE' || el.tagName === 'A') {
        const inner = el.querySelector('img');
        if (inner && isUsableImage(inner)) { img = inner; break; }
      }
    }
    if (!img || !isUsableImage(img)) return;

    const imageUrl = img.currentSrc || img.src;
    if (!imageUrl) return;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation?.();

    flashImage(img);
    showToast('Captured — generating prompt…', 'success');
    sendGenerateFromUrl(imageUrl);
  }

  function attachCapture() {
    ensureStyles();
    document.documentElement.classList.add('csvtree-capture-active');
    // `capture: true` so we run before the page's own click handlers.
    document.addEventListener('click', onCaptureClick, { capture: true });
    setPillVisible(true);
  }

  function detachCapture() {
    document.documentElement.classList.remove('csvtree-capture-active');
    document.removeEventListener('click', onCaptureClick, { capture: true });
    setPillVisible(false);
  }

  function setCaptureEnabled(next) {
    if (next === captureEnabled) return;
    captureEnabled = !!next;
    if (captureEnabled) attachCapture(); else detachCapture();
  }

  // ---------------------------------------------------------------------
  // Hover wand overlay — legacy mode (off by default)
  // ---------------------------------------------------------------------

  function ensureOverlayEl() {
    if (overlayEl) return overlayEl;
    overlayEl = document.createElement('button');
    overlayEl.type = 'button';
    overlayEl.title = 'Generate prompt with CSV Tree';
    overlayEl.setAttribute(OVERLAY_ATTR, '1');
    Object.assign(overlayEl.style, {
      position: 'fixed',
      zIndex: '2147483647',
      width: '32px',
      height: '32px',
      borderRadius: '999px',
      border: 'none',
      cursor: 'pointer',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #fbbf24 0%, #ea580c 100%)',
      color: '#1f1408',
      boxShadow: '0 4px 12px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.2)',
      fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
      fontSize: '18px',
      lineHeight: '1',
      padding: '0',
    });
    overlayEl.innerHTML = '\u2726'; // ✦
    overlayEl.addEventListener('click', onOverlayClick);
    document.documentElement.appendChild(overlayEl);
    return overlayEl;
  }

  function positionOverlay() {
    if (!overlayEl || !currentTarget) return;
    const rect = currentTarget.getBoundingClientRect();
    const top = Math.max(8, rect.top + 8);
    const left = Math.min(window.innerWidth - 40, rect.right - 40);
    overlayEl.style.top = `${top}px`;
    overlayEl.style.left = `${left}px`;
    overlayEl.style.display = 'flex';
  }

  function hideOverlay() {
    if (overlayEl) overlayEl.style.display = 'none';
    currentTarget = null;
  }

  function onMouseOver(e) {
    if (!overlayEnabled) return;
    const t = e.target;
    if (!isUsableImage(t)) return;
    currentTarget = t;
    ensureOverlayEl();
    positionOverlay();
  }

  function onMouseOut(e) {
    if (!overlayEnabled) return;
    const to = e.relatedTarget;
    if (to === overlayEl) return;
    if (currentTarget && to && currentTarget.contains(to)) return;
    hideOverlay();
  }

  function onScrollOrResize() {
    if (!overlayEnabled) return;
    if (overlayEl && overlayEl.style.display !== 'none') hideOverlay();
  }

  function onOverlayClick(e) {
    e.preventDefault();
    e.stopPropagation();
    const target = currentTarget;
    if (!target) return;
    const imageUrl = target.currentSrc || target.src;
    if (!imageUrl) return;
    sendGenerateFromUrl(imageUrl);
    flashImage(target);
    showToast('Captured — generating prompt…', 'success');
    overlayEl.style.opacity = '0.5';
    setTimeout(() => { if (overlayEl) overlayEl.style.opacity = '1'; }, 600);
  }

  function attachOverlay() {
    document.addEventListener('mouseover', onMouseOver, true);
    document.addEventListener('mouseout', onMouseOut, true);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize, true);
  }

  function detachOverlay() {
    document.removeEventListener('mouseover', onMouseOver, true);
    document.removeEventListener('mouseout', onMouseOut, true);
    window.removeEventListener('scroll', onScrollOrResize, true);
    window.removeEventListener('resize', onScrollOrResize, true);
    hideOverlay();
  }

  function setOverlayEnabled(next) {
    if (next === overlayEnabled) return;
    overlayEnabled = !!next;
    if (overlayEnabled) attachOverlay(); else detachOverlay();
  }

  // ---------------------------------------------------------------------
  // Bootstrap + storage / message wiring
  // ---------------------------------------------------------------------

  function readSettingsAndApply() {
    chrome.storage?.local?.get?.(['settings'], (data) => {
      const s = data?.settings || {};
      setCaptureEnabled(!!s.captureMode);
      setOverlayEnabled(!!s.hoverOverlayEnabled);
    });
  }

  readSettingsAndApply();

  // Live toggles broadcast from the background SW.
  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'capture-toggle') setCaptureEnabled(!!msg.enabled);
    else if (msg.type === 'overlay-toggle') setOverlayEnabled(!!msg.enabled);
    else if (msg.type === 'capture-feedback') {
      if (msg.state === 'error') showToast(msg.message || 'Generation failed.', 'error');
      else if (msg.state === 'success') showToast('Prompt added to side panel ✓', 'success');
    }
  });

  // Storage changes (covers the case where the side panel writes the
  // setting before the SW gets a chance to broadcast).
  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area !== 'local' || !changes.settings) return;
    const after = changes.settings.newValue || {};
    setCaptureEnabled(!!after.captureMode);
    setOverlayEnabled(!!after.hoverOverlayEnabled);
  });
})();
