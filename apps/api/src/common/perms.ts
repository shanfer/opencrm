// Permission model. Pure module (no framework imports) so it can be unit tested.
export type Action = 'read' | 'create' | 'update' | 'delete' | 'export' | 'import' | 'manage';
export type Scope = 'own' | 'team' | 'all';
export type PermMap = Record<string, { actions: Action[]; scope: Scope }>;

export interface AuthUser {
  id: string;
  orgId: string;
  orgName?: string;
  name: string;
  email: string;
  roleId: string;
  roleName: string;
  perms: PermMap;
  teamUserIds: string[];
  emailVerified?: boolean;
}

export const CRM_RESOURCES = ['leads', 'accounts', 'contacts', 'opportunities', 'activities', 'campaigns', 'products', 'quotes'];
export const ADMIN_RESOURCES = ['users', 'roles', 'teams', 'stages', 'customFields', 'customObjects', 'customRecords', 'workflows', 'audit', 'organization', 'email', 'forecast', 'forms', 'duplicates'];
export const OTHER_RESOURCES = ['reports', 'dashboard', 'attachments'];
export const ALL_RESOURCES = [...CRM_RESOURCES, ...ADMIN_RESOURCES, ...OTHER_RESOURCES];
export const ALL_ACTIONS: Action[] = ['read', 'create', 'update', 'delete', 'export', 'import', 'manage'];

const p = (actions: Action[], scope: Scope = 'all') => ({ actions, scope });
const CRUD: Action[] = ['read', 'create', 'update', 'delete'];
const FULL: Action[] = ['read', 'create', 'update', 'delete', 'export', 'import'];

export function defaultRoles(): { name: string; description: string; permissions: PermMap }[] {
  const admin: PermMap = {};
  for (const r of ALL_RESOURCES) admin[r] = p(ALL_ACTIONS);

  const manager: PermMap = {};
  for (const r of CRM_RESOURCES) manager[r] = p(FULL);
  Object.assign(manager, {
    reports: p(['read', 'export', 'manage']), dashboard: p(['read']), attachments: p(CRUD),
    users: p(['read']), teams: p(['read']), stages: p(['read']), customFields: p(['read']),
    customObjects: p(['read']), customRecords: p(CRUD), workflows: p(['read']),
    email: p(CRUD), forecast: p(['read', 'manage']), forms: p(['read']), duplicates: p(['read', 'update']),
  });

  const rep: PermMap = {
    leads: p(['read', 'create', 'update', 'export', 'import'], 'own'),
    opportunities: p(['read', 'create', 'update', 'export'], 'own'),
    activities: p(CRUD, 'own'),
    quotes: p(['read', 'create', 'update', 'export'], 'own'),
    accounts: p(['read', 'create', 'update', 'export']),
    contacts: p(['read', 'create', 'update', 'export']),
    campaigns: p(['read']), products: p(['read']),
    reports: p(['read'], 'own'), dashboard: p(['read'], 'own'), attachments: p(['read', 'create', 'delete']),
    stages: p(['read']), customFields: p(['read']), customObjects: p(['read']), customRecords: p(['read', 'create', 'update']),
    email: p(['read', 'create']), forecast: p(['read'], 'own'),
  };

  const marketing: PermMap = {
    leads: p(['read', 'create', 'update', 'export', 'import']),
    contacts: p(['read', 'create', 'update', 'export', 'import']),
    accounts: p(['read']), opportunities: p(['read']),
    campaigns: p(FULL), products: p(['read']),
    activities: p(['read', 'create', 'update'], 'own'),
    reports: p(['read', 'export']), dashboard: p(['read']), attachments: p(['read', 'create']),
    stages: p(['read']), customFields: p(['read']), customObjects: p(['read']), customRecords: p(['read', 'create', 'update']),
    email: p(['read', 'create', 'update']), forms: p(CRUD), duplicates: p(['read', 'update']),
  };

  const readonly: PermMap = {};
  for (const r of CRM_RESOURCES) readonly[r] = p(['read']);
  Object.assign(readonly, {
    reports: p(['read']), dashboard: p(['read']), attachments: p(['read']),
    stages: p(['read']), customFields: p(['read']), customObjects: p(['read']), customRecords: p(['read']),
  });

  return [
    { name: 'System Administrator', description: 'Full access to everything, including settings.', permissions: admin },
    { name: 'Sales Manager', description: 'Manages all sales data, reports and pipeline.', permissions: manager },
    { name: 'Sales Representative', description: 'Works own leads, opportunities, activities and quotes.', permissions: rep },
    { name: 'Marketing User', description: 'Leads, contacts and campaigns.', permissions: marketing },
    { name: 'Read Only User', description: 'Read-only access to CRM data.', permissions: readonly },
  ];
}

export function can(user: Pick<AuthUser, 'perms'>, resource: string, action: Action): boolean {
  const entry = user?.perms?.[resource];
  return !!entry && entry.actions.includes(action);
}

// Returns a Prisma `where` fragment restricting rows to what the user may see.
export function scopeFor(user: AuthUser, resource: string, ownerFields: string[]): any {
  const entry = user.perms?.[resource];
  if (!entry) return { id: '__none__' };
  if (entry.scope === 'all' || !ownerFields.length) return {};
  const ids = entry.scope === 'own' ? [user.id] : user.teamUserIds && user.teamUserIds.length ? user.teamUserIds : [user.id];
  return { OR: ownerFields.map((f) => ({ [f]: { in: ids } })) };
}
