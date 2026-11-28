'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtMoney } from '@/lib/utils';
import { Badge, Button, Card, Empty, ErrorBox, Input, PageHeader, Pager, Select, Spinner, Td, Th } from '@/components/ui';

export default function QuotesPage() {
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]); const [meta, setMeta] = useState<any>(null); const [page, setPage] = useState(1);
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setLoading(true);
    api('/quotes', { query: { q, status, page } }).then((r) => { setRows(r.data); setMeta(r.meta); }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [q, status, page]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  if (!can('quotes')) return <ErrorBox error="You do not have access to this section." />;
  return (
    <div>
      <PageHeader title="Quotes" actions={can('quotes', 'create') ? <Link href="/quotes/new"><Button size="sm"><Plus className="h-3.5 w-3.5" />New quote</Button></Link> : undefined} />
      <div className="mb-3 flex gap-2">
        <Input className="w-56" placeholder="Search quotes…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <Select className="w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">Status: all</option>{['Draft', 'Sent', 'Accepted', 'Rejected', 'Expired'].map((s) => <option key={s}>{s}</option>)}</Select>
      </div>
      <ErrorBox error={error} />
      <Card className="overflow-hidden">
        <table className="w-full"><thead className="border-b bg-slate-50"><tr><Th>Number</Th><Th>Name</Th><Th>Account</Th><Th>Status</Th><Th>Total</Th><Th>Valid until</Th></tr></thead>
          <tbody className="divide-y">{rows.map((r) => (
            <tr key={r.id} className="hover:bg-slate-50"><Td><Link className="font-medium text-brand-700 hover:underline" href={`/quotes/${r.id}`}>{r.number}</Link></Td><Td>{r.name}</Td>
              <Td>{r.account?.name || '—'}</Td><Td><Badge value={r.status} /></Td><Td>{fmtMoney(r.total)}</Td><Td>{fmtDate(r.validUntil)}</Td></tr>))}</tbody></table>
        {loading && <Spinner />}{!loading && rows.length === 0 && <Empty>No quotes yet.</Empty>}
        <Pager meta={meta} onPage={setPage} />
      </Card>
    </div>
  );
}
