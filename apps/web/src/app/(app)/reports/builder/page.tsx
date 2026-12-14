'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Card, Empty, ErrorBox, Field, Input, PageHeader, Select, Spinner, Td, Th } from '@/components/ui';
import { ask, toast } from '@/lib/feedback';

const OPS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'empty', 'notEmpty'];

function csvDownload(rep: any, name: string) {
  const esc = (v: any) => { let s = v === null || v === undefined ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const text = [rep.columns.map((c: any) => esc(c.label)).join(','), ...rep.rows.map((r: any) => rep.columns.map((c: any) => esc(r[c.key])).join(','))].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = `${name || 'report'}.csv`; a.click();
}

export default function BuilderPage() {
  const { can } = useAuth();
  const [catalog, setCatalog] = useState<any[] | null>(null);
  const [cfg, setCfg] = useState<any>({ entity: 'leads', groupBy: '', metric: 'count', metricField: '', filters: [], from: '', to: '' });
  const [rep, setRep] = useState<any>(null); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { api('/custom-reports/catalog').then((r) => setCatalog(r.data)).catch((e) => setError(e.message)); }, []);
  if (!can('reports')) return <ErrorBox error="You do not have access to this section." />;
  if (!catalog) return error ? <ErrorBox error={error} /> : <Spinner />;
  const ent = catalog.find((e) => e.entity === cfg.entity) || catalog[0];
  const body = () => ({ entity: cfg.entity, groupBy: cfg.groupBy || undefined, metric: cfg.metric, metricField: cfg.metric === 'count' ? undefined : cfg.metricField || undefined, from: cfg.from || undefined, to: cfg.to || undefined,
    filters: cfg.filters.filter((f: any) => f.field).map((f: any) => ({ field: f.field, op: f.op, value: /^-?\d+(\.\d+)?$/.test(f.value) ? Number(f.value) : f.value === 'true' ? true : f.value === 'false' ? false : f.value })) });
  const run = async () => { setBusy(true); setError(null); try { setRep(await api('/custom-reports/run', { method: 'POST', body: body() })); } catch (e: any) { setError(e.message); } setBusy(false); };
  const save = async () => {
    const name = prompt('Report name?'); if (!name) return;
    const share = can('reports', 'manage') && await ask('Share with everyone in your organization?');
    try { await api('/custom-reports', { method: 'POST', body: { name, isShared: share, config: body() } }); toast.success('Saved. Find it in the report list on the Reports page.'); } catch (e: any) { setError(e.message); }
  };
  const setF = (i: number, p: any) => setCfg({ ...cfg, filters: cfg.filters.map((f: any, j: number) => (j === i ? { ...f, ...p } : f)) });
  return (
    <div>
      <PageHeader title="Report builder" subtitle="Group and summarise your data, then save it" actions={<Link href="/reports"><Button size="sm" variant="secondary">Back to reports</Button></Link>} />
      <Card className="mb-4 space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Data"><Select value={cfg.entity} onChange={(e) => setCfg({ ...cfg, entity: e.target.value, groupBy: '', metricField: '', filters: [] })}>{catalog.map((e) => <option key={e.entity} value={e.entity}>{e.entity}</option>)}</Select></Field>
          <Field label="Group by"><Select value={cfg.groupBy} onChange={(e) => setCfg({ ...cfg, groupBy: e.target.value })}><option value="">(no grouping)</option>{ent.groupBy.map(([k, l]: any) => <option key={k} value={k}>{l}</option>)}</Select></Field>
          <Field label="Calculate"><Select value={cfg.metric} onChange={(e) => setCfg({ ...cfg, metric: e.target.value })}><option value="count">Count of records</option>{ent.numeric.length > 0 && <><option value="sum">Sum</option><option value="avg">Average</option></>}</Select></Field>
          {cfg.metric !== 'count' && <Field label="Of field"><Select value={cfg.metricField} onChange={(e) => setCfg({ ...cfg, metricField: e.target.value })}><option value="">Select…</option>{ent.numeric.map(([k, l]: any) => <option key={k} value={k}>{l}</option>)}</Select></Field>}
          <Field label="Created from"><Input type="date" value={cfg.from} onChange={(e) => setCfg({ ...cfg, from: e.target.value })} /></Field>
          <Field label="Created to"><Input type="date" value={cfg.to} onChange={(e) => setCfg({ ...cfg, to: e.target.value })} /></Field>
        </div>
        <div><div className="mb-2 flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Filters (all must match)</span>
          <Button size="sm" variant="secondary" onClick={() => setCfg({ ...cfg, filters: [...cfg.filters, { field: ent.filters[0]?.[0] || '', op: 'eq', value: '' }] })}><Plus className="h-3.5 w-3.5" />Add filter</Button></div>
          {cfg.filters.map((f: any, i: number) => (
            <div key={i} className="mb-2 grid gap-2 sm:grid-cols-12">
              <div className="sm:col-span-4"><Select value={f.field} onChange={(e) => setF(i, { field: e.target.value })}>{ent.filters.map(([k, l]: any) => <option key={k} value={k}>{l}</option>)}</Select></div>
              <div className="sm:col-span-3"><Select value={f.op} onChange={(e) => setF(i, { op: e.target.value })}>{OPS.map((o) => <option key={o}>{o}</option>)}</Select></div>
              <div className="sm:col-span-4"><Input value={f.value} onChange={(e) => setF(i, { value: e.target.value })} /></div>
              <button className="text-red-500 sm:col-span-1" onClick={() => setCfg({ ...cfg, filters: cfg.filters.filter((_: any, j: number) => j !== i) })}><Trash2 className="h-4 w-4" /></button>
            </div>))}</div>
        <div className="flex gap-2"><Button loading={busy} onClick={run}>Run report</Button>{rep && <Button variant="secondary" onClick={save}>Save report</Button>}{rep && <Button variant="secondary" onClick={() => csvDownload(rep, 'custom-report')}><Download className="h-3.5 w-3.5" />CSV</Button>}</div>
      </Card>
      <ErrorBox error={error} />
      {rep && (rep.rows.length === 0 ? <Empty>No data matches.</Empty> : (
        <div className="space-y-4">
          {rep.truncated && <p className="text-xs text-amber-600">Only the first 20,000 records were used.</p>}
          <Card className="p-4"><ResponsiveContainer width="100%" height={260}><BarChart data={rep.rows}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey={rep.chart.x} fontSize={11} /><YAxis fontSize={11} /><Tooltip /><Bar dataKey={rep.chart.y} fill="#6366f1" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></Card>
          <Card className="overflow-x-auto"><table className="w-full"><thead className="border-b bg-slate-50"><tr>{rep.columns.map((c: any) => <Th key={c.key}>{c.label}</Th>)}</tr></thead>
            <tbody className="divide-y">{rep.rows.map((r: any, i: number) => <tr key={i}>{rep.columns.map((c: any) => <Td key={c.key}>{r[c.key]}</Td>)}</tr>)}</tbody></table></Card>
        </div>))}
    </div>
  );
}
