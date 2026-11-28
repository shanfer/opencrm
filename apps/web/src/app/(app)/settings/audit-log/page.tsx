'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDateTime } from '@/lib/utils';
import { Badge, Card, Empty, ErrorBox, PageHeader, Pager, Select, Spinner, Td, Th } from '@/components/ui';

export default function AuditPage() {
  const { can } = useAuth();
  const [d, setD] = useState<any>(null); const [page, setPage] = useState(1); const [entity, setEntity] = useState(''); const [error, setError] = useState<string | null>(null);
  useEffect(() => { setD(null); api('/audit-logs', { query: { page, entity } }).then(setD).catch((e) => setError(e.message)); }, [page, entity]);
  if (!can('audit')) return <ErrorBox error="You do not have access to this section." />;
  return (
    <div>
      <PageHeader title="Audit log" subtitle="Append-only record of changes" actions={<Select className="w-auto" value={entity} onChange={(e) => { setEntity(e.target.value); setPage(1); }}><option value="">All objects</option>{['leads', 'accounts', 'contacts', 'opportunities', 'activities', 'campaigns', 'products', 'quotes', 'users', 'roles'].map((x) => <option key={x}>{x}</option>)}</Select>} />
      <ErrorBox error={error} />
      {!d ? <Spinner /> : (
        <Card className="overflow-x-auto"><table className="w-full"><thead className="border-b bg-slate-50"><tr><Th>When</Th><Th>User</Th><Th>Object</Th><Th>Action</Th><Th>Changes</Th></tr></thead>
          <tbody className="divide-y">{d.data.map((r: any) => (
            <tr key={r.id}><Td className="whitespace-nowrap">{fmtDateTime(r.createdAt)}</Td><Td>{r.actorName}</Td><Td>{r.entity}</Td><Td><Badge value={r.action} tone="bg-slate-100 text-slate-700" /></Td>
              <Td className="max-w-md truncate text-xs text-slate-500">{r.changes ? JSON.stringify(r.changes) : ''}</Td></tr>))}</tbody></table>
          {d.data.length === 0 && <Empty>No entries.</Empty>}<Pager meta={d.meta} onPage={setPage} /></Card>
      )}
    </div>
  );
}
