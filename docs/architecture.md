# Architecture (as implemented)
- `apps/api` NestJS modular monolith: `auth`, `crm` (leads, opportunities, activities, campaigns, quotes, lookups), `admin` (users, roles, teams, audit, organization, custom records), `analytics` (dashboard, reports, search), `platform` (notifications, attachments, health), `workflow` (rule engine, scheduler), shared `common` and `crud`.
- Generic CRUD: `crud/resources.ts` holds zod schema + config per resource; `CrudService` applies permission checks, record scope (own/team/all), organization isolation, reference validation, custom-field validation, hooks, audit and domain events. `makeCrudController` exposes REST routes. Controllers with literal sub-routes must be registered before generated ones.
- Authorization: permission map per role (`resource -> {actions, scope}`) in `common/perms.ts`; checked in the API only.
- Workflows: services emit `record.event`; `WorkflowService` evaluates JSON conditions (no eval) and runs actions (assign_owner, create_task, notify, update_field); events caused by workflows do not retrigger rules. Cron jobs emit overdue events and send reminders.
- Data: PostgreSQL via Prisma (`apps/api/prisma/schema.prisma`). Custom field values live in a JSON column per core table.
- `apps/web` Next.js app; `/api/*` is proxied to the API (same-origin cookies). Resource screens are driven by `src/lib/resources.tsx`.
- Deviations from the Phase 0 plan are listed in the README.
