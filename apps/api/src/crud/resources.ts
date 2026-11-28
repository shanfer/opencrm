import { z } from 'zod';
import { scoreLead } from '../lib/lead-score';

// ---------- zod helpers ----------
const empty = (v: any) => (v === '' || v === undefined ? null : v);
const optStr = (max = 255) => z.preprocess(empty, z.string().trim().max(max).nullable().optional());
const reqStr = (max = 255) => z.string().trim().min(1, 'Required').max(max);
const optEmail = z.preprocess(empty, z.string().trim().email('Invalid email').max(255).nullable().optional());
const optUrl = z.preprocess(empty, z.string().trim().max(500).nullable().optional());
const optNum = z.preprocess((v) => (v === '' || v === null || v === undefined ? null : Number(v)), z.number().finite().nullable().optional());
const optInt = z.preprocess((v) => (v === '' || v === null || v === undefined ? null : Number(v)), z.number().int().nullable().optional());
const optDate = z.preprocess((v) => (v === '' || v === null || v === undefined ? null : new Date(v as string)), z.date().nullable().optional());
const optId = z.preprocess(empty, z.string().max(64).nullable().optional());
const custom = z.record(z.any()).optional();

export const leadStatuses = ['New', 'Contacted', 'Working', 'Qualified', 'Unqualified'] as const;
export const activityTypes = ['Task', 'Call', 'Meeting', 'Email', 'Follow-up'] as const;
export const relatedTypes = ['leads', 'accounts', 'contacts', 'opportunities', 'quotes'] as const;

export const schemas = {
  emailTemplates: z.object({ name: reqStr(120), subject: reqStr(250), body: reqStr(20000) }),
  queues: z.object({ name: reqStr(80), memberIds: z.array(z.string().max(64)).max(200) }),
  leads: z.object({
    firstName: optStr(), lastName: reqStr(), company: optStr(), email: optEmail, phone: optStr(40),
    source: optStr(60), status: z.enum(leadStatuses).optional(), rating: optStr(20), description: optStr(5000),
    ownerId: optId, custom,
  }),
  accounts: z.object({
    name: reqStr(), industry: optStr(100), annualRevenue: optNum, employeeCount: optInt, website: optUrl, phone: optStr(40),
    street: optStr(), city: optStr(100), state: optStr(100), postalCode: optStr(20), country: optStr(100),
    description: optStr(5000), parentAccountId: optId, ownerId: optId, custom,
  }),
  contacts: z.object({
    accountId: optId, firstName: optStr(), lastName: reqStr(), email: optEmail, phone: optStr(40),
    jobTitle: optStr(100), department: optStr(100), ownerId: optId, custom,
  }),
  opportunities: z.object({
    name: reqStr(), accountId: optId, contactId: optId,
    amount: z.preprocess((v) => (v === '' || v == null ? 0 : Number(v)), z.number().min(0).max(1e12).optional()),
    currency: optStr(3), expectedCloseDate: optDate, stageId: optId,
    probability: z.preprocess((v) => (v === '' || v == null ? undefined : Number(v)), z.number().int().min(0).max(100).optional()),
    ownerId: optId, competitors: optStr(500), notes: optStr(5000), campaignId: optId, custom,
  }),
  activities: z.object({
    type: z.enum(activityTypes).optional(), subject: reqStr(), description: optStr(5000),
    status: z.enum(['Open', 'In Progress', 'Completed', 'Cancelled']).optional(),
    priority: z.enum(['Low', 'Normal', 'High']).optional(),
    dueAt: optDate, remindAt: optDate, assigneeId: optId,
    relatedType: z.preprocess(empty, z.enum(relatedTypes).nullable().optional()), relatedId: optId,
  }),
  campaigns: z.object({
    name: reqStr(), type: optStr(60), status: z.enum(['Planned', 'Active', 'Completed', 'Aborted']).optional(),
    targetAudience: optStr(500), description: optStr(5000), budget: optNum, expectedRevenue: optNum, actualCost: optNum,
    startDate: optDate, endDate: optDate, ownerId: optId,
  }),
  products: z.object({
    name: reqStr(), sku: reqStr(80), description: optStr(5000),
    price: z.preprocess((v) => Number(v), z.number().min(0).max(1e12)), category: optStr(100),
    isActive: z.boolean().optional(),
  }),
  stages: z.object({
    name: reqStr(80), position: optInt, probability: z.preprocess((v) => (v === '' || v == null ? 0 : Number(v)), z.number().int().min(0).max(100)),
    isWon: z.boolean().optional(), isLost: z.boolean().optional(),
  }),
  customFields: z.object({
    entity: z.enum(['leads', 'accounts', 'contacts', 'opportunities']),
    key: z.string().regex(/^[a-z][a-zA-Z0-9_]{1,40}$/, 'Use letters, digits, underscore; start with a lowercase letter'),
    label: reqStr(100),
    type: z.enum(['text', 'number', 'currency', 'date', 'datetime', 'dropdown', 'checkbox', 'email', 'phone', 'url']),
    options: z.preprocess((v) => (typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : v), z.array(z.string().max(100)).max(100).nullable().optional()),
    required: z.boolean().optional(), position: optInt,
  }),
  workflows: z.object({
    name: reqStr(120), entity: z.enum(['leads', 'accounts', 'contacts', 'opportunities', 'activities']),
    event: z.enum(['created', 'updated', 'overdue']),
    conditions: z.array(z.object({ field: z.string().max(60), op: z.string().max(20), value: z.any().optional() })).max(20).optional(),
    actions: z.array(z.record(z.any())).min(1).max(10),
    isActive: z.boolean().optional(),
  }),
  customObjects: z.object({
    apiName: z.string().regex(/^[a-z][a-z0-9_]{1,40}$/, 'Lowercase letters, digits, underscore'),
    label: reqStr(100), pluralLabel: reqStr(100),
    fields: z.array(z.object({
      key: z.string().regex(/^[a-z][a-zA-Z0-9_]{0,40}$/), label: reqStr(100),
      type: z.enum(['text', 'number', 'currency', 'date', 'datetime', 'dropdown', 'checkbox', 'email', 'phone', 'url']),
      options: z.array(z.string()).optional(), required: z.boolean().optional(),
    })).max(50),
  }),
};

