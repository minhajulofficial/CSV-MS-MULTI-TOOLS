// Inject HTML containing <script> tags into a live DOM node so the
// scripts actually EXECUTE.
//
// Why this exists: `dangerouslySetInnerHTML` (and `el.innerHTML = ...`)
// parse <script> tags into the DOM but the browser deliberately
// disables their execution for security reasons. Ad-network embeds
// (Adsterra banner / native banner, AdSense, PropellerAds, etc.) all
// rely on their <script> tags actually running, so we have to create
// new <script> elements programmatically and append them.
//
// Usage in a component:
//
//   const ref = useRef(null);
//   useEffect(() => {
//     if (!ref.current) return;
//     return injectHtmlWithScripts(ref.current, html);
//   }, [html]);
//
// The returned cleanup fn empties the container, which is enough for
// our use case (ad iframes / banners). Some ad scripts attach
// document-level listeners (popunders, social bars); those should be
// loaded via <GlobalScripts /> once per site, not per slot.

export function injectHtmlWithScripts(container, html) {
  if (!container) return () => {};
  if (!html) {
    container.innerHTML = '';
    return () => {};
  }

  // Parse the user-provided HTML in a detached document so any
  // <script> tags in there are NOT executed yet.
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const nodes = Array.from(doc.body.childNodes);
  const inserted = [];

  for (const node of nodes) {
    if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.TEXT_NODE) continue;
    if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'SCRIPT') {
      // Re-create the script so the browser executes it. Copy attributes
      // (src, async, data-cfasync, type, etc.) and inline body.
      const original = node;
      const replacement = document.createElement('script');
      for (const attr of Array.from(original.attributes)) {
        replacement.setAttribute(attr.name, attr.value);
      }
      if (original.textContent) {
        replacement.text = original.textContent;
      }
      container.appendChild(replacement);
      inserted.push(replacement);
    } else {
      const clone = node.cloneNode(true);
      container.appendChild(clone);
      inserted.push(clone);
    }
  }

  return () => {
    // On cleanup, remove the inserted nodes. Note this can't
    // "uninstall" anything a script attached to document/window — for
    // those use site-wide scripts (loaded once).
    for (const n of inserted) {
      if (n.parentNode === container) container.removeChild(n);
    }
  };
}
