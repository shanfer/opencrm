# Contributing
1. Fork and create a branch. 2. Run `npm install`, start Postgres (`docker compose up -d db`), copy `.env.example` to `apps/api/.env`.
3. Add or update tests. Every new endpoint must enforce permissions in the API and scope queries by `organizationId`.
4. Run `npm test` (and `npm run test:e2e`) before opening a pull request. 5. Update `CHANGELOG.md` and docs.

Do not copy code from AGPL/GPL projects (Twenty, EspoCRM, SuiteCRM) or from any proprietary product. Never commit secrets.
New resources: add a schema and config in `apps/api/src/crud/resources.ts`, register `makeCrudController` in a module, and add a UI definition in `apps/web/src/lib/resources.tsx`.
