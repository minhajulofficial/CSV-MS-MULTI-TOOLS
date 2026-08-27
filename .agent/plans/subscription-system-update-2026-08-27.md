# CSV Tree — Subscription System Update — Plan (2026-08-27)

## 1) Objective (from spec)
- Remove **Startup** (already 0 hits) and **Business** (`src/services/userService.js:551`, `src/pages/AdminPanel.jsx:688`, `src/utils/pricing.js:18`, `firestore.rules:26-28` tier map) as hard-coded plans.
- Make **Admin Panel → Pricing tiers** the single source of truth for website subscription plans. No hard-coded pricing logic in frontend, backend, or DB.
- Preserve historical invoices/subscriptions when admin edits/deactivates a plan (snapshot).
- Professional SaaS UX: pricing cards, dashboard, history, invoices, reminders, lifetime, access control.

## 2) Current State Audit (key findings)
- **Pricing source:** `settings/app` doc (`src/services/userService.js:430` `DEFAULT_SETTINGS.prices = {starter, pro, business}` + `freePlan`) + `settings/extension` + `firestore.rules:125` `read:true, write:isAdmin`. Merge logic `userService.js:897` `mergeSettings()` + `saveAppSettingsWithPricingDiff()` uses `deleteField()` for removed slugs. Utils `src/utils/pricing.js:22` `normalizePricePlan`, `sortedPriceEntries`, `isValidPlanId`.
- **Frontend:** `src/pages/Pricing.jsx:72` `paidTiers = sortedPriceEntries(prices)`, `tiers=[freePlan, ...paidTiers]` renders cards; FAQ `Pricing.jsx:247` mentions Business; `Landing.jsx:581` PricingTeaser; `Topbar.jsx:83` link.
- **Admin:** `src/pages/AdminPanel.jsx:828` payments approve → `grantCredits + setUserPlan`; `PricingTiersEditor.jsx:39` add/remove with `isValidPlanId`, `order`, `highlight`, `perMonth`. `AdminPanel.jsx:337` `togglePlan` cycles `['free','starter','pro','business']`.
- **User subscription store:** `users/{uid}.plan` + `credits` (`firestore.rules:36`), `ensureUserDoc()` `userService.js:152`, `computeCreditResetPatch()` monthly `set` vs `add`. No `subscriptions` collection; plan is a single field.
- **Payments:** `payment_requests/{id}` manual bKash/Nagad `PaymentModal.jsx` → `userService.js:939` `submitPaymentRequest`. Admin approves.
- **No Startup plan** (0 hits). Business is hard-coded in 3 places + tier mapping `userService.js:837` `TIER_PLAN_IDS=['free','pro']` + `photoroom` etc. — must generalize.

## 3) Target Architecture

### 3.1 Single Source of Truth
- `settings/app.prices` remains authoritative but **no code may enumerate plan IDs**. Every UI/service must iterate `sortedPriceEntries(settings.prices)`; `freePlan` is also a pricing tier (id `free`) with `active` flag, not a separate `freePlan` object (migrate on read).
- `src/utils/pricing.js:22` stays central normalizer; add `isActivePlan`, `filterActiveTiers`, `getPlanById`. Remove hard-coded `business` references.

### 3.2 Collections (Firestore)
- Keep `settings/app` + `settings/extension` for global pricing. Add **`settings/pricing_migration_version`** marker for one-time cleanup.
- New collections (all `firestore.rules` admin/write, owner read):
  - `pricing_plans/{planId}` — **definition** (if we keep inline `settings/app.prices`, this is optional; spec lists `pricing_plans` — we keep `settings/app.prices` as the collection to avoid migration, but mirror to `pricing_plans` for queryability if needed. Decision: **stay on `settings/app.prices`** to avoid re-index, add `pricing_plans` only if admin needs per-plan doc queries; else treat `settings/app.prices` as the collection).
  - `subscriptions/{subId}` — fields: `id, userId, planId, planName (snapshot), planPrice, currency, billingType (monthly/yearly/lifetime), billingDurationDays, startAt, endAt, status (active/expiring_soon/expired/cancelled/lifetime), paymentId, invoiceId, amountPaid, currencyPaid, createdAt, updatedAt, isLifetime, history[]`. Index `userId+status+endAt`.
  - `payments/{payId}` — keep `payment_requests` but rename conceptually to `payments`; fields: `id, userId, planId, amount, currency, method, providerTrxId, status (pending/paid/failed/refunded), invoiceId, createdAt, paidAt`. Migrate `payment_requests` → `payments` or keep alias.
  - `invoices/{invId}` — fields: `id (INV-2026-000123), userId, userName, userEmail, planId, planName, periodStart, periodEnd, amount, currency, paymentId, transactionId, paymentMethod, status, createdAt, pdfUrl`. Auto-increment via `settings/counters`.
  - `subscription_events/{eventId}` — audit: `subscriptionId, userId, type (created/extended/cancelled/revoked/lifetime_granted), fromPlan, toPlan, actor (admin uid), at, note`.

