'use client';
import { useAuth } from '@/lib/auth';
import { ResDef } from '@/lib/resources';
import { Badge, ErrorBox, PageHeader } from '@/components/ui';
import { ResourceList } from '@/components/resource-list';

const TYPES = ['text', 'number', 'currency', 'date', 'datetime', 'dropdown', 'checkbox', 'email', 'phone', 'url'];
const OBJECTS = ['leads', 'accounts', 'contacts', 'opportunities'];
const DEFS: ResDef = {
  key: 'customFields', route: 'custom-fields', label: 'Custom fields', singular: 'Custom field', perm: 'customFields', nameOf: (r) => r.label,
  fields: [
    { key: 'entity', label: 'Object', type: 'select', required: true, options: OBJECTS },
    { key: 'label', label: 'Label', type: 'text', required: true }, { key: 'key', label: 'API key (letters/digits/underscore)', type: 'text', required: true },
    { key: 'type', label: 'Type', type: 'select', required: true, options: TYPES },
    { key: 'options', label: 'Dropdown options (comma separated)', type: 'text', span: 2 },
    { key: 'required', label: 'Required', type: 'checkbox' }, { key: 'position', label: 'Order', type: 'number' },
  ],
  columns: [
    { key: 'entity', label: 'Object', render: (r) => <Badge value={r.entity} tone="bg-slate-100 text-slate-700" /> }, { key: 'label', label: 'Label', render: (r) => r.label },
    { key: 'key', label: 'Key', render: (r) => <code>{r.key}</code> }, { key: 'type', label: 'Type', render: (r) => r.type },
    { key: 'required', label: 'Required', render: (r) => (r.required ? 'Yes' : 'No') },
  ],
  filters: [{ key: 'entity', label: 'Object', options: OBJECTS }],
};
export default function CustomFieldsPage() {
  const { can } = useAuth();
  if (!can('customFields', 'update')) return <ErrorBox error="Only administrators can manage custom fields." />;
  return <div><PageHeader title="Custom fields" subtitle="Added to forms, detail pages and API payloads under custom" /><ResourceList res={DEFS} /></div>;
}
