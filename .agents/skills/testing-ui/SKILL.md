# Testing: Microstock Metadata Generator UI

## Project Overview
React 19 CRA app with Tailwind CSS, Firebase Auth (email/password + Google OAuth), and Firestore database persistence.

## Local Dev Setup
```bash
cd /path/to/microstock-metadata-generator
npm install
PORT=3001 npx react-scripts start
```
- Default port 3000 may conflict with other services (e.g., monorepo Vite server). Use `PORT=3001` or another available port.
- The app uses `react-scripts` (CRA), not Vite.

## Firebase Auth Testing

### Prerequisites
Before testing signup/login flows, the following must be enabled in the [Firebase Console](https://console.firebase.google.com):
1. **Authentication → Sign-in method → Email/Password** — must be enabled
2. **Authentication → Sign-in method → Google** — must be enabled
3. **Firestore Database** — must be created (test mode for development)

If these are not enabled, signup/login attempts will return generic error messages like "Failed to create account. Please try again." or "Failed to sign in. Please try again." — this is expected behavior, not a code bug.

### Firebase Project
The app is configured for the `csvtree` Firebase project. Config is in `src/firebase/config.js` with hardcoded defaults and environment variable overrides.

### Devin Secrets Needed
No secrets required for UI testing — Firebase client config is embedded in the code. For full auth testing, the Firebase Console must have auth providers enabled (this is a Firebase Console setting, not a secret).

## Test Flows

### What Can Be Tested Without Firebase Auth Enabled
- Protected route redirect: `/` → `/login` when unauthenticated
- Login ↔ Signup page navigation via links
- Signup client-side validation: password mismatch ("Passwords do not match"), short password ("Password must be at least 6 characters")
- Password visibility toggle (eye icon)
- Error handling: both signup and login show red error banners for Firebase errors
- Form state preservation after errors (fields not cleared)
- Button re-enables after error (not stuck in loading)

### What Requires Firebase Auth Enabled
- Full signup → dashboard redirect
- User avatar showing display name initial
- Topbar dropdown with user name/email
- Sign out → redirect to login
- Re-login with created credentials
- Firestore settings persistence (slider/toggle values saved per user)
- Google OAuth popup flow

## Routes
- `/login` — Login page
- `/signup` — Signup page
- `/` — Dashboard (protected, redirects to `/login` if unauthenticated)
- `/*` — Redirects to `/`

## Key Components
- `src/pages/Login.jsx` — Email/password + Google login
- `src/pages/Signup.jsx` — Registration with name, validation
- `src/pages/Dashboard.jsx` — Main app with Firestore sync
- `src/components/auth/ProtectedRoute.js` — Auth guard
- `src/contexts/AuthContext.js` — Auth state management
- `src/components/Topbar.jsx` — User avatar + sign out dropdown
- `src/components/Sidebar.jsx` — Mode/slider/toggle settings
- `src/components/PlatformSelector.jsx` — Platform pill buttons

## Known Issues
- Port 3000 may be occupied by the monorepo's Vite dev server if both projects exist on the same machine. Always check with `ss -tlnp | grep 3000` before starting.
- The monorepo at `/home/ubuntu/repo-clone/` runs a different login UI on port 3000 — make sure you're testing the correct project.