### 3.3 Pricing Tier Model
```
pricing_plans[planId] = {
  id, name, description, price, currency, billingType, billingDurationDays,
  features[], active, displayOrder, icon, highlight, cta, perMonth (legacy → billingType),
  createdAt, updatedAt
}
```
- Validator: `isValidPlanId` already `^[a-z0-9][a-z0-9_-]{0,31}$` `pricing.js:74`.
- `active=false` hides from `Pricing.jsx` (`filterActiveTiers`) but preserves history.

### 3.4 Subscription Lifecycle
- **Purchase:** `createSubscription({userId, planId})` → snapshot `planName/price`, `startAt=now`, `endAt = addDays(startAt, billingDurationDays)` or `null` if lifetime, `status=active`, create `payment` + `invoice`, set `users/{uid}.plan = planId` (for backward-compat gate) + write `subscriptions` doc.
- **State evaluation (central helper `src/services/subscriptionService.js`):**
  ```
  if isLifetime → Lifetime/Active
  else if now < endAt → Active (if endAt - now <= 7d → Expiring Soon)
  else → Expired
  ```
  Never trust stored `status` alone; recompute on read + via scheduled job.
- **Expiry job:** Vercel Cron `api/cron/expire-subscriptions.js` daily 02:00 UTC scans `subscriptions where status=active && endAt < now` → set `expired`, revoke `users/{uid}.plan` if that sub is current. Also `useToolGate` checks `endAt` live, so delayed cron never grants access.
- **Lifetime:** `isLifetime=true, endAt=null, status=lifetime`, never expires, admin assign/revoke via `isLifetime` toggle.

## 4) Admin Panel — Pricing Management
- **File:** `src/components/admin/PricingTiersEditor.jsx:9` — keep, remove Business-specific text, make generic. Ensure `id` immutable `pricing.js:180`, `displayOrder` drag, `active` toggle, `billingType` select (Monthly/Yearly/Lifetime/custom days), `highlight`, `icon` picker `pricing.js:7`.
- **File:** `src/pages/AdminPanel.jsx:582` — remove hard-coded `togglePlan` list, replace with `sortedPriceEntries(settings.prices)` dynamic cycle; remove `business` stats cards `AdminPanel.jsx:628`; add **Pricing / Subscription Plans** dedicated tab (already exists via PricingTiersEditor, just surface).
- **User Subscription Management tab (new `src/components/admin/UserSubscriptionManager.jsx`):** table `users + subscriptions` (current plan, status, start/end, payment, invoice), actions: Assign/Extend/Change Plan/Cancel/Grant Lifetime/Revoke Lifetime/Manual subscription (no gateway). All actions write `subscription_events`.

## 5) User Dashboard
- **New route:** `/dashboard/subscription` (or extend `src/pages/Credits.jsx` + new `src/pages/DashboardSubscription.jsx`), gated by `SettingsContext`. Separate authenticated area, not marketing.
- **Sections:**
  - Current Plan card: plan, status badge, start, expiry, remaining days, features, Renew/Change Plan CTA. Lifetime → “No Expiration”.
  - Subscription History table (`src/services/subscriptionService.js: listUserSubscriptions`).
  - Invoices table + professional print/download (generate via `src/utils/invoice.js` + `INV-` counter).
  - Payment History table (status Pending/Paid/Failed/Refunded).
- **Data:** read `subscriptions where userId==uid orderBy startAt desc`, `payments`, `invoices`.

## 6) Expiry, Reminders, Auto-Cancellation
- **Expiry:** `subscriptionService.getCurrentSubscription(uid)` recomputes status each call; `useToolGate` also checks `endAt`.
- **Reminders:** `api/cron/subscription-reminders.js` daily scans `endAt in [now+1d, now+3d, now+7d]` → create `notifications/{uid}` or email via `src/services/emailService.js` (extendable). Config `settings/app.reminderDays=[7,3,1]`. Dedupe via `subscription_events` type `reminder_sent`.
- **Auto-cancel:** same cron marks `expired`, clears `users/{uid}.plan` if current.

## 7) Access Control & Security
- Move `useToolGate` from `plan`-string check to `subscriptionService.canAccessTool(uid, toolId)` → reads current subscription `status==active||lifetime` AND `endAt` check. Keep `firestore.rules:36` `plan` self-update blocked; new rules for `subscriptions`/`invoices`:
  ```
  match /subscriptions/{id} { allow read: isOwner(resource.data.userId) || isAdmin(); allow create/update/delete: isAdmin(); }
  match /invoices/{id} { allow read: isOwner(resource.data.userId) || isAdmin(); allow create/update: isAdmin(); }
  match /payments/{id} { allow read: isOwner(resource.data.userId) || isAdmin(); allow create: isSignedIn() && request.resource.data.userId==request.auth.uid; allow update: isAdmin(); }
  ```
  Frontend never decides access alone; API routes `api/ai-proxy`, `api/credits/deduct` also call `canAccessTool`.

