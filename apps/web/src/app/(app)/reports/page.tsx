'use client';
import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { downloadCsvUrl } from '@/lib/utils';
import Link from 'next/link';
import { csvDownloadFromRep } from './csv-helper';
import { Button, Card, Empty, ErrorBox, Field, Input, PageHeader, Select, Spinner, Td, Th } from '@/components/ui';

const TYPES = [
  ['leads', 'Leads (status, source, owner)'], ['conversion', 'Lead conversion rates'], ['opportunities', 'Opportunities by stage'],
  ['sales', 'Sales (won / lost by owner)'], ['revenue', 'Revenue by month'], ['activities', 'Activities'], ['performance', 'Sales performance'],
];

export default function ReportsPage() {
  const { can } = useAuth();
  const [type, setType] = useState('leads'); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [rep, setRep] = useState<any>(null); const [error, setError] = useState<string | null>(null);
  const [custom, setCustom] = useState<any[]>([]);
  useEffect(() => { api('/custom-reports').then((r) => setCustom(r.data)).catch(() => {}); }, []);
  useEffect(() => {
    setRep(null); setError(null);
    const p = type.startsWith('custom:') ? api(`/custom-reports/${type.slice(7)}/run`) : api(`/reports/${type}`, { query: { from, to } });
    p.then(setRep).catch((e) => setError(e.message));
  }, [type, from, to]);
  if (!can('reports')) return <ErrorBox error="You do not have access to this section." />;
  const chartRows = rep && rep.chart?.filter ? rep.rows.filter((r: any) => Object.entries(rep.chart.filter).every(([k, v]) => r[k] === v)) : rep?.rows;
  return (
    <div>
      <PageHeader title="Reports" actions={<>
        <Link href="/reports/builder"><Button variant="secondary" size="sm">Report builder</Button></Link>
        {can('reports', 'export') && (type.startsWith('custom:') ? <Button variant="secondary" size="sm" onClick={() => rep && csvDownloadFromRep(rep, rep.title)}><Download className="h-3.5 w-3.5" />Export CSV</Button> : <a href={downloadCsvUrl(`/reports/${type}`, { from, to, format: 'csv' })}><Button variant="secondary" size="sm"><Download className="h-3.5 w-3.5" />Export CSV</Button></a>)}
      </>} />
      <Card className="mb-4 flex flex-wrap items-end gap-3 p-4">
        <Field label="Report"><Select value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}{custom.length > 0 && <optgroup label="My & shared reports">{custom.map((c) => <option key={c.id} value={`custom:${c.id}`}>{c.name}</option>)}</optgroup>}</Select></Field>
        <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </Card>
      <ErrorBox error={error} />
      {!rep && !error && <Spinner />}
      {rep && (
        <div className="space-y-4">
          <h2 className="font-semibold">{rep.title}</h2>
          {rep.rows.length === 0 ? <Empty>No data for this period.</Empty> : (
            <>
              <Card className="p-4"><ResponsiveContainer width="100%" height={260}><BarChart data={chartRows}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey={rep.chart.x} fontSize={11} /><YAxis fontSize={11} /><Tooltip /><Bar dataKey={rep.chart.y} fill="#6366f1" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></Card>
              <Card className="overflow-x-auto"><table className="w-full"><thead className="border-b bg-slate-50"><tr>{rep.columns.map((c: any) => <Th key={c.key}>{c.label}</Th>)}</tr></thead>
                <tbody className="divide-y">{rep.rows.map((r: any, i: number) => <tr key={i}>{rep.columns.map((c: any) => <Td key={c.key}>{r[c.key]}</Td>)}</tr>)}</tbody></table></Card>
            </>
          )}
        </div>
      )}
    </div>
  );
}
