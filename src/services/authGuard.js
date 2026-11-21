// Pure auth-guard decision for protected routes (PLAN3).
// No React, no browser APIs — safe to unit-test in Node.
// ProtectedRoute.jsx is a thin wrapper around this: it renders a
// spinner while loading, redirects while signed out, and renders its
// children once signed in. The redirect target is caller-chosen so
// the API Hub can send signed-out visitors to /login while other
// protected pages keep the historic '/' destination.
export function resolveAuthRedirect({ loading, currentUser, redirectTo }) {
  if (loading) return { state: 'loading' };
  if (!currentUser) {
    return { state: 'redirect', to: redirectTo || '/' };
  }
  return { state: 'allow' };
}