## 8) Migration & Removal of Business/Startup
- **Grep & delete:** `userService.js:551` business block, `AdminPanel.jsx:688` Business option, `Pricing.jsx:247` FAQ line, `userService.js:837` `TIER_PLAN_IDS`, `firestore.rules:26` `userPlan()` helper, `DEFAULT_TOOLS` premium checks tied to `business`.
- **One-time migration script** `scripts/migrate-pricing-to-datadriven.js` (Vercel or local `node` with Admin SDK): read `settings/app.prices`, ensure `starter` stays, remove `business` key via `deleteField()` if present, keep historical `subscriptions` that referenced `business` (snapshot preserves name). Set `pricing_migration_version=1`.
- **Tests:** verify `sortedPriceEntries` filters `active=false`, `Pricing.jsx` renders only active tiers, `userService` `isPremium` now checks `subscriptions` active instead of `plan==='pro'||'business'`.

## 9) Implementation Phases & File List
**Phase 1 — Central Service & Schema (2-3 days):**
- `src/utils/pricing.js:1` add `filterActiveTiers`, `getActivePlans`, deprecate hard-coded business.
- `src/services/subscriptionService.js` **NEW** — `createSubscription`, `extendSubscription`, `cancelSubscription`, `grantLifetime`, `revokeLifetime`, `getCurrentSubscription`, `getSubscriptionStatus`, `listUserSubscriptions`, `generateInvoiceNumber`.
- `src/services/invoiceService.js` **NEW** + `src/utils/invoice.js` PDF/print.
- `firestore.rules:26,55,125,231` + `firestore.indexes.json:3` add indexes for `subscriptions`.
- `scripts/migrate-pricing-to-datadriven.js` + `vercel.json` crons.

**Phase 2 — Admin (2 days):**
- `src/pages/AdminPanel.jsx:582,828` refactor to use `subscriptionService`, remove business toggle, add User Subscription Manager tab.
- `src/components/admin/PricingTiersEditor.jsx:39` add `billingType`/`billingDurationDays` fields, `active` toggle UI, ensure `deleteField` on remove.
- `src/components/admin/UserSubscriptionManager.jsx` **NEW**, `src/components/admin/SubscriptionOverviewCards.jsx` **NEW** (Total Users, Active, Expired, Lifetime, Revenue, Recent Payments).

**Phase 3 — User Dashboard (2 days):**
- `src/pages/DashboardSubscription.jsx` **NEW** (Current Plan, Remaining Days, Features, History, Invoices, Payment History).
- `src/pages/Credits.jsx:4,92` keep Top-up but source tiers from `filterActiveTiers`; link to new dashboard.
- `src/pages/Pricing.jsx:72` switch to `filterActiveTiers`, remove Business FAQ, add Lifetime card handling.

**Phase 4 — Expiry & Reminders & Access Control (1-2 days):**
- `src/hooks/useToolGate.js:95` switch to `subscriptionService.canAccessTool`.
- `api/cron/expire-subscriptions.js` **NEW**, `api/cron/subscription-reminders.js` **NEW**, `vercel.json` crons.
- `src/services/emailService.js` extend.
- `src/contexts/AuthContext.js:112` sync `subscriptions` active status to `userDoc.plan` for backward compat.

**Phase 5 — QA & Cleanup:**
- `src/services/userService.js:551` delete Business block, `src/pages/Landing.jsx:581` PricingTeaser cap, tests for `validateDreamstime` etc. unchanged.
- E2E: create plan → appears on Pricing → purchase → subscription dates → expiry → lifetime → invoice.

## 10) Acceptance Criteria Mapping
- All 26 spec checkboxes map to files above; each bullet in §9 references the checklist item.
- `vercel.json` crons + `firestore.rules` enforce backend expiry (spec §6, §8).
- `subscription_events` ensures audit/history (§13-15).
- Mobile responsive via existing Tailwind grid in `Pricing.jsx:100`, `DashboardSubscription` same.

## 11) Risks & Mitigations
- **Historical `business` refs:** snapshot preserves; migration keeps old `subscriptions.planName='Business'` even after key removed.
- **Credit system overlap:** keep `credits` as secondary allowance, `subscriptions` as entitlements; `useToolGate` checks both.
- **Duplicate logic:** centralize in `subscriptionService`, remove scattered `plan==='pro'` checks.
- **Timezone:** store all dates as UTC `Timestamp`, display via `Intl.DateTimeFormat` with `Asia/Dhaka` as default but store UTC.

## 12) Next Step
- Approve this plan → exit Plan Mode → implement Phase 1 (service + rules + migration) first, verify `Pricing.jsx` renders only active tiers.
