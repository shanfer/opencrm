'use client';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtDateTime } from '@/lib/utils';
import { FieldInput } from '@/components/forms';
import { Button, Card, Empty, ErrorBox, Field, Modal, PageHeader, Pager, Spinner, Td, Th } from '@/components/ui';
import { ask } from '@/lib/feedback';

const MAP: Record<string, any> = { text: 'text', number: 'number', currency: 'currency', date: 'date', datetime: 'datetime', dropdown: 'select', checkbox: 'checkbox', email: 'email', phone: 'tel', url: 'url' };

export default function CustomObjectPage() {
  const { apiName } = useParams<{ apiName: string }>();
  const { can } = useAuth();
  const [d, setD] = useState<any>(null); const [page, setPage] = useState(1); const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<any>(null); const [vals, setVals] = useState<any>({}); const [formErr, setFormErr] = useState<string | null>(null);
  const load = useCallback(() => { setError(null); api(`/objects/${apiName}/records`, { query: { page } }).then(setD).catch((e) => setError(e.message)); }, [apiName, page]);
  useEffect(() => { setD(null); load(); }, [load]);
  if (!can('customRecords')) return <ErrorBox error="You do not have access to this section." />;
  if (!d) return error ? <ErrorBox error={error} /> : <Spinner />;
  const fields: any[] = d.object.fields;
  const fmt = (f: any, v: any) => (v === undefined || v === null ? '—' : f.type === 'checkbox' ? (v ? 'Yes' : 'No') : f.type === 'date' ? fmtDate(v) : f.type === 'datetime' ? fmtDateTime(v) : String(v));
  const open = (rec?: any) => { setEdit(rec || 'new'); setVals(rec ? { ...rec.data } : {}); setFormErr(null); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const data: any = {};
      fields.forEach((f) => { let v = vals[f.key]; if (f.type === 'datetime' && v) v = new Date(v).toISOString(); data[f.key] = v === undefined ? '' : v; });
      if (edit === 'new') await api(`/objects/${apiName}/records`, { method: 'POST', body: { data } });
      else await api(`/objects/${apiName}/records/${edit.id}`, { method: 'PATCH', body: { data } });
      setEdit(null); load();
    } catch (err: any) { setFormErr(err.message); }
  };
  return (
    <div>
      <PageHeader title={d.object.pluralLabel} actions={can('customRecords', 'create') && <Button size="sm" onClick={() => open()}><Plus className="h-3.5 w-3.5" />New {d.object.label.toLowerCase()}</Button>} />
      <Card className="overflow-x-auto"><table className="w-full"><thead className="border-b bg-slate-50"><tr>{fields.map((f) => <Th key={f.key}>{f.label}</Th>)}<Th className="text-end">Actions</Th></tr></thead>
        <tbody className="divide-y">{d.data.map((r: any) => (
          <tr key={r.id}>{fields.map((f) => <Td key={f.key}>{fmt(f, r.data[f.key])}</Td>)}
            <Td className="text-end">{can('customRecords', 'update') && <button className="me-2 text-slate-500" onClick={() => open(r)}><Pencil className="h-4 w-4" /></button>}
              {can('customRecords', 'delete') && <button className="text-red-500" onClick={async () => { if (await ask('Delete record?')) { await api(`/objects/${apiName}/records/${r.id}`, { method: 'DELETE' }); load(); } }}><Trash2 className="h-4 w-4" /></button>}</Td></tr>))}</tbody></table>
        {d.data.length === 0 && <Empty>No records yet.</Empty>}<Pager meta={d.meta} onPage={setPage} /></Card>
      {edit && (
        <Modal title={edit === 'new' ? `New ${d.object.label.toLowerCase()}` : `Edit ${d.object.label.toLowerCase()}`} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="space-y-4"><ErrorBox error={formErr} />
            <div className="grid gap-4 sm:grid-cols-2">{fields.map((f) => (
              <Field key={f.key} label={f.label} required={f.required}>
                <FieldInput f={{ key: f.key, label: f.label, type: MAP[f.type] || 'text', options: f.options, required: f.required }}
                  value={f.type === 'date' && vals[f.key] ? String(vals[f.key]).slice(0, 10) : vals[f.key]} onChange={(v) => setVals({ ...vals, [f.key]: v })} /></Field>))}</div>
            <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button type="submit">Save</Button></div>
          </form>
        </Modal>
      )}
    </div>
  );
}
