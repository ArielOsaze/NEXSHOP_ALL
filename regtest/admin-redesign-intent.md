# Admin dashboard redesign — pre-edit contract

Recorded before production UI edits on 2026-09-27.

## Owned files

- `nexshop-frontend/admin/dashboard.html`
- `nexshop-frontend/admin/css/admin-redesign.css` (extend; do not replace)
- `nexshop-frontend/admin/js/dashboard.js`
- New `regtest/admin-redesign-*` test files, fixtures, screenshots, JSON, and Markdown results

## Explicitly out of scope

- Storefront and checkout files
- Backend code, routes, schemas, and migrations
- Companion admin modules (`catalogSync.js`, `editorial.js`, `reseller.js`, `webhookRelay.js`) — inventory and exercise them, but do not edit them
- `tmp/` and `wa-gateway-server/assets/`
- Live credentials, production data, deployment, commits, and pushes

## Baseline inventory counts

Counts are derived from the current `dashboard.html` before UI edits.

| Surface | Count |
|---|---:|
| Views (`section#view-*`) | 19 |
| Sidebar destinations (`[data-view]`, unique) | 19 |
| Navigation groups | 6 |
| Buttons | 199 |
| Forms | 16 |
| Inputs | 190 |
| Selects | 32 |
| Textareas | 17 |
| Tables | 26 |

## Acceptance criteria

- Preserve all 19 views and their existing IDs, all API calls, RBAC/staff restrictions, admin Security PIN flow, auth/session behavior, dynamic-module hooks, existing actions, and the NexShop logo.
- Reorganize navigation around operator tasks and make all permitted destinations searchable.
- Add a structural dashboard overview made only from navigation/workflow shortcuts; do not fabricate operational metrics.
- Show persistent location context with breadcrumb/current-view information.
- Improve explicit loading, empty, error, permission, and setup states without hiding server errors.
- Make dense tables and forms usable at desktop and mobile widths while preserving their controls.
- Keep `admin-redesign.css` as an extension layer and retain the existing stylesheet.
- Build a local fixture HTTP server whose known routes return realistic deterministic data and whose unknown routes return explicit errors.
- Block fixture mutations while asserting that the intended HTTP method/path/payload was attempted.
- Exercise behavior in installed Chrome through `puppeteer-core`, including admin and staff variants, navigation, search, keyboard/palette behavior, mobile drawer, and representative dynamic-module actions.
- Capture before/after screenshots at desktop and mobile sizes.
- Persist a machine-readable inventory plus a Markdown matrix with source evidence, runtime status (`pass`, `fail`, or `blocked`), and programmatic totals.
- Run targeted admin regressions and relevant existing regression scripts; document the limit that fixture coverage is not live auth/database verification.
