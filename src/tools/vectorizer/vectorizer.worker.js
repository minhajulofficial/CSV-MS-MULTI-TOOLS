// Vectorizer Pro worker: runs the engine off the main thread so the page
// stays responsive on big images. Bundled by CRA 5 via
//   new Worker(new URL('./vectorizer.worker.js', import.meta.url))
// Messages in: { id, width, height, buffer, opts }. Out: progress, done, error.
import { vectorize } from './vectorizeEngine';

// eslint-disable-next-line no-restricted-globals
const scope = self;

scope.onmessage = (e) => {
  const { id, width, height, buffer, opts } = e.data || {};
  try {
    const data = new Uint8ClampedArray(buffer);
    const t0 = Date.now();
    const out = vectorize({ width, height, data }, opts, (p, label) => scope.postMessage({ id, type: 'progress', p, label }));
    scope.postMessage({ id, type: 'done', ...out, ms: Date.now() - t0 });
  } catch (err) {
    scope.postMessage({ id, type: 'error', message: (err && err.message) || String(err) });
  }
};
