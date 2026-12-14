# OpenCRM – Technical Audit & Implementation Plan

Status: planning only. No feature code has been written for this plan yet.
Input: "CRM Market Research, Pain Point Analysis & Product Enhancement Report" (Dec 2026).

## 1. What exists today (verified in the code)

| Area | State | Evidence |
|---|---|---|
| Core CRM (leads, accounts, contacts, opportunities, activities, campaigns, products, quotes) | Working; user-tested in Docker | `apps/api/src/crm`, `crud` |
| RBAC + scope (own/team/all), enforced in API | Working | `common/perms.ts` |
| Multi-tenancy | `organizationId` on every table, enforced in app code only. **No Postgres RLS, no automated isolation test.** | `prisma/schema.prisma` |
| Workflow engine | Triggers on record events; actions: assign_owner, create_task, notify, update_field; cron overdue/reminder checks | `workflow/` |
| Email | **Send-only** via SMTP + `EmailLog`. No inbound sync. | `mail.service.ts`, `extras/email.controller.ts` |
| Activity timeline | Per-record activities + email log shown in tabs. Not a unified timeline. | `record-detail.tsx` |
| Duplicates | Detect/merge exists (rule-based) | `lib/dedupe.ts`, `extras/duplicates` |
| Forecast | Weighted-stage forecast + quotas | `lib/forecast.ts` |
| Lead scoring | Rule-based | `lib/lead-score.ts` |
| Reports | 7 canned + custom builder + saved views | `report-engine.ts` |
| Security | Cookie sessions, CSRF header, 2FA TOTP, Google/Microsoft SSO, audit log | `auth/` |
| AI | **None.** No LLM client or dependency anywhere. | grep |
| Integrations | Webhooks/Calendar/WhatsApp/Gmail/Outlook: **none**. Public web-to-lead forms exist. | grep |
| Tests | 27 pure-logic unit tests pass. API e2e written, never run. No frontend tests. | `test/` |
| Gaps known | No committed Prisma migration; no Redis/queue; notification polling; `ignoreBuildErrors` on in web | `DEVELOPMENT_STATUS.md` |

Already done, so NOT to be rebuilt: duplicates, forecast, lead score, workflows, RBAC, saved views, 2FA/SSO, multi-currency.

## 2. Gaps against the report (priority order)

1. Smart follow-up engine – partial (overdue/reminder cron exists; no inactivity detection, no sequences, no escalation, no suggestions).
2. Unified customer timeline – missing (data is split across Activity, EmailLog, Audit).
3. Inbound email sync (Gmail/Outlook) – missing; the biggest manual-entry reducer.
4. Deal risk / opportunity health – missing (can be rule-based, no AI needed).
5. AI layer – missing entirely.
6. Webhooks / API keys – missing.
7. Calendar, WhatsApp – missing.
8. Foundation items – migrations, RLS or isolation tests, e2e run, frontend tests.

## 3. Key decisions (need owner input)

- **LLM provider and hosting.** AI needs an API key and sends customer data to a third party. Options: bring-your-own key per organization (recommended for a self-hosted open-source product), or a local model via an OpenAI-compatible endpoint. AI stays optional and off by default.
- **Email sync scope.** Gmail API and Microsoft Graph require OAuth apps registered by each self-hoster (or by you). Needs a decision; IMAP is the simpler universal fallback.
- **SaaS readiness (Phase 5)** conflicts with the "free, self-hosted" positioning if billing is added. Treat as optional and later.

## 4. Implementation plan

Rules from the report kept: no rewrite, no stack change, preserve DB/API, additive migrations only, AI never writes records without user approval, AI answers cite the CRM records they used, every phase ships with tests.

### Phase 1 – Foundation (1–2 weeks)
- Commit the first Prisma migration (baseline from current schema) so upgrades are safe.
- Run the API e2e suite in CI against Postgres; fix what it finds; stop CI showing a false red.
- Add tenant-isolation tests: user of org A cannot read/update/delete org B records, for every resource.
- Turn off `ignoreBuildErrors` (type-check currently passes).
- Add Playwright smoke tests (login, create lead, move deal).

### Phase 2 – Productivity, rule-based (2–3 weeks) – highest value, no AI cost
- `TimelineEvent` view/endpoint merging activities, emails, stage changes, notes per record; one timeline UI component.
- Follow-up engine: inactivity thresholds per org, `FollowUpRule` + sequences, "Today" page (who to contact, overdue, quotes awaiting reply, deals near close date), escalation notification to manager.
- Deal health score (days since last touch, stage age, overdue tasks, close date passed, no next step) with the reasons shown.
- Completeness score for records; show missing fields.
- Dashboard "needs attention" widget.

### Phase 3 – Integrations (3–4 weeks)
- Outbound webhooks with HMAC signing, retries, delivery log; API keys.
- Inbound email: IMAP first, then Gmail/Graph OAuth; match messages to contacts by address; store as timeline events.
- Calendar read sync -> meeting activities.
- WhatsApp Business: deferred until a provider and number are chosen.

### Phase 4 – AI (3–4 weeks, after Phase 2 data exists)
- Provider-agnostic `AiService`, org-level opt-in, own key, per-org usage log.
- Customer summary on record page, built only from retrieved records, with links to sources.
- Meeting notes -> summary, actions, proposed tasks shown as a draft the user approves.
- Natural-language questions via a fixed set of read-only, permission-scoped query tools (not free SQL), results listed with record links.
- Evaluation set of questions with known answers to catch hallucination.

### Phase 5 – SaaS readiness (optional)
Postgres RLS, usage limits, backups docs, monitoring; billing only if you decide to offer a hosted version.

## 5. Success metrics (from the report) and how each is measured
Overdue follow-ups per user, inactive-deal count, % complete records, emails synced vs failed, workflow success rate, weekly active users, AI suggestion accept rate. Phase 2 adds the counters needed for these.

## 6. Recommended first build
Phase 1 + Phase 2 timeline and follow-up engine. They deliver most of the report's critical items without AI cost or third-party approvals.
