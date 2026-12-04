import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Download, ExternalLink, RefreshCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  DESKTOP_RELEASES_URL,
  buildDesktopAuthUrl,
  desktopConnectErrorMessage,
  generateDesktopConnectState,
  getDesktopAuthBridge,
  mintDesktopCode,
  openDesktopAuthUrl,
  readDesktopAuthState,
  subscribeDesktopAuthState,
} from '../services/desktopConnectService';

// A minted code lives 120 s (spec §2). After that long in "waiting" the
// card says so and offers a fresh mint instead of waiting forever — the
// deep link does nothing when the app is not installed, so a stuck
// wait almost always means "not installed yet" or "code expired".
const WAIT_TIMEOUT_MS = 120 * 1000;

// "Connect desktop app" — the Settings (/api) section that links this
// signed-in web session to the CSV Tree desktop app. The button label
// matches the desktop app's own Settings screen word for word, so the
// two sides of the flow agree.
//
//   1. Download the Windows app (GitHub Releases) — the deep link
//      does nothing when the app is not installed.
//   2. I installed it — connect: mint a one-time code, open
//      csvtree://auth?code=…&state=…, show "Waiting for the desktop
//      app…" until the desktop reports signed-in (inside the desktop
//      renderer) or the code expires. A failed mint offers "try
//      again", which mints a fresh code.
export default function DesktopConnectCard() {
  const { currentUser } = useAuth();
  // idle | minting | waiting | error | connected
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [desktopEmail, setDesktopEmail] = useState('');
  const [waitExpired, setWaitExpired] = useState(false);
  const waitTimer = useRef(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (waitTimer.current) clearTimeout(waitTimer.current);
    };
  }, []);

  // Inside the desktop renderer, window.electronAPI.auth reports the
  // desktop's own sign-in state. Show "Desktop connected as <email>"
  // as soon as it says signedIn — including on first render, when the
  // app was linked in an earlier session.
  useEffect(() => {
    const applyState = (state) => {
      if (!mounted.current) return;
      if (state && state.signedIn) {
        setDesktopEmail(state.email || state.displayName || '');
        setStatus('connected');
      }
    };
    readDesktopAuthState().then(applyState).catch(() => {});
    const unsubscribe = subscribeDesktopAuthState(applyState);
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const connect = useCallback(async () => {
    if (!currentUser) return;
    setError('');
    setWaitExpired(false);
    setStatus('minting');
    try {
      // Same pattern as the tracker page: fresh Firebase ID token from
      // the signed-in user, sent as a Bearer header by the service.
      const idToken = await currentUser.getIdToken();
      const state = generateDesktopConnectState();
      const { code } = await mintDesktopCode(idToken, state);
      openDesktopAuthUrl(buildDesktopAuthUrl(code, state));
      if (!mounted.current) return;
      setStatus('waiting');
      if (waitTimer.current) clearTimeout(waitTimer.current);
      waitTimer.current = setTimeout(() => {
        if (mounted.current) setWaitExpired(true);
      }, WAIT_TIMEOUT_MS);
    } catch (err) {
      if (!mounted.current) return;
      if (waitTimer.current) clearTimeout(waitTimer.current);
      setError(desktopConnectErrorMessage(err));
      setStatus('error');
    }
  }, [currentUser]);

  const cancelWait = useCallback(() => {
    if (waitTimer.current) clearTimeout(waitTimer.current);
    setWaitExpired(false);
    setStatus('idle');
  }, []);

  const busy = status === 'minting' || status === 'waiting';

  // Inside the desktop app the card must NEVER offer "Connect desktop
  // app": that flow mints a code and opens csvtree://auth, which would
  // deep-link back into this same app in a loop. When the desktop
  // bridge is present the card shows the connected state (once the
  // desktop reports signedIn) or a short note that signing in here is
  // the connection — nothing else to link. In a plain browser
  // (no electronAPI) this is false and the render below is unchanged.
  const inDesktopApp = getDesktopAuthBridge() !== null;

  return (
    <section
      className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6"
      aria-label="Desktop app"
    >
      <h2 className="text-lg font-bold">Desktop app</h2>
      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
        Use the CSV Tree desktop app (Windows) with your account. Sign in
        here, and the site hands the app a one-time code — no password is
        ever typed into the desktop app.
      </p>

      {status === 'connected' ? (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 px-4 py-3">
          <Check
            size={18}
            className="text-green-600 dark:text-green-400 shrink-0"
          />
          <p className="text-sm font-semibold text-green-700 dark:text-green-300">
            Desktop connected{desktopEmail ? ` as ${desktopEmail}` : ''}
          </p>
        </div>
      ) : inDesktopApp ? (
        <div className="mt-4 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-4 py-3">
          <p className="text-sm font-medium">
            You are running inside the desktop app.
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5">
            Sign in here with your CSV Tree account and the app is
            connected — there is nothing else to link. The “Connect
            desktop app” step is only for a web browser.
          </p>
        </div>
      ) : (
        <ol className="mt-4 space-y-4 text-sm list-none">
          <li>
            <p className="font-semibold">1. Download the Windows app</p>
            <a
              href={DESKTOP_RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
            >
              <Download size={15} />
              Download the Windows app
              <ExternalLink size={13} />
            </a>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Free download from GitHub Releases — install it once.
            </p>
          </li>
          <li>
            <p className="font-semibold">2. I installed it — connect</p>
            {!currentUser && (
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Sign in to connect the desktop app.
              </p>
            )}
            {status === 'waiting' ? (
              <div className="mt-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-4 py-3">
                <p className="flex items-center gap-2 font-medium">
                  <RefreshCw size={16} className="animate-spin shrink-0" />
                  Waiting for the desktop app…
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5">
                  If nothing opens, the app may not be installed yet —
                  download it in step 1, then try again.
                </p>
                {waitExpired && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-1.5">
                    The code expires after 2 minutes. Try again to mint a
                    fresh code.
                  </p>
                )}
                <div className="flex gap-2 mt-3">
                  {waitExpired && (
                    <button
                      type="button"
                      onClick={connect}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                    >
                      Try again
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={cancelWait}
                    className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-xs font-semibold transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={connect}
                  disabled={!currentUser || busy}
                  className="mt-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors inline-flex items-center gap-2"
                >
                  {status === 'minting' && (
                    <RefreshCw size={16} className="animate-spin" />
                  )}
                  {status === 'minting'
                    ? 'Connecting…'
                    : 'Connect desktop app'}
                </button>
                {status === 'error' && (
                  <div className="mt-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-4 py-3">
                    <p className="text-sm font-medium text-red-700 dark:text-red-300">
                      {error}
                    </p>
                    <button
                      type="button"
                      onClick={connect}
                      className="mt-2 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors"
                    >
                      Try again
                    </button>
                  </div>
                )}
              </>
            )}
          </li>
        </ol>
      )}
    </section>
  );
}
