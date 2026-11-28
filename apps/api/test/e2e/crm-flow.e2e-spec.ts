// End-to-end flow against a real PostgreSQL database (DATABASE_URL). Run: npm run test:e2e
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';
import { setupApp } from '../../src/setup';

describe('CRM flow (e2e)', () => {
  let app: INestApplication;
  let admin: any;
  const email = `e2e-${Date.now()}@test.local`;
  const H = { 'X-Requested-With': 'OpenCRM' };

  beforeAll(async () => {
    process.env.ALLOW_REGISTRATION = 'true';
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    setupApp(app);
    await app.init();
    admin = request.agent(app.getHttpServer());
    await admin.post('/api/auth/register').set(H).send({ orgName: 'E2E Org', name: 'E2E Admin', email, password: 'Passw0rdTest' }).expect(201);
  });
  afterAll(async () => { await app.close(); });

  it('rejects unauthenticated access', async () => {
    await request(app.getHttpServer()).get('/api/leads').expect(401);
  });

  it('runs lead -> convert -> opportunity -> stages -> won -> reports', async () => {
    const lead = (await admin.post('/api/leads').set(H).send({ firstName: 'Test', lastName: 'Lead', company: 'Acme', email: 'x@acme.test', source: 'Referral' }).expect(201)).body;
    expect(lead.score).toBeGreaterThan(0);

    const me = (await admin.get('/api/auth/me').expect(200)).body;
    await admin.post(`/api/leads/${lead.id}/assign`).set(H).send({ ownerId: me.user.id }).expect(201);

    const conv = (await admin.post(`/api/leads/${lead.id}/convert`).set(H).send({ createOpportunity: true, amount: 5000 }).expect(201)).body;
    expect(conv.accountId && conv.contactId && conv.opportunityId).toBeTruthy();

    await admin.post(`/api/leads/${lead.id}/convert`).set(H).send({}).expect(400); // already converted

    const stages = (await admin.get('/api/opportunity-stages').expect(200)).body.data;
    const won = stages.find((s: any) => s.isWon);
    const moved = (await admin.patch(`/api/opportunities/${conv.opportunityId}`).set(H).send({ stageId: stages[2].id }).expect(200)).body;
    expect(moved.probability).toBe(stages[2].probability);
    const closed = (await admin.patch(`/api/opportunities/${conv.opportunityId}`).set(H).send({ stageId: won.id }).expect(200)).body;
    expect(closed.closedAt).toBeTruthy();

    await admin.post('/api/activities').set(H).send({ subject: 'Call back', type: 'Call', relatedType: 'leads', relatedId: lead.id }).expect(201);

    const rev = (await admin.get('/api/reports/revenue').expect(200)).body;
    expect(rev.rows.reduce((a: number, r: any) => a + r.revenue, 0)).toBeGreaterThanOrEqual(5000);
    const dash = (await admin.get('/api/dashboard').expect(200)).body;
    expect(dash.kpis.wonDeals).toBeGreaterThanOrEqual(1);
  });

  it('requires the CSRF header on writes', async () => {
    await admin.post('/api/leads').send({ lastName: 'NoHeader' }).expect(403);
  });

  it('enforces role permissions on the backend', async () => {
    const roles = (await admin.get('/api/roles').expect(200)).body.data;
    const ro = roles.find((r: any) => r.name === 'Read Only User');
    const inv = (await admin.post('/api/users/invite').set(H).send({ email: `ro-${Date.now()}@test.local`, roleId: ro.id }).expect(201)).body;
    const token = new URL(inv.link).searchParams.get('token');
    const reader = request.agent(app.getHttpServer());
    await reader.post('/api/auth/accept-invite').set(H).send({ token, name: 'Reader', password: 'Passw0rdTest' }).expect(201);
    await reader.get('/api/leads').expect(200);
    await reader.post('/api/leads').set(H).send({ lastName: 'Nope' }).expect(403);
    await reader.get('/api/users').expect(403);
  });
});
