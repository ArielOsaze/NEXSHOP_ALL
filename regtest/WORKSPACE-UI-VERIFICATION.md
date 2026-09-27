# NexShop workspace and topup verification

## Run

From repository root (installed Chrome and backend puppeteer-core required):

```
node regtest/admin-workspace-matrix.js
node regtest/qa_topup_buyer_flow_browser.js
node regtest/run-workspace-regressions.js
node regtest/qa-workspace-live.js after
```

## Scope and results before deployment

- 19 admin views inventoried, including their controls, forms and tables, in `admin-redesign-artifacts/feature-matrix.json`.
- 86 fixture UI checks passed, 0 failed: desktop navigation, mobile document overflow, staff denial of four admin-only views, menu search, overview task links, product form opening, product read failure, zero mutation requests, runtime exceptions and unknown fixture routes.
- Fixture requests: zero unknown routes, zero mutations. Real Bootstrap is used by the matrix (the older screenshot-only harness stubs Bootstrap and is not action evidence).
- Topup browser flow passes: four stages, nominal selection, unavailable nominal, invalid destination focus, retained input/payment when moving back, unavailable payment recovery, correct review total, zero order requests.
- Adjacent contracts: 14 pass, 1 fail. `sim31_admin_rbac_approval_dashboard.js` fails on an obsolete login-notification text assertion. Same failure reproduced in detached baseline worktree at `567325e`; no backend files changed.
- JavaScript syntax and `git diff --check` passed.

## Coverage boundaries

Navigation/layout success is NOT an assertion that every feature's save endpoint works. All per-view controls are enumerated in the machine-readable inventory; save/delete/upload/send/publish/approval/deposit operations were deliberately not executed. Sensitive Users view remains PIN gated. Full authenticated production verification requires an authorized session and is blocked in this run. No passwords, PINs, OTPs, orders, debits, messages or financial tickets were submitted.

Fixtures include populated products, notifications, sales statistics, orders and reseller tiers, plus explicit empty results for promotions, editorial, ratings, approvals and music. They are synthetic test data, not production records. Exact requests and response gaps are retained alongside the matrix. Charts/providers/database writes are not asserted by navigation checks.

## Changes

Topup now follows nominal → destination → payment → review. Names are no longer line-clamped, prices remain API-derived, unavailable options are disabled, input errors receive focus, and previous-step values remain intact. Storefront hero/catalog content is hidden only while the topup detail is open.

Admin navigation is expanded, task-grouped, Indonesian-labelled and searchable without overriding RBAC visibility. Topup inventory moved to Catalog. Operational shortcuts lead the overview, metrics are explicitly labelled as catalog snapshot rather than revenue, recent activity precedes AI/health utilities, and all sidebar navigation shares the existing switchView path. Existing view IDs, modules, forms, auth/PIN and backend endpoints remain intact. Tables/forms and mobile AI action wrapping use the existing design tokens.

## Evidence

- Before admin: `admin-redesign-artifacts/before-admin-desktop.png`, `before-admin-mobile.png`.
- After admin: `admin-redesign-artifacts/workspace-admin-desktop.png`, `workspace-staff-desktop.png`, per-view mobile screenshots.
- Topup fixture: `artifacts/topup-redesign/before-mobile.png`, `after-mobile.png`, `after-mobile-review.png`, `after-desktop.png`.
- Production before/after: `admin-redesign-artifacts/live-{before,after}-topup-{390,1440}.png` and `live-{before,after}.json`.
- A full-page screenshot of a fixed modal backdrop ends at the viewport edge; this is not evidence of a backdrop defect. Matrix closes the secure Users PIN modal before screenshots of other views.
