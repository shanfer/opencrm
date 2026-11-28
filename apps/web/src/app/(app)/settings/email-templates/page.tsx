'use client';
import { useAuth } from '@/lib/auth';
import { ResDef } from '@/lib/resources';
import { fmtDate } from '@/lib/utils';
import { ErrorBox, PageHeader } from '@/components/ui';
import { ResourceList } from '@/components/resource-list';

const TEMPLATES: ResDef = {
  key: 'emailTemplates', route: 'email-templates', label: 'Email templates', singular: 'Template', perm: 'email', nameOf: (r) => r.name,
  fields: [
    { key: 'name', label: 'Template name', type: 'text', required: true }, { key: 'subject', label: 'Subject', type: 'text', required: true },
    { key: 'body', label: 'Message', type: 'textarea', required: true, span: 2 },
  ],
  columns: [
    { key: 'name', label: 'Name', sort: 'name', render: (r) => r.name }, { key: 'subject', label: 'Subject', render: (r) => r.subject },
    { key: 'updatedAt', label: 'Updated', render: (r) => fmtDate(r.updatedAt) },
  ],
};
export default function EmailTemplatesPage() {
  const { can } = useAuth();
  if (!can('email', 'update')) return <ErrorBox error="You do not have permission to manage templates." />;
  return <div><PageHeader title="Email templates" subtitle="Merge fields: {{firstName}}, {{lastName}}, {{company}}, {{owner.name}}, {{sender.name}}" /><ResourceList res={TEMPLATES} /></div>;
}
