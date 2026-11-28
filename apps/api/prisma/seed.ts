import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { bootstrapOrganization } from '../src/bootstrap/bootstrap';
import { scoreLead } from '../src/lib/lead-score';

const prisma = new PrismaClient();
const DEMO_PASSWORD = process.env.SEED_PASSWORD || 'Demo12345';

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.SEED_FORCE !== 'true') {
    throw new Error('Refusing to seed demo data in production (set SEED_FORCE=true to override).');
  }
  if (await prisma.user.findUnique({ where: { email: 'admin@demo.test' } })) {
    console.log('Demo data already present - nothing to do.');
    return;
  }
  const org = await prisma.organization.create({ data: { name: 'Demo Company', slug: 'demo-company', settings: { currency: 'AED', vatRate: 5, rates: { USD: 3.6725, EUR: 4.0, GBP: 4.7, SAR: 0.9793 } } } });
  const roles = await bootstrapOrganization(prisma, org.id);
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const mk = (email: string, name: string, role: string) =>
    prisma.user.create({ data: { organizationId: org.id, email, name, roleId: roles[role], passwordHash: hash, emailVerifiedAt: new Date() } });
  const admin = await mk('admin@demo.test', 'Alex Admin', 'System Administrator');
  const manager = await mk('manager@demo.test', 'Maya Manager', 'Sales Manager');
  const rep1 = await mk('rep1@demo.test', 'Sam Seller', 'Sales Representative');
  const rep2 = await mk('rep2@demo.test', 'Rita Rep', 'Sales Representative');
  await mk('marketing@demo.test', 'Mo Marketing', 'Marketing User');
  await mk('readonly@demo.test', 'Rey Reader', 'Read Only User');
  const team = await prisma.team.create({ data: { organizationId: org.id, name: 'Sales Team', managerId: manager.id } });
  await prisma.teamMember.createMany({ data: [rep1, rep2].map((u) => ({ teamId: team.id, userId: u.id })) });

  const accounts = [];
  for (const [name, industry, rev, emp, owner] of [
    ['Gulf Logistics LLC', 'Logistics', 12000000, 250, rep1], ['Desert Tech Solutions', 'Technology', 5400000, 80, rep1],
    ['Al Noor Trading', 'Retail', 2300000, 40, rep2], ['Marina Healthcare', 'Healthcare', 18000000, 600, rep2], ['Falcon Construction', 'Construction', 9500000, 320, manager],
  ] as const) {
    accounts.push(await prisma.account.create({ data: { organizationId: org.id, name, industry, annualRevenue: rev, employeeCount: emp, ownerId: owner.id, city: 'Abu Dhabi', country: 'UAE', website: `https://example.com/${name.split(' ')[0].toLowerCase()}` } }));
  }
  const names = [['Omar', 'Hassan'], ['Layla', 'Ibrahim'], ['Yusuf', 'Khan'], ['Nadia', 'Farouk'], ['Tariq', 'Mansour'], ['Hana', 'Saleh'], ['Karim', 'Aziz'], ['Dina', 'Rashid']];
  const contacts = [];
  for (let i = 0; i < names.length; i++) {
    const [firstName, lastName] = names[i];
    contacts.push(await prisma.contact.create({ data: { organizationId: org.id, accountId: accounts[i % accounts.length].id, firstName, lastName, email: `${firstName}.${lastName}@example.com`.toLowerCase(), jobTitle: i % 2 ? 'Procurement Manager' : 'Operations Director', ownerId: accounts[i % accounts.length].ownerId } }));
  }
  const stages = await prisma.opportunityStage.findMany({ where: { organizationId: org.id }, orderBy: { position: 'asc' } });
  const amounts = [45000, 120000, 78000, 230000, 15000, 96000, 54000, 310000];
  for (let i = 0; i < amounts.length; i++) {
    const st = stages[i % stages.length];
    await prisma.opportunity.create({
      data: {
        organizationId: org.id, name: `${accounts[i % accounts.length].name} - Deal ${i + 1}`, accountId: accounts[i % accounts.length].id, contactId: contacts[i].id,
        amount: amounts[i], stageId: st.id, probability: st.probability, ownerId: accounts[i % accounts.length].ownerId,
        expectedCloseDate: new Date(Date.now() + (i + 1) * 12 * 86400_000), closedAt: st.isWon || st.isLost ? new Date(Date.now() - i * 20 * 86400_000) : null,
      },
    });
  }
  const sources = ['Web', 'Referral', 'Event', 'Cold Call', 'Web', 'Referral'];
  const statuses = ['New', 'Contacted', 'Qualified', 'New', 'Working', 'Unqualified'];
  for (let i = 0; i < 18; i++) {
    const l = { firstName: `Lead${i + 1}`, lastName: ['Smith', 'Jones', 'Ali', 'Park', 'Silva', 'Novak'][i % 6], company: `Prospect Co ${i + 1}`, email: `lead${i + 1}@prospect.test`, phone: '+971500000' + String(100 + i), source: sources[i % 6], status: statuses[i % 6] };
    await prisma.lead.create({ data: { organizationId: org.id, ...l, score: scoreLead(l), ownerId: [rep1.id, rep2.id][i % 2] } });
  }
  const products = [['CRM Setup Package', 'SVC-001', 4500, 'Services'], ['Annual Support', 'SVC-002', 1800, 'Services'], ['Training Day', 'SVC-003', 1200, 'Training'], ['Integration Module', 'SW-010', 3200, 'Software'], ['Reporting Add-on', 'SW-020', 900, 'Software']] as const;
  for (const [name, sku, price, category] of products) await prisma.product.create({ data: { organizationId: org.id, name, sku, price, category } });
  await prisma.campaign.create({ data: { organizationId: org.id, name: 'Q4 Webinar Series', type: 'Webinar', status: 'Active', budget: 15000, expectedRevenue: 120000, actualCost: 6000, ownerId: admin.id } });
  await prisma.customFieldDef.create({ data: { organizationId: org.id, entity: 'leads', key: 'preferredLanguage', label: 'Preferred Language', type: 'dropdown', options: ['English', 'Arabic', 'French'], position: 1 } });
  for (const [subject, type, days, who] of [['Call Omar about proposal', 'Call', 1, rep1], ['Prepare demo for Desert Tech', 'Task', 3, rep1], ['Send contract draft', 'Task', -1, rep2], ['Quarterly review meeting', 'Meeting', 5, manager]] as const) {
    await prisma.activity.create({ data: { organizationId: org.id, subject, type, assigneeId: who.id, createdById: manager.id, dueAt: new Date(Date.now() + days * 86400_000), relatedType: 'accounts', relatedId: accounts[0].id } });
  }
  await prisma.emailTemplate.create({ data: { organizationId: org.id, name: 'Intro email', subject: 'Nice to meet you, {{firstName}}', body: 'Hi {{firstName}},\n\nThank you for your interest. I would love to learn more about {{company}} and how we can help.\n\nBest regards,\n{{sender.name}}' } });
  const queue = await prisma.leadQueue.create({ data: { organizationId: org.id, name: 'Inbound leads', memberIds: [rep1.id, rep2.id] } });
  await prisma.webForm.create({ data: { organizationId: org.id, name: 'Website contact form', token: 'demo-form-token-change-me', fields: [{ key: 'firstName' }, { key: 'lastName', required: true }, { key: 'company' }, { key: 'email', required: true }, { key: 'phone' }, { key: 'description', label: 'How can we help?' }], assignTo: `queue:${queue.id}`, source: 'Website' } });
  const q = `${new Date().getUTCFullYear()}-Q${Math.floor(new Date().getUTCMonth() / 3) + 1}`;
  await prisma.quota.createMany({ data: [{ organizationId: org.id, userId: rep1.id, period: q, amount: 150000 }, { organizationId: org.id, userId: rep2.id, period: q, amount: 120000 }] });
  console.log(`Seed complete. Demo logins (password "${DEMO_PASSWORD}"): admin@demo.test, manager@demo.test, rep1@demo.test, rep2@demo.test, marketing@demo.test, readonly@demo.test`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
