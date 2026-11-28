import Link from 'next/link';
import { ReactNode } from 'react';
import { Badge } from '@/components/ui';
import { CURRENCIES, fmtDate, fmtDateTime, fmtMoney, fmtNum } from './utils';

export type FT = 'text' | 'email' | 'tel' | 'url' | 'number' | 'currency' | 'date' | 'datetime' | 'select' | 'textarea' | 'checkbox' | 'lookup';
export interface FieldDef { key: string; label: string; type: FT; options?: string[]; lookup?: string; required?: boolean; span?: 2 }
export interface Column { key: string; label: string; sort?: string; render: (r: any) => ReactNode }
export interface ResDef {
  key: string; route: string; label: string; singular: string; fields: FieldDef[]; columns: Column[];
  filters?: { key: string; label: string; options: string[] }[]; nameOf: (r: any) => string;
  custom?: boolean; importable?: boolean; exportable?: boolean; perm: string;
}

const full = (r: any) => `${r.firstName || ''} ${r.lastName || ''}`.trim();
const nameLink = (res: string, r: any, text: string) => <Link className="font-medium text-brand-700 hover:underline" href={`/${res}/${r.id}`}>{text || '(no name)'}</Link>;
const owner = (r: any) => r.owner?.name || '—';

export const LEAD_STATUSES = ['New', 'Contacted', 'Working', 'Qualified', 'Unqualified'];
export const SOURCES = ['Web', 'Referral', 'Event', 'Cold Call', 'Partner', 'Social', 'Other'];

