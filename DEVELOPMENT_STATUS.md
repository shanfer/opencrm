# Development status

Last updated: first code drop.

## Verification level
| Item | State |
|---|---|
| Pure logic (quote totals, CSV escaping, lead scoring, workflow conditions, permission scoping, currency conversion, forecast periods, duplicate grouping, report engine, secret encryption) | **Executed and passing** (27 tests, run with Node type-stripping, same file as `apps/api/test/unit.spec.ts`) |
| Docker image build of the API (first release) | Compiled successfully after two small type fixes (reported by the user). The second-wave features have **not** been compiled |
| `npm install`, Prisma generate, TypeScript compile (API and web) | **Not run** |
| Database schema / migrations | **Not run** (no migration folder committed yet; Docker falls back to `prisma db push`) |
| API endpoints, permission enforcement, workflows | Written, **not run** (e2e test provided in `apps/api/test/e2e`) |
| Web UI | Written, **not built or opened in a browser** |
| Frontend tests, Playwright | **Not written** |

## Modules
| Module | Backend | Frontend | Tested |
|---|---|---|---|
| Auth, sessions, invites, reset, verification | written | written | no |
| Organizations, users, roles/permissions, teams | written | written | no |
| Leads (CRUD, import/export, assign, convert, scoring) | written | written | partly (scoring) |
| Accounts, Contacts | written | written | no |
| Opportunities, stages, Kanban, products | written | written | no |
| Activities, reminders, overdue detection | written | written | no |
| Campaigns, members, performance | written | written | no |
| Products, Quotes, PDF | written | written | partly (totals) |
| Dashboard, Reports, CSV export | written | written | no |
| Custom fields, custom objects | written | written | no |
| Workflow engine + log | written | written | partly (conditions) |
| Global search, notifications, attachments, audit log | written | written | no |

## Second wave (email, views/reports, duplicates, web forms, 2FA/SSO, forecast, currency, Arabic)
| Feature | Backend | Frontend | Tested |
|---|---|---|---|
| Email send/templates/log | written | written | no |
| Saved views, report builder | written | written | engine logic only |
| Duplicates check/merge | written | written | grouping logic only |
| Web forms, queues, workflow queue action | written | written | no |
| 2FA (TOTP), Google/Microsoft SSO | written | written | encryption only; SSO needs real provider credentials |
| Forecast and quotas | written | written | period/category logic only |
| Multi-currency | written | written | conversion logic only |
| Arabic / RTL | n/a | written | no |

## Known gaps
- No committed Prisma migration; no row-level security; no Redis queue.
- Notifications poll every 30 s (no SSE). Reports are a fixed set (no report builder).
- CSV import exists for leads only. Custom objects have no relations or per-object permissions.
- Arabic covers the navigation, buttons, table headings, common field labels, dashboard and login; many other screens, validation messages and dates remain English. Layout is mirrored with logical CSS properties; check each screen visually.
- Email is send-only (no inbound sync). SSO does not auto-create users. No SAML.
- Exchange rates are entered manually (no live feed); deals without a rate count 1:1.
- No screenshots, no frontend/E2E browser tests.
- `ignoreBuildErrors` is on for the web build until the first type-check pass.
