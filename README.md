# OpenCRM
![Dashboard](docs/screenshots/dashboard.png)
![Pipeline](docs/screenshots/pipeline.png)
Open-source, self-hostable CRM (MIT) covering the core of a sales-cloud style workflow: leads, accounts, contacts, opportunities with a Kanban pipeline, activities, campaigns, products, quotes with PDF, dashboards and reports, custom fields and objects, a rule-based workflow engine, role-based access control and audit logging.

> **Status: first complete code drop, not yet run end to end.** The code was written without the ability to install dependencies or start the app. Only the pure business-logic tests (quote maths, CSV safety, scoring, workflow conditions, permission scoping) have been executed. Expect to fix some compile or runtime errors on first run. See [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).

## Stack
Next.js 14 (App Router) · React · TypeScript · Tailwind CSS · Recharts · NestJS 10 · Prisma 5 · PostgreSQL 16 · Swagger/OpenAPI · Docker Compose · GitHub Actions · Jest.

## Quick start with Docker
```bash
cp .env.example .env            # set POSTGRES_PASSWORD (required)
docker compose up --build
# optional demo data (the container runs with NODE_ENV=production, so SEED_FORCE is needed)
docker compose exec -e SEED_FORCE=true api npm run seed
```
Open http://localhost:3000. API docs: http://localhost:4000/api/docs.

Demo logins after seeding (password `Demo12345`): `admin@demo.test`, `manager@demo.test`, `rep1@demo.test`, `rep2@demo.test`, `marketing@demo.test`, `readonly@demo.test`. Change or delete them before any real use. Or just click **Create one** on the login page to register your own organization.

## Local development
```bash
docker compose up -d db                       # PostgreSQL only
cp .env.example apps/api/.env                 # then edit DATABASE_URL to match POSTGRES_* values
npm install
npm run db:generate
npm run db:migrate -- --name init             # creates and applies the first migration; commit apps/api/prisma/migrations
npm run db:seed                               # optional demo data
npm run dev:api                               # http://localhost:4000
npm run dev:web                               # http://localhost:3000
```
Emails (verification, password reset, invitations) are printed to the API log unless `SMTP_HOST` is set.

## Tests
```bash
npm test            # unit tests (no database needed)
npm run test:e2e    # API flow tests, needs DATABASE_URL pointing at a throw-away database
```

## What is in the box
| Area | Notes |
|---|---|
| Auth | Register (creates org + admin), login, logout, server-side sessions (HttpOnly cookie), email verification, password reset, invitations, change password |
| RBAC | 5 default roles, editable permission matrix per resource and action, own/team/all record scope enforced in the API, teams |
| Leads | CRUD, CSV import/export, assignment, scoring, conversion to account + contact + opportunity, history |
| Accounts / Contacts | CRUD, related lists, custom fields, CSV export |
| Opportunities | CRUD, stage path, drag-and-drop Kanban, products with pricing, history |
| Activities | Tasks, calls, meetings, emails, follow-ups, due dates, reminders, overdue detection, linked to any record |
| Campaigns | CRUD, members (leads/contacts), status, performance and ROI |
| Products / Quotes | Catalogue, quotes with line items, discount, VAT, totals, status, PDF |
| Reports | Leads, conversion, opportunities, sales, revenue, activities, performance, date filters, CSV export |
| Platform | Custom fields (10 types), custom objects, workflow rules (conditions + actions + log), global search, in-app notifications (polling), attachments, audit log |
| Email | Send email from a lead/contact/account/opportunity (SMTP), templates with merge fields, preview, email log, logged as an Email activity. Send-only: no inbound mailbox sync yet |
| Saved views and report builder | Save/share list filters; build custom reports (group by, count/sum/average, filters), save and share them, CSV export |
| Duplicates | Warning when creating leads/contacts/accounts; duplicate finder (email, phone, name, website) and merge that moves activities, files, campaign memberships and related records |
| Web-to-lead and queues | Public forms (hosted page, iframe or plain HTML), spam honeypot + rate limit, assignment to a user or a round-robin queue; queues also usable in workflow rules |
| Sign-in security | Two-factor authentication (authenticator app + recovery codes), Google and Microsoft sign-in (existing users only) |
| Forecasting | Quotas per user and period, forecast by Closed / Commit / Best case / Pipeline with attainment |
| Multi-currency and Arabic | Per-deal and per-quote currency, exchange rates in settings, all totals shown in the base currency; English/Arabic interface with right-to-left layout (core screens translated; see status) |

## Optional configuration
- `APP_SECRET`: key used to encrypt two-factor secrets. If empty, one is derived from `DATABASE_URL`. Set your own random value for production.
- Google / Microsoft sign-in: set `GOOGLE_CLIENT_ID/SECRET` and/or `MICROSOFT_CLIENT_ID/SECRET/TENANT_ID` (see `.env.example`). Redirect URIs: `<APP_URL>/api/auth/sso/google/callback` and `<APP_URL>/api/auth/sso/microsoft/callback`. Only people who already have an OpenCRM account can sign in this way. Microsoft requires a specific tenant ID.
- Email sending needs `SMTP_HOST` (and credentials). Without it, emails are only written to the API log and marked "logged only".
- Web-to-lead forms are served from your own site; to use them on a public website, OpenCRM must be reachable from the internet over HTTPS.

## Upgrading an existing install
Pull the new code and run `docker compose up --build`. The schema gains new tables and columns (the entrypoint runs `prisma db push`), and new permission entries are added automatically to the built-in roles at start-up. Review **Settings → Roles** afterwards.

## Security notes
- Permissions are enforced in the API (`CrudService` and per-controller checks), never only in the UI.
- Every tenant table carries `organizationId`; all queries are scoped by it and references are validated against the organization.
- Session cookies are HttpOnly + SameSite=Lax; state-changing requests require `X-Requested-With: OpenCRM` (CSRF defence). Set `COOKIE_SECURE=true` behind HTTPS.
- Passwords hashed with bcrypt (cost 12); reset/verify/invite tokens are random and stored hashed.
- Rate limiting via `@nestjs/throttler` (stricter on auth endpoints). CSV exports neutralise spreadsheet formulas. Uploads are stored outside the web root and always served as downloads.
- Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## Deviations from the Phase 0 design
Redis/BullMQ not used (cron + in-process events instead), Postgres row-level security not enabled (application-level tenant scoping only), PDF via `pdfkit` instead of headless Chromium, notifications by polling instead of SSE, npm workspaces instead of pnpm/Turborepo, UI primitives written by hand in shadcn style rather than generated with the shadcn CLI, no shared Zod package yet. See `docs/architecture.md`.

## License
MIT, see [LICENSE](LICENSE). No code from Salesforce, Twenty, EspoCRM or SuiteCRM is used.