// ---------- resource configuration ----------
export interface HookArgs { prisma: any; user: any; data: any; existing: any; isCreate: boolean }

export interface ResourceCfg {
  model: string;           // prisma delegate
  perm: string;            // permission resource key
  schema: z.ZodObject<any>;
  search: string[];
  filters: string[];
  sortable: string[];
  ownerFields: string[];   // used for scope + owner display
  ownerOnCreate?: string;  // field defaulted to current user
  soft: boolean;
  customEntity?: boolean;  // supports custom field JSON
  include?: any;
  defaultSort?: string;
  exportCols?: { key: string; label: string }[];
  extra?: (q: any) => any;
  before?: (a: HookArgs) => Promise<void>;
  beforeDelete?: (a: { prisma: any; user: any; existing: any }) => Promise<void>;
}

const num = (v: any) => (v === undefined || v === null || v === '' ? undefined : Number(v));
const dateq = (v: any) => { const d = new Date(v); return isNaN(d.getTime()) ? undefined : d; };

export const RESOURCES: Record<string, ResourceCfg> = {
  leads: {
    model: 'lead', perm: 'leads', schema: schemas.leads, soft: true, customEntity: true,
    search: ['firstName', 'lastName', 'company', 'email', 'phone'],
    filters: ['status', 'source', 'ownerId', 'rating'],
    sortable: ['createdAt', 'updatedAt', 'lastName', 'company', 'status', 'score', 'source'],
    ownerFields: ['ownerId'], ownerOnCreate: 'ownerId',
    exportCols: [
      { key: 'firstName', label: 'First Name' }, { key: 'lastName', label: 'Last Name' }, { key: 'company', label: 'Company' },
      { key: 'email', label: 'Email' }, { key: 'phone', label: 'Phone' }, { key: 'source', label: 'Source' },
      { key: 'status', label: 'Status' }, { key: 'score', label: 'Score' }, { key: 'owner.name', label: 'Owner' }, { key: 'createdAt', label: 'Created' },
    ],
    async before({ data, existing }) {
      const merged = { ...(existing || {}), ...data };
      data.score = scoreLead(merged);
    },
  },
  accounts: {
    model: 'account', perm: 'accounts', schema: schemas.accounts, soft: true, customEntity: true,
    search: ['name', 'industry', 'website', 'city'], filters: ['industry', 'ownerId', 'country'],
    sortable: ['createdAt', 'name', 'industry', 'annualRevenue', 'employeeCount'], ownerFields: ['ownerId'], ownerOnCreate: 'ownerId',
    exportCols: [
      { key: 'name', label: 'Name' }, { key: 'industry', label: 'Industry' }, { key: 'annualRevenue', label: 'Annual Revenue' },
      { key: 'employeeCount', label: 'Employees' }, { key: 'website', label: 'Website' }, { key: 'phone', label: 'Phone' },
      { key: 'city', label: 'City' }, { key: 'country', label: 'Country' }, { key: 'owner.name', label: 'Owner' },
    ],
  },
  contacts: {
    model: 'contact', perm: 'contacts', schema: schemas.contacts, soft: true, customEntity: true,
    search: ['firstName', 'lastName', 'email', 'phone', 'jobTitle'], filters: ['accountId', 'ownerId', 'department'],
    sortable: ['createdAt', 'lastName', 'email', 'jobTitle'], ownerFields: ['ownerId'], ownerOnCreate: 'ownerId',
    include: { account: { select: { id: true, name: true } } },
    exportCols: [
      { key: 'firstName', label: 'First Name' }, { key: 'lastName', label: 'Last Name' }, { key: 'email', label: 'Email' },
      { key: 'phone', label: 'Phone' }, { key: 'jobTitle', label: 'Job Title' }, { key: 'department', label: 'Department' },
      { key: 'account.name', label: 'Account' }, { key: 'owner.name', label: 'Owner' },
    ],
  },
  opportunities: {
    model: 'opportunity', perm: 'opportunities', schema: schemas.opportunities, soft: true, customEntity: true,
    search: ['name', 'competitors'], filters: ['accountId', 'stageId', 'ownerId', 'contactId', 'campaignId'],
    sortable: ['createdAt', 'name', 'amount', 'expectedCloseDate', 'probability'], ownerFields: ['ownerId'], ownerOnCreate: 'ownerId',
    include: { account: { select: { id: true, name: true } }, stage: true },
    extra: (q) => {
      const w: any = {};
      if (q.open === 'true') w.stage = { isWon: false, isLost: false };
      const f = q.closeFrom && dateq(q.closeFrom); const t = q.closeTo && dateq(q.closeTo);
      if (f || t) w.expectedCloseDate = { ...(f ? { gte: f } : {}), ...(t ? { lte: t } : {}) };
      return w;
    },
    exportCols: [
      { key: 'name', label: 'Name' }, { key: 'account.name', label: 'Account' }, { key: 'amount', label: 'Amount' },
      { key: 'stage.name', label: 'Stage' }, { key: 'probability', label: 'Probability %' },
      { key: 'expectedCloseDate', label: 'Expected Close' }, { key: 'owner.name', label: 'Owner' },
    ],
    async before({ prisma, user, data, existing, isCreate }) {
      if (!isCreate && 'stageId' in data && !data.stageId) delete data.stageId; // stage is mandatory
      if (data.currency) data.currency = String(data.currency).toUpperCase();
      if (isCreate && !data.currency) {
        const org = await prisma.organization.findUnique({ where: { id: user.orgId }, select: { settings: true } });
        data.currency = ((org?.settings as any)?.currency || 'AED').toUpperCase();
      }
      if (isCreate && !data.stageId) {
        const first = await prisma.opportunityStage.findFirst({ where: { organizationId: user.orgId }, orderBy: { position: 'asc' } });
        if (!first) throw new Error('No pipeline stages configured');
        data.stageId = first.id;
      }
      if (data.stageId && (isCreate || data.stageId !== existing?.stageId)) {
        const stage = await prisma.opportunityStage.findFirst({ where: { id: data.stageId, organizationId: user.orgId } });
        if (!stage) throw new Error('Invalid stage');
        if (data.probability === undefined) data.probability = stage.probability;
        data.closedAt = stage.isWon || stage.isLost ? new Date() : null;
      }
    },
  },
  activities: {
    model: 'activity', perm: 'activities', schema: schemas.activities, soft: true,
    search: ['subject', 'description'], filters: ['type', 'status', 'priority', 'assigneeId', 'relatedType', 'relatedId'],
    sortable: ['createdAt', 'dueAt', 'subject', 'priority', 'status'], ownerFields: ['assigneeId', 'createdById'], ownerOnCreate: 'assigneeId',
    extra: (q) => {
      const w: any = {};
      if (q.overdue === 'true') { w.dueAt = { lt: new Date() }; w.status = { in: ['Open', 'In Progress'] }; }
      const f = q.dueFrom && dateq(q.dueFrom); const t = q.dueTo && dateq(q.dueTo);
      if (f || t) w.dueAt = { ...(w.dueAt || {}), ...(f ? { gte: f } : {}), ...(t ? { lte: t } : {}) };
      return w;
    },
    exportCols: [
      { key: 'type', label: 'Type' }, { key: 'subject', label: 'Subject' }, { key: 'status', label: 'Status' },
      { key: 'priority', label: 'Priority' }, { key: 'dueAt', label: 'Due' }, { key: 'owner.name', label: 'Assignee' },
    ],
    async before({ data, existing }) {
      if (data.status !== undefined) {
        if (data.status === 'Completed') data.completedAt = existing?.completedAt || new Date();
        else data.completedAt = null;
      }
      if (data.dueAt !== undefined) data.overdueNotified = false;
      if (data.remindAt !== undefined) data.reminderSent = false;
    },
  },
  campaigns: {
    model: 'campaign', perm: 'campaigns', schema: schemas.campaigns, soft: true,
    search: ['name', 'type', 'targetAudience'], filters: ['status', 'type', 'ownerId'],
    sortable: ['createdAt', 'name', 'startDate', 'budget', 'status'], ownerFields: ['ownerId'], ownerOnCreate: 'ownerId',
    exportCols: [
      { key: 'name', label: 'Name' }, { key: 'type', label: 'Type' }, { key: 'status', label: 'Status' },
      { key: 'budget', label: 'Budget' }, { key: 'expectedRevenue', label: 'Expected Revenue' }, { key: 'actualCost', label: 'Actual Cost' },
    ],
  },
  products: {
    model: 'product', perm: 'products', schema: schemas.products, soft: true,
    search: ['name', 'sku', 'category'], filters: ['category', 'isActive'],
    sortable: ['createdAt', 'name', 'sku', 'price', 'category'], ownerFields: [],
    exportCols: [
      { key: 'name', label: 'Name' }, { key: 'sku', label: 'SKU' }, { key: 'category', label: 'Category' },
      { key: 'price', label: 'Price' }, { key: 'isActive', label: 'Active' },
    ],
  },
  stages: {
    model: 'opportunityStage', perm: 'stages', schema: schemas.stages, soft: false,
    search: ['name'], filters: [], sortable: ['position', 'name'], ownerFields: [], defaultSort: 'position',
    async before({ prisma, user, data, isCreate }) {
      if (isCreate && (data.position === null || data.position === undefined)) {
        const max = await prisma.opportunityStage.aggregate({ where: { organizationId: user.orgId }, _max: { position: true } });
        data.position = (max._max.position ?? 0) + 1;
      }
      if (data.isWon && data.isLost) throw new Error('A stage cannot be both won and lost');
    },
    async beforeDelete({ prisma, user, existing }) {
      const n = await prisma.opportunity.count({ where: { organizationId: user.orgId, stageId: existing.id } });
      if (n > 0) throw new Error(`Cannot delete: ${n} opportunities use this stage`);
    },
  },
  customFields: {
    model: 'customFieldDef', perm: 'customFields', schema: schemas.customFields, soft: false,
    search: ['label', 'key'], filters: ['entity'], sortable: ['position', 'label', 'createdAt'], ownerFields: [], defaultSort: 'position',
  },
  workflows: {
    model: 'workflowRule', perm: 'workflows', schema: schemas.workflows, soft: false,
    search: ['name'], filters: ['entity', 'event', 'isActive'], sortable: ['createdAt', 'name'], ownerFields: [],
  },
  emailTemplates: {
    model: 'emailTemplate', perm: 'email', schema: schemas.emailTemplates, soft: false,
    search: ['name', 'subject'], filters: [], sortable: ['name', 'createdAt'], ownerFields: [],
  },
  queues: {
    model: 'leadQueue', perm: 'forms', schema: schemas.queues, soft: false,
    search: ['name'], filters: [], sortable: ['name', 'createdAt'], ownerFields: [],
    async before({ prisma, user, data }) {
      if (data.memberIds) {
        const n = await prisma.user.count({ where: { id: { in: data.memberIds }, organizationId: user.orgId } });
        if (n !== new Set(data.memberIds).size) throw new Error('Invalid queue member');
      }
    },
  },
  customObjects: {
    model: 'customObject', perm: 'customObjects', schema: schemas.customObjects, soft: false,
    search: ['label', 'apiName'], filters: [], sortable: ['label', 'createdAt'], ownerFields: [], defaultSort: 'label',
  },
};

// URL route -> resource key
export const ROUTES: Record<string, string> = {
  leads: 'leads', accounts: 'accounts', contacts: 'contacts', opportunities: 'opportunities', activities: 'activities',
  campaigns: 'campaigns', products: 'products', 'opportunity-stages': 'stages', 'custom-fields': 'customFields',
  workflows: 'workflows', 'custom-objects': 'customObjects', 'email-templates': 'emailTemplates', 'lead-queues': 'queues',
};

export const REFERENCE_MODELS: Record<string, string> = {
  accountId: 'account', parentAccountId: 'account', contactId: 'contact', ownerId: 'user', assigneeId: 'user',
  stageId: 'opportunityStage', campaignId: 'campaign',
};
export const RELATED_MODELS: Record<string, string> = {
  leads: 'lead', accounts: 'account', contacts: 'contact', opportunities: 'opportunity', quotes: 'quote',
};