export const RESOURCES: Record<string, ResDef> = {
  leads: {
    key: 'leads', route: 'leads', label: 'Leads', singular: 'Lead', perm: 'leads', custom: true, importable: true, exportable: true,
    nameOf: full,
    fields: [
      { key: 'firstName', label: 'First name', type: 'text' }, { key: 'lastName', label: 'Last name', type: 'text', required: true },
      { key: 'company', label: 'Company', type: 'text' }, { key: 'email', label: 'Email', type: 'email' },
      { key: 'phone', label: 'Phone', type: 'tel' }, { key: 'source', label: 'Source', type: 'select', options: SOURCES },
      { key: 'status', label: 'Status', type: 'select', options: LEAD_STATUSES }, { key: 'rating', label: 'Rating', type: 'select', options: ['Hot', 'Warm', 'Cold'] },
      { key: 'ownerId', label: 'Owner', type: 'lookup', lookup: 'users' }, { key: 'description', label: 'Description', type: 'textarea', span: 2 },
    ],
    columns: [
      { key: 'name', label: 'Name', sort: 'lastName', render: (r) => nameLink('leads', r, full(r)) },
      { key: 'company', label: 'Company', sort: 'company', render: (r) => r.company || '—' },
      { key: 'email', label: 'Email', render: (r) => r.email || '—' },
      { key: 'status', label: 'Status', sort: 'status', render: (r) => <Badge value={r.status} /> },
      { key: 'source', label: 'Source', sort: 'source', render: (r) => r.source || '—' },
      { key: 'score', label: 'Score', sort: 'score', render: (r) => r.score },
      { key: 'owner', label: 'Owner', render: owner },
      { key: 'createdAt', label: 'Created', sort: 'createdAt', render: (r) => fmtDate(r.createdAt) },
    ],
    filters: [{ key: 'status', label: 'Status', options: [...LEAD_STATUSES, 'Converted'] }, { key: 'source', label: 'Source', options: SOURCES }],
  },
  accounts: {
    key: 'accounts', route: 'accounts', label: 'Accounts', singular: 'Account', perm: 'accounts', custom: true, exportable: true,
    nameOf: (r) => r.name,
    fields: [
      { key: 'name', label: 'Account name', type: 'text', required: true }, { key: 'industry', label: 'Industry', type: 'text' },
      { key: 'website', label: 'Website', type: 'url' }, { key: 'phone', label: 'Phone', type: 'tel' },
      { key: 'annualRevenue', label: 'Annual revenue', type: 'currency' }, { key: 'employeeCount', label: 'Employees', type: 'number' },
      { key: 'street', label: 'Street', type: 'text' }, { key: 'city', label: 'City', type: 'text' },
      { key: 'state', label: 'State / Emirate', type: 'text' }, { key: 'postalCode', label: 'Postal code', type: 'text' },
      { key: 'country', label: 'Country', type: 'text' }, { key: 'ownerId', label: 'Owner', type: 'lookup', lookup: 'users' },
      { key: 'parentAccountId', label: 'Parent account', type: 'lookup', lookup: 'accounts' },
      { key: 'description', label: 'Description', type: 'textarea', span: 2 },
    ],
    columns: [
      { key: 'name', label: 'Name', sort: 'name', render: (r) => nameLink('accounts', r, r.name) },
      { key: 'industry', label: 'Industry', sort: 'industry', render: (r) => r.industry || '—' },
      { key: 'annualRevenue', label: 'Annual revenue', sort: 'annualRevenue', render: (r) => fmtMoney(r.annualRevenue) },
      { key: 'employeeCount', label: 'Employees', sort: 'employeeCount', render: (r) => fmtNum(r.employeeCount) },
      { key: 'city', label: 'City', render: (r) => r.city || '—' },
      { key: 'owner', label: 'Owner', render: owner },
    ],
  },
  contacts: {
    key: 'contacts', route: 'contacts', label: 'Contacts', singular: 'Contact', perm: 'contacts', custom: true, exportable: true,
    nameOf: full,
    fields: [
      { key: 'firstName', label: 'First name', type: 'text' }, { key: 'lastName', label: 'Last name', type: 'text', required: true },
      { key: 'accountId', label: 'Account', type: 'lookup', lookup: 'accounts' }, { key: 'email', label: 'Email', type: 'email' },
      { key: 'phone', label: 'Phone', type: 'tel' }, { key: 'jobTitle', label: 'Job title', type: 'text' },
      { key: 'department', label: 'Department', type: 'text' }, { key: 'ownerId', label: 'Owner', type: 'lookup', lookup: 'users' },
    ],
    columns: [
      { key: 'name', label: 'Name', sort: 'lastName', render: (r) => nameLink('contacts', r, full(r)) },
      { key: 'account', label: 'Account', render: (r) => (r.account ? <Link className="text-brand-700 hover:underline" href={`/accounts/${r.account.id}`}>{r.account.name}</Link> : '—') },
      { key: 'email', label: 'Email', sort: 'email', render: (r) => r.email || '—' },
      { key: 'phone', label: 'Phone', render: (r) => r.phone || '—' },
      { key: 'jobTitle', label: 'Job title', sort: 'jobTitle', render: (r) => r.jobTitle || '—' },
      { key: 'owner', label: 'Owner', render: owner },
    ],
  },
  opportunities: {
    key: 'opportunities', route: 'opportunities', label: 'Opportunities', singular: 'Opportunity', perm: 'opportunities', custom: true, exportable: true,
    nameOf: (r) => r.name,
    fields: [
      { key: 'name', label: 'Opportunity name', type: 'text', required: true, span: 2 },
      { key: 'accountId', label: 'Account', type: 'lookup', lookup: 'accounts' }, { key: 'contactId', label: 'Primary contact', type: 'lookup', lookup: 'contacts' },
      { key: 'amount', label: 'Amount', type: 'currency' }, { key: 'currency', label: 'Currency', type: 'select', options: CURRENCIES },
      { key: 'stageId', label: 'Stage', type: 'lookup', lookup: 'stages' },
      { key: 'expectedCloseDate', label: 'Expected close date', type: 'date' }, { key: 'probability', label: 'Probability %', type: 'number' },
      { key: 'ownerId', label: 'Owner', type: 'lookup', lookup: 'users' }, { key: 'campaignId', label: 'Campaign', type: 'lookup', lookup: 'campaigns' },
      { key: 'competitors', label: 'Competitors', type: 'text', span: 2 }, { key: 'notes', label: 'Notes', type: 'textarea', span: 2 },
    ],
    columns: [
      { key: 'name', label: 'Name', sort: 'name', render: (r) => nameLink('opportunities', r, r.name) },
      { key: 'account', label: 'Account', render: (r) => (r.account ? <Link className="text-brand-700 hover:underline" href={`/accounts/${r.account.id}`}>{r.account.name}</Link> : '—') },
      { key: 'amount', label: 'Amount', sort: 'amount', render: (r) => fmtMoney(r.amount, r.currency) },
      { key: 'stage', label: 'Stage', render: (r) => <Badge value={r.stage?.name} tone={r.stage?.isWon ? 'bg-green-100 text-green-700' : r.stage?.isLost ? 'bg-red-100 text-red-700' : 'bg-indigo-100 text-indigo-700'} /> },
      { key: 'probability', label: 'Prob.', sort: 'probability', render: (r) => `${r.probability}%` },
      { key: 'close', label: 'Close date', sort: 'expectedCloseDate', render: (r) => fmtDate(r.expectedCloseDate) },
      { key: 'owner', label: 'Owner', render: owner },
    ],
    filters: [],
  },
  activities: {
    key: 'activities', route: 'activities', label: 'Activities', singular: 'Activity', perm: 'activities', exportable: true,
    nameOf: (r) => r.subject,
    fields: [
      { key: 'type', label: 'Type', type: 'select', options: ['Task', 'Call', 'Meeting', 'Email', 'Follow-up'] },
      { key: 'subject', label: 'Subject', type: 'text', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['Open', 'In Progress', 'Completed', 'Cancelled'] },
      { key: 'priority', label: 'Priority', type: 'select', options: ['Low', 'Normal', 'High'] },
      { key: 'dueAt', label: 'Due', type: 'datetime' }, { key: 'remindAt', label: 'Reminder', type: 'datetime' },
      { key: 'assigneeId', label: 'Assigned to', type: 'lookup', lookup: 'users' },
      { key: 'description', label: 'Description', type: 'textarea', span: 2 },
    ],
    columns: [
      { key: 'subject', label: 'Subject', sort: 'subject', render: (r) => nameLink('activities', r, r.subject) },
      { key: 'type', label: 'Type', render: (r) => r.type },
      { key: 'status', label: 'Status', sort: 'status', render: (r) => <Badge value={r.status} /> },
      { key: 'priority', label: 'Priority', sort: 'priority', render: (r) => <Badge value={r.priority} /> },
      { key: 'dueAt', label: 'Due', sort: 'dueAt', render: (r) => <span className={r.status !== 'Completed' && r.dueAt && new Date(r.dueAt) < new Date() ? 'font-medium text-red-600' : ''}>{fmtDateTime(r.dueAt)}</span> },
      { key: 'owner', label: 'Assignee', render: owner },
    ],
    filters: [
      { key: 'status', label: 'Status', options: ['Open', 'In Progress', 'Completed', 'Cancelled'] },
      { key: 'type', label: 'Type', options: ['Task', 'Call', 'Meeting', 'Email', 'Follow-up'] },
    ],
  },
  campaigns: {
    key: 'campaigns', route: 'campaigns', label: 'Campaigns', singular: 'Campaign', perm: 'campaigns', exportable: true,
    nameOf: (r) => r.name,
    fields: [
      { key: 'name', label: 'Campaign name', type: 'text', required: true, span: 2 },
      { key: 'type', label: 'Type', type: 'select', options: ['Email', 'Webinar', 'Event', 'Social', 'Advertising', 'Other'] },
      { key: 'status', label: 'Status', type: 'select', options: ['Planned', 'Active', 'Completed', 'Aborted'] },
      { key: 'budget', label: 'Budget', type: 'currency' }, { key: 'expectedRevenue', label: 'Expected revenue', type: 'currency' },
      { key: 'actualCost', label: 'Actual cost', type: 'currency' }, { key: 'ownerId', label: 'Owner', type: 'lookup', lookup: 'users' },
      { key: 'startDate', label: 'Start date', type: 'date' }, { key: 'endDate', label: 'End date', type: 'date' },
      { key: 'targetAudience', label: 'Target audience', type: 'text', span: 2 }, { key: 'description', label: 'Description', type: 'textarea', span: 2 },
    ],
    columns: [
      { key: 'name', label: 'Name', sort: 'name', render: (r) => nameLink('campaigns', r, r.name) },
      { key: 'type', label: 'Type', render: (r) => r.type || '—' },
      { key: 'status', label: 'Status', sort: 'status', render: (r) => <Badge value={r.status} /> },
      { key: 'budget', label: 'Budget', sort: 'budget', render: (r) => fmtMoney(r.budget) },
      { key: 'expectedRevenue', label: 'Expected revenue', render: (r) => fmtMoney(r.expectedRevenue) },
      { key: 'startDate', label: 'Start', sort: 'startDate', render: (r) => fmtDate(r.startDate) },
      { key: 'owner', label: 'Owner', render: owner },
    ],
    filters: [{ key: 'status', label: 'Status', options: ['Planned', 'Active', 'Completed', 'Aborted'] }],
  },
  products: {
    key: 'products', route: 'products', label: 'Products', singular: 'Product', perm: 'products', exportable: true,
    nameOf: (r) => r.name,
    fields: [
      { key: 'name', label: 'Product name', type: 'text', required: true }, { key: 'sku', label: 'SKU', type: 'text', required: true },
      { key: 'price', label: 'Price', type: 'currency', required: true }, { key: 'category', label: 'Category', type: 'text' },
      { key: 'isActive', label: 'Active', type: 'checkbox' }, { key: 'description', label: 'Description', type: 'textarea', span: 2 },
    ],
    columns: [
      { key: 'name', label: 'Name', sort: 'name', render: (r) => nameLink('products', r, r.name) },
      { key: 'sku', label: 'SKU', sort: 'sku', render: (r) => r.sku },
      { key: 'category', label: 'Category', sort: 'category', render: (r) => r.category || '—' },
      { key: 'price', label: 'Price', sort: 'price', render: (r) => fmtMoney(r.price) },
      { key: 'isActive', label: 'Active', render: (r) => <Badge value={r.isActive ? 'Active' : 'Inactive'} tone={r.isActive ? undefined : 'bg-slate-200 text-slate-600'} /> },
    ],
    filters: [{ key: 'isActive', label: 'Active', options: ['true', 'false'] }],
  },
};
