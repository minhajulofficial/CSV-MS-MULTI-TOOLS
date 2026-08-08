(() => {
  if (window.__MDG_SHUTTERSTOCK_NETWORK_OBSERVER__) return;
  window.__MDG_SHUTTERSTOCK_NETWORK_OBSERVER__ = true;

  const toAbsoluteUrl = (url) => {
    try { return new URL(String(url || ''), window.location.href).href; }
    catch { return String(url || ''); }
  };

  const send = (payload) => {
    window.postMessage({ source: 'MDG_SHUTTERSTOCK_NETWORK', payload }, '*');
  };

  const interesting = (url, method) => {
    const absoluteUrl = toAbsoluteUrl(url);
    const mutating = /^(POST|PUT|PATCH|DELETE)$/i.test(String(method || 'GET'));
    return mutating && /submit\.shutterstock\.com/i.test(absoluteUrl);
  };

  const originalFetch = window.fetch;
  if (typeof originalFetch === 'function') {
    window.fetch = async function mdgFetchObserver(input, init = {}) {
      const rawUrl = typeof input === 'string' ? input : (input && input.url) || '';
      const url = toAbsoluteUrl(rawUrl);
      const method = (init && init.method) || (input && input.method) || 'GET';
      const startedAt = Date.now();
      try {
        const response = await originalFetch.apply(this, arguments);
        if (interesting(url, method)) {
          send({ type: 'fetch', url, method: String(method).toUpperCase(), status: response.status, ok: response.ok, startedAt, endedAt: Date.now() });
        }
        return response;
      } catch (error) {
        if (interesting(url, method)) {
          send({ type: 'fetch', url, method: String(method).toUpperCase(), status: 0, ok: false, error: String(error && error.message || error), startedAt, endedAt: Date.now() });
        }
        throw error;
      }
    };
  }

  const xhrOpen = window.XMLHttpRequest && window.XMLHttpRequest.prototype.open;
  const xhrSend = window.XMLHttpRequest && window.XMLHttpRequest.prototype.send;
  if (xhrOpen && xhrSend) {
    window.XMLHttpRequest.prototype.open = function mdgXhrOpen(method, url) {
      this.__mdgMethod = String(method || 'GET').toUpperCase();
      this.__mdgUrl = toAbsoluteUrl(url);
      return xhrOpen.apply(this, arguments);
    };
    window.XMLHttpRequest.prototype.send = function mdgXhrSend() {
      const startedAt = Date.now();
      this.addEventListener('loadend', () => {
        if (interesting(this.__mdgUrl, this.__mdgMethod)) {
          send({ type: 'xhr', url: this.__mdgUrl, method: this.__mdgMethod, status: this.status, ok: this.status >= 200 && this.status < 300, startedAt, endedAt: Date.now() });
        }
      });
      return xhrSend.apply(this, arguments);
    };
  }
})();