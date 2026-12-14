'use client';
import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Card, Empty, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner } from '@/components/ui';
import { ask } from '@/lib/feedback';

const TYPES = ['text', 'number', 'currency', 'date', 'datetime', 'dropdown', 'checkbox', 'email', 'phone', 'url'];
const blank = () => ({ apiName: '', label: '', pluralLabel: '', fields: [{ key: '', label: '', type: 'text', options: '', required: false }] });

export default function CustomObjectsPage() {
  const { can } = useAuth();
  const [list, setList] = useState<any[] | null>(null); const [edit, setEdit] = useState<any>(null); const [error, setError] = useState<string | null>(null); const [formErr, setFormErr] = useState<string | null>(null);
  const load = useCallback(() => api('/custom-objects', { query: { pageSize: 100 } }).then((r) => setList(r.data)).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  if (!can('customObjects')) return <ErrorBox error="You do not have access to this section." />;
  if (!list) return error ? <ErrorBox error={error} /> : <Spinner />;
  const admin = can('customObjects', 'update');
  const setField = (i: number, patch: any) => setEdit({ ...edit, fields: edit.fields.map((f: any, j: number) => (j === i ? { ...f, ...patch } : f)) });
  const save = async () => {
    setFormErr(null);
    const body = { apiName: edit.apiName, label: edit.label, pluralLabel: edit.pluralLabel,
      fields: edit.fields.filter((f: any) => f.key).map((f: any) => ({ key: f.key, label: f.label || f.key, type: f.type, required: !!f.required, options: f.type === 'dropdown' ? String(Array.isArray(f.options) ? f.options.join(',') : f.options).split(',').map((s) => s.trim()).filter(Boolean) : undefined })) };
    try {
      if (edit.id) await api(`/custom-objects/${edit.id}`, { method: 'PATCH', body }); else await api('/custom-objects', { method: 'POST', body });
      setEdit(null); load();
    } catch (e: any) { setFormErr(e.message); }
  };
  return (
    <div>
      <PageHeader title="Custom objects" subtitle="Define your own business objects; records appear under Custom in the sidebar (reload after changes)" actions={admin && <Button size="sm" onClick={() => { setEdit(blank()); setFormErr(null); }}><Plus className="h-3.5 w-3.5" />New object</Button>} />
      <ErrorBox error={error} />
      {list.length === 0 && <Card><Empty>No custom objects yet.</Empty></Card>}
      <div className="grid gap-3 md:grid-cols-2">{list.map((o) => (
        <Card key={o.id} className="p-4"><div className="flex items-center justify-between"><div><b>{o.label}</b> <code className="text-xs text-slate-500">{o.apiName}</code></div>
          {admin && <div className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => { setEdit({ ...o, fields: o.fields.map((f: any) => ({ ...f, options: (f.options || []).join(',') })) }); setFormErr(null); }}>Edit</Button>
            <Button size="sm" variant="ghost" onClick={async () => { if (await ask('Delete this object definition? Its records become inaccessible.')) { await api(`/custom-objects/${o.id}`, { method: 'DELETE' }); load(); } }}>Delete</Button></div>}</div>
          <p className="mt-1 text-xs text-slate-500">{o.fields.length} field(s): {o.fields.map((f: any) => f.label).join(', ') || '—'}</p></Card>))}</div>
      {edit && (
        <Modal title={edit.id ? 'Edit custom object' : 'New custom object'} onClose={() => setEdit(null)} wide>
          <div className="space-y-4"><ErrorBox error={formErr} />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="API name" hint="lowercase, e.g. projects"><Input value={edit.apiName} disabled={!!edit.id} onChange={(e) => setEdit({ ...edit, apiName: e.target.value })} /></Field>
              <Field label="Label"><Input value={edit.label} onChange={(e) => setEdit({ ...edit, label: e.target.value })} /></Field>
              <Field label="Plural label"><Input value={edit.pluralLabel} onChange={(e) => setEdit({ ...edit, pluralLabel: e.target.value })} /></Field>
            </div>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Fields</div>
            {edit.fields.map((f: any, i: number) => (
              <div key={i} className="grid items-end gap-2 sm:grid-cols-12">
                <div className="sm:col-span-3"><Input placeholder="key (e.g. budget)" value={f.key} onChange={(e) => setField(i, { key: e.target.value })} /></div>
                <div className="sm:col-span-3"><Input placeholder="Label" value={f.label} onChange={(e) => setField(i, { label: e.target.value })} /></div>
                <div className="sm:col-span-2"><Select value={f.type} onChange={(e) => setField(i, { type: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</Select></div>
                <div className="sm:col-span-2">{f.type === 'dropdown' && <Input placeholder="a, b, c" value={f.options} onChange={(e) => setField(i, { options: e.target.value })} />}</div>
                <label className="flex items-center gap-1 text-xs sm:col-span-1"><input type="checkbox" checked={!!f.required} onChange={(e) => setField(i, { required: e.target.checked })} />req.</label>
                <button className="text-red-500 sm:col-span-1" onClick={() => setEdit({ ...edit, fields: edit.fields.filter((_: any, j: number) => j !== i) })}><Trash2 className="h-4 w-4" /></button>
              </div>))}
            <Button variant="secondary" size="sm" onClick={() => setEdit({ ...edit, fields: [...edit.fields, { key: '', label: '', type: 'text', options: '', required: false }] })}>Add field</Button>
            <div className="flex justify-end border-t pt-3"><Button onClick={save}>Save</Button></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
