'use client';
import { useAuth } from '@/lib/auth';
import { ResDef } from '@/lib/resources';
import { Badge, ErrorBox, PageHeader } from '@/components/ui';
import { ResourceList } from '@/components/resource-list';

const STAGES: ResDef = {
  key: 'stages', route: 'opportunity-stages', label: 'Stages', singular: 'Stage', perm: 'stages', nameOf: (r) => r.name,
  fields: [
    { key: 'name', label: 'Name', type: 'text', required: true }, { key: 'position', label: 'Position (order)', type: 'number' },
    { key: 'probability', label: 'Default probability %', type: 'number', required: true },
    { key: 'isWon', label: 'Closed Won stage', type: 'checkbox' }, { key: 'isLost', label: 'Closed Lost stage', type: 'checkbox' },
  ],
  columns: [
    { key: 'position', label: 'Order', render: (r) => r.position }, { key: 'name', label: 'Stage', render: (r) => r.name },
    { key: 'probability', label: 'Probability', render: (r) => `${r.probability}%` },
    { key: 'type', label: 'Type', render: (r) => (r.isWon ? <Badge value="Won" tone="bg-green-100 text-green-700" /> : r.isLost ? <Badge value="Lost" tone="bg-red-100 text-red-700" /> : <Badge value="Open" />) },
  ],
};
export default function PipelinePage() {
  const { can } = useAuth();
  if (!can('stages', 'update')) return <ErrorBox error="Only administrators can configure the pipeline." />;
  return <div><PageHeader title="Pipeline stages" subtitle="Order is defined by the position number" /><ResourceList res={STAGES} /></div>;
}
