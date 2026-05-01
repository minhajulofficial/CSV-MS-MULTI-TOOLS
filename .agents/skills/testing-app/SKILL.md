# Testing the microstock metadata generator app

A CRA (react-scripts) + Firebase Auth + Firestore app. Logged-out users see a public landing page; signed-in users see the workbench (Topbar + Sidebar + Upload card). Admin (`minhajulofficial.bd@gmail.com`) gets `/admin` and bypasses gates like `maintenanceMode`.

## Run it locally

```bash
npm install            # already cached in env
npm start              # CRA dev server on http://localhost:3000
CI=true npm run build  # production build sanity check
```

No separate backend — the local dev server talks directly to the **live Firebase project (`csvtree`)** for Auth and Firestore. Anything you do is real Firebase data unless you stub it.

## Build & lint commands worth knowing

- `CI=true npm run build` — production build with warnings-as-errors. Run before pushing.
- There is no separate `npm run lint` script; ESLint runs as part of `npm run build` (CRA-default).

## Admin & accounts

- Production admin email: `minhajulofficial.bd@gmail.com` (defined in `src/services/userService.js` as `ADMIN_EMAIL`). Password may rotate — if `admin1122` doesn't work, ask the user.
- `isAdmin(user)` is a strict email match. To test admin UI without the prod password, **temporarily widen** `isAdmin` in `userService.js` to also accept a throwaway address (e.g. `devin-test-admin@example.com`) and sign that account up via the regular Sign Up modal. Revert before committing.
- `AdminRoute` redirects non-admins to `/`.

## Settings live in Firestore — test-time pattern

Lots of behavior keys off `settings/app` Firestore doc (loaded via `getAppSettings` + live `subscribeToAppSettings` in `src/services/userService.js`). Examples: `maintenanceMode`, `signupEnabled`, `defaultCredits`, `prices`, `seo`, `brand`, `header`, `footer`, popups, ads.

To exercise a settings-gated flow without touching production Firestore:

1. Edit `src/services/userService.js` and flip the relevant `DEFAULT_SETTINGS.*` value (e.g. `maintenanceMode: true`).
2. Stub the loader/subscriber so they return `DEFAULT_SETTINGS` instead of reading Firestore:
   ```js
   export async function getAppSettings() { return DEFAULT_SETTINGS; }
   export function subscribeToAppSettings(cb) { setTimeout(() => cb(DEFAULT_SETTINGS), 0); return () => {}; }
   export async function updateAppSettings(patch) { Object.assign(DEFAULT_SETTINGS, patch); }
   ```
3. (Optional) Stub `listAllUsers()` to return `[]` if the test account lacks Firestore admin reads — otherwise the AdminPanel spams "Failed to load users." toasts that block clicks.
4. Run your tests, then `git checkout -- src/services/userService.js` to revert. Verify `git diff HEAD` is empty before pushing.

This is the cleanest way to test maintenance mode, paywall toggles, banner/ads slots, etc. without putting `settings.maintenanceMode = true` in production and locking real users out.

## Maintenance mode specifics

- Gate is in `src/pages/Dashboard.jsx`: signed-in non-admin + `siteSettings?.maintenanceMode` → wraps `MaintenanceScreen` in `Topbar` + `Footer` so user can still navigate to public routes.
- `/admin` shows an amber "Maintenance mode is ON" banner with a one-click **Disable now** button (calls `updateAppSettings({ maintenanceMode: false })`).
- Toggling maintenance ON in Admin → Settings triggers a `window.confirm` dialog.
- Public routes (`/pricing`, `/about`, `/contact`, `/welcome`) are NOT gated by maintenance.

## Credit flow gotchas

- New user signup → `ensureUserDoc` reads `settings.defaultCredits` to seed `credits` + `creditsLifetime`.
- Generation → `consumeCredits(uid, amount)` decrements. Admin is exempt (see `UploadCard`).
- Admin payment approval → `grantCredits(uid, amount)` increments both balance and lifetime.
- `firestore.rules` blocks self-increment of `credits` / `creditsLifetime` from the client. Rules must be deployed: `firebase deploy --only firestore:rules` (project `csvtree`).

## Recording GUI tests

- Maximize the Chrome window before starting the recording (`wmctrl -r :ACTIVE: -b add,maximized_vert,maximized_horz`).
- Annotate test_start / assertion (passed/failed) using `annotate_recording`.
- Toast spam can hide buttons — either dismiss them via the X button, or stub the failing call (e.g. `listAllUsers`) at source.

## Devin secrets needed

- Production admin password (`admin1122` historically, may rotate). If admin login fails, ask user — do NOT brute-force.
- No other secrets required for local dev (Firebase config is in `src/firebase/config.js` and works for unauthenticated Auth signup + own-doc Firestore writes).