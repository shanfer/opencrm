# Tasks

## Next (first run)
- [ ] `npm install`, `npm run db:generate`, fix any TypeScript errors in `apps/api` and `apps/web`
- [ ] `npm run db:migrate -- --name init` and commit `apps/api/prisma/migrations`
- [ ] `npm test` and `npm run test:e2e`; fix failures
- [ ] Walk through the manual checklist below and record results here
- [ ] Set `typescript.ignoreBuildErrors` to `false` in `apps/web/next.config.js`

## Manual test checklist
- [ ] Register, log in, log out; forgot/reset password (link in API log); verify email
- [ ] Invite a Read Only user; confirm they cannot create or edit anything and cannot open Settings
- [ ] Rep user sees only own leads; manager sees all
- [ ] Create lead, import CSV, export CSV, assign, convert (with opportunity)
- [ ] Drag an opportunity across the board; check probability, closed date, history
- [ ] Add products to an opportunity; create a quote, check totals, download PDF
- [ ] Create a task due in the past; within 5 minutes the overdue notification arrives
- [ ] Create a custom field and a custom object; use both
- [ ] Edit a workflow rule; check the execution log
- [ ] Dashboard and every report with date filters

## Manual test checklist: second wave
- [ ] Settings -> Organization: set base currency, add USD/EUR rates; create a USD opportunity; dashboard total is converted
- [ ] Send an email from a lead (SMTP not set: marked "logged only" and visible in the Emails tab); try a template with {{firstName}}
- [ ] Leads list: filter, "Save view", reload, pick the view; share one as admin
- [ ] Reports -> Report builder: count leads by source, sum opportunity amount by stage; save; open from the Reports list
- [ ] Create two leads with the same email: warning appears; Duplicates page merges them and moves activities
- [ ] Settings -> Lead queues + Web forms: create both, open the hosted form link, submit, lead appears assigned in turn
- [ ] Profile -> enable two-factor; log out and in with a code; test a recovery code; disable again
- [ ] Forecast: set quotas for the quarter; check Closed/Commit/Best case numbers
- [ ] Switch language to Arabic: layout flips, sidebar on the right, forms usable
- [ ] Roles page shows the new permission rows (email, forecast, forms, duplicates)

## Backlog
- [ ] Row-level security and a Redis-backed job queue
- [ ] SSE notifications, report builder, CSV import for all objects
- [ ] Frontend unit tests and Playwright E2E
- [ ] Translate the remaining screens to Arabic; live exchange rates
- [ ] Email integration (send/receive), calendar view for activities
- [ ] Screenshots, API client generation from OpenAPI
