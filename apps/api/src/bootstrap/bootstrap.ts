import { defaultRoles } from '../common/perms';

export const DEFAULT_STAGES = [
  { name: 'Prospecting', probability: 10 },
  { name: 'Qualification', probability: 25 },
  { name: 'Needs Analysis', probability: 40 },
  { name: 'Proposal', probability: 60 },
  { name: 'Negotiation', probability: 80 },
  { name: 'Closed Won', probability: 100, isWon: true },
  { name: 'Closed Lost', probability: 0, isLost: true },
];

// Creates default roles, pipeline stages and example workflow rules for a new organization.
// Returns a map of role name -> role id.
export async function bootstrapOrganization(prisma: any, orgId: string): Promise<Record<string, string>> {
  const roleIds: Record<string, string> = {};
  for (const r of defaultRoles()) {
    const row = await prisma.role.create({
      data: { organizationId: orgId, name: r.name, description: r.description, isSystem: true, permissions: r.permissions as any },
    });
    roleIds[r.name] = row.id;
  }
  let i = 1;
  for (const s of DEFAULT_STAGES) {
    await prisma.opportunityStage.create({
      data: { organizationId: orgId, name: s.name, position: i++, probability: s.probability, isWon: !!(s as any).isWon, isLost: !!(s as any).isLost },
    });
  }
  const rules = [
    {
      name: 'Assign new leads (round robin)', entity: 'leads', event: 'created',
      conditions: [{ field: 'ownerId', op: 'empty' }],
      actions: [{ type: 'assign_owner', mode: 'round_robin', roleName: 'Sales Representative' }],
      isActive: false,
    },
    {
      name: 'Follow-up task when lead becomes Qualified', entity: 'leads', event: 'updated',
      conditions: [{ field: 'status', op: 'changed_to', value: 'Qualified' }],
      actions: [{ type: 'create_task', subject: 'Follow up with qualified lead {{firstName}} {{lastName}}', dueInDays: 2, assignTo: 'owner', priority: 'High' }],
      isActive: true,
    },
    {
      name: 'Notify owner when opportunity is Closed Won', entity: 'opportunities', event: 'updated',
      conditions: [{ field: 'stageName', op: 'changed_to', value: 'Closed Won' }],
      actions: [{ type: 'notify', to: 'owner', title: 'Deal won: {{name}}', body: 'Congratulations! {{name}} was marked Closed Won.' }],
      isActive: true,
    },
    {
      name: 'Notify assignee when a task is overdue', entity: 'activities', event: 'overdue',
      conditions: [],
      actions: [{ type: 'notify', to: 'owner', title: 'Overdue: {{subject}}', body: 'This activity is past its due date.' }],
      isActive: true,
    },
  ];
  for (const r of rules) {
    await prisma.workflowRule.create({ data: { organizationId: orgId, ...r } as any });
  }
  return roleIds;
}
