// Optional hover overlay content script. Disabled by default — turns
// on via the side panel's Settings drawer ("Show overlay on images").
// When enabled, every image on the page gets a small floating "wand"
// button on hover; clicking it sends the image URL to the background
// service worker, which generates a prompt and pipes it to the side
// panel.
//
// The script is *always* injected (cheap), but it only attaches
// listeners when the setting is on. It listens for the OVERLAY_TOGGLE
// message broadcast by the background SW so the user doesn't have to
// reload the page after flipping the toggle.

(() => {
  const OVERLAY_ATTR = 'data-csvtree-overlay';
  let enabled = false;
  let currentTarget = null;
  let overlayEl = null;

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
    overlayEl.innerHTML = '✦';
    overlayEl.addEventListener('click', onOverlayClick);
    document.documentElement.appendChild(overlayEl);
    return overlayEl;
  }

  function positionOverlay() {
    if (!overlayEl || !currentTarget) return;
    const rect = currentTarget.getBoundingClientRect();
    // Position above the top-right corner of the image, but keep it
    // inside the viewport.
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

  function isUsableImage(el) {
    if (!el || el.tagName !== 'IMG') return false;
    if (el.hasAttribute(OVERLAY_ATTR)) return false;
    const w = el.naturalWidth || el.width || 0;
    const h = el.naturalHeight || el.height || 0;
    return w >= 96 && h >= 96; // skip tiny sprites / 1×1 trackers
  }

  function onMouseOver(e) {
    if (!enabled) return;
    const t = e.target;
    if (!isUsableImage(t)) return;
    currentTarget = t;
    ensureOverlayEl();
    positionOverlay();
  }

  function onMouseOut(e) {
    if (!enabled) return;
    // Only hide if the mouse moved off both the image AND the overlay.
    const to = e.relatedTarget;
    if (to === overlayEl) return;
    if (currentTarget && to && currentTarget.contains(to)) return;
    hideOverlay();
  }

  function onScrollOrResize() {
    if (!enabled) return;
    if (overlayEl && overlayEl.style.display !== 'none') hideOverlay();
  }

  function onOverlayClick(e) {
    e.preventDefault();
    e.stopPropagation();
    const target = currentTarget;
    if (!target) return;
    const imageUrl = target.currentSrc || target.src;
    if (!imageUrl) return;
    chrome.runtime.sendMessage(
      {
        type: 'generate-from-url',
        imageUrl,
        sourceUrl: location.href,
      },
      () => void chrome.runtime.lastError,
    );
    // Visual feedback — flip background to confirm the click.
    overlayEl.style.opacity = '0.5';
    setTimeout(() => { if (overlayEl) overlayEl.style.opacity = '1'; }, 600);
  }

  function attach() {
    document.addEventListener('mouseover', onMouseOver, true);
    document.addEventListener('mouseout', onMouseOut, true);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize, true);
  }

  function detach() {
    document.removeEventListener('mouseover', onMouseOver, true);
    document.removeEventListener('mouseout', onMouseOut, true);
    window.removeEventListener('scroll', onScrollOrResize, true);
    window.removeEventListener('resize', onScrollOrResize, true);
    hideOverlay();
  }

  function setEnabled(next) {
    if (next === enabled) return;
    enabled = next;
    if (enabled) attach(); else detach();
  }

  // Pull the current setting on load, then listen for live toggles.
  chrome.storage?.local?.get?.(['settings'], (data) => {
    setEnabled(!!data?.settings?.hoverOverlayEnabled);
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'overlay-toggle') setEnabled(!!msg.enabled);
  });
})();
