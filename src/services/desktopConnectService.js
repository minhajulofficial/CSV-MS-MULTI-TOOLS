// Client for the desktop-connect flow (spec:
// ~/workspace/csvtree-pc-app/docs/desktop-auth-web-spec.md §6).
//
//   1. The signed-in site mints a one-time code at
//      POST /api/desktop-auth/mint (Firebase ID token in the
//      Authorization header — the same pattern as
//      src/services/adobeTrackerService.js, and the same
//      `currentUser.getIdToken()` call the tracker page uses).
//   2. The site opens csvtree://auth?code=<code>&state=<state>; the
//      desktop app exchanges the code at /api/desktop-auth/exchange
//      and stores an identity-only session (no token of any kind).
//   3. While the site runs inside the desktop renderer,
//      window.electronAPI.auth reports the desktop sign-in state, so
//      the card can show "Desktop connected as <email>".
//
// The code value is NEVER logged and NEVER put anywhere except the
// one-time csvtree:// URL (spec §5). The ID token is NEVER put in a
// URL — it travels only in the mint Authorization header.

export const DESKTOP_RELEASES_URL =
  'https://github.com/minhajulofficial/csvtree-desktop/releases';
export const DESKTOP_MINT_URL = '/api/desktop-auth/mint';

// Same shapes as the server (api/_lib/desktopAuth.js): a code is 32
// base64url chars, first char alphanumeric; a state is a 1–128 char
// opaque string over [A-Za-z0-9._-].
export const DESKTOP_CODE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{19,127}$/;
export const DESKTOP_STATE_RE = /^[A-Za-z0-9._-]{1,128}$/;

const STATE_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const CODE_TTL_FALLBACK_SEC = 120;

export class DesktopConnectError extends Error {
  constructor(message, { status = 0, errorCode = '' } = {}) {
    super(message);
    this.name = 'DesktopConnectError';
    this.status = status;
    this.errorCode = errorCode;
  }
}

// Random opaque per-click state (spec §2). crypto.getRandomValues when
// available, Math.random fallback — the value only needs to be
// unguessable per click, it is not a credential.
export function generateDesktopConnectState(length = 32) {
  const chars = [];
  const cryptoObj =
    typeof window !== 'undefined' &&
    window.crypto &&
    typeof window.crypto.getRandomValues === 'function'
      ? window.crypto
      : null;
  const randomValues = cryptoObj
    ? cryptoObj.getRandomValues(new Uint8Array(length))
    : null;
  for (let i = 0; i < length; i += 1) {
    const byte = randomValues
      ? randomValues[i]
      : Math.floor(Math.random() * 256);
    chars.push(STATE_ALPHABET[byte % STATE_ALPHABET.length]);
  }
  return chars.join('');
}

// The deep link the desktop app handles: csvtree://auth?code=…&state=….
// Throws on a malformed code/state so a bad mint can never produce a
// link the desktop would reject as missing-or-invalid-code.
export function buildDesktopAuthUrl(code, state) {
  if (
    typeof code !== 'string' ||
    code.length !== 32 ||
    !DESKTOP_CODE_RE.test(code)
  ) {
    throw new DesktopConnectError('Invalid desktop code.', {
      status: 400,
      errorCode: 'invalid-code',
    });
  }
  if (!DESKTOP_STATE_RE.test(state || '')) {
    throw new DesktopConnectError('Invalid connect state.', {
      status: 400,
      errorCode: 'invalid-state',
    });
  }
  return `csvtree://auth?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
}

// User-facing copy for a mint failure. The server's error strings
// (unauthenticated / too-many-mints / service-unavailable) are mapped
// here so the card never shows a bare code.
export function desktopConnectErrorMessage(err) {
  if (!err) return 'Could not connect the desktop app. Please try again.';
  switch (err.errorCode) {
    case 'unauthenticated':
      return 'Your sign-in expired. Please sign in again, then try connecting.';
    case 'invalid-state':
      return 'Something went wrong preparing the connection. Please try again.';
    case 'too-many-mints':
      return 'Too many connect attempts. Please wait a while and try again.';
    case 'service-unavailable':
      return 'The desktop sign-in service is unavailable right now. Please try again shortly.';
    case 'network-error':
      return 'Could not reach csvtree.pro.bd. Check your connection and try again.';
    default:
      return (
        err.message || 'Could not connect the desktop app. Please try again.'
      );
  }
}

// POST /api/desktop-auth/mint. The Firebase ID token goes in the
// Authorization header ONLY — never in the URL or the body (spec §5).
// `fetchImpl` exists so tests can pass a fake fetch; production passes
// nothing and the global fetch is used.
export async function mintDesktopCode(idToken, state, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  if (!idToken) {
    throw new DesktopConnectError(
      'Sign in required to connect the desktop app.',
      { status: 401, errorCode: 'unauthenticated' },
    );
  }
  if (!DESKTOP_STATE_RE.test(state || '')) {
    throw new DesktopConnectError('Invalid connect state.', {
      status: 400,
      errorCode: 'invalid-state',
    });
  }
  let res;
  try {
    res = await doFetch(DESKTOP_MINT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ state }),
    });
  } catch (err) {
    throw new DesktopConnectError(
      'Could not reach csvtree.pro.bd. Check your connection and try again.',
      { status: 0, errorCode: 'network-error' },
    );
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok || typeof data.code !== 'string') {
    const errorCode =
      typeof data.error === 'string' ? data.error : 'mint-failed';
    throw new DesktopConnectError(
      desktopConnectErrorMessage({ errorCode }),
      { status: res.status, errorCode },
    );
  }
  return {
    code: data.code,
    expiresInSec: Number(data.expiresInSec) || CODE_TTL_FALLBACK_SEC,
  };
}

// Open the deep link. In a browser this hands off to the OS handler
// for csvtree:// — if the app is not installed the link does nothing,
// which is why the card always offers the installer download first.
export function openDesktopAuthUrl(url, win) {
  const target =
    win || (typeof window !== 'undefined' ? window : null);
  if (!target || !target.location) {
    throw new DesktopConnectError('Cannot open the desktop app from here.', {
      status: 0,
      errorCode: 'no-window',
    });
  }
  target.location.href = url;
  return url;
}

// The desktop bridge, when the site runs inside the desktop renderer
// (preload exposes window.electronAPI.auth: getState / onAuthState).
// In a plain browser this is null — the card then just waits for the
// user to confirm, and never pretends to know the desktop state.
export function getDesktopAuthBridge(win) {
  const target =
    win || (typeof window !== 'undefined' ? window : null);
  if (!target || !target.electronAPI || !target.electronAPI.auth) return null;
  return target.electronAPI.auth;
}

// Public desktop session state ({ signedIn, email, displayName, plan,
// credits, expiresAt }) or null when there is no bridge / no session.
export async function readDesktopAuthState(win) {
  const bridge = getDesktopAuthBridge(win);
  if (!bridge || typeof bridge.getState !== 'function') return null;
  try {
    return await bridge.getState();
  } catch {
    return null;
  }
}

// Subscribe to desktop auth-state changes; returns the desktop's
// unsubscribe function, or null when there is no bridge.
export function subscribeDesktopAuthState(listener, win) {
  const bridge = getDesktopAuthBridge(win);
  if (!bridge || typeof bridge.onAuthState !== 'function') return null;
  try {
    return bridge.onAuthState(listener) || null;
  } catch {
    return null;
  }
}
