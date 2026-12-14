'use client';
import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, Textarea } from '@/components/ui';
import { ask } from '@/lib/feedback';

const FIELDS = [['firstName', 'First name'], ['lastName', 'Last name'], ['company', 'Company'], ['email', 'Email'], ['phone', 'Phone'], ['description', 'Message']];
const blank = () => ({ name: '', fields: [{ key: 'firstName' }, { key: 'lastName', required: true }, { key: 'email', required: true }, { key: 'description' }], successMessage: 'Thank you! We will be in touch soon.', redirectUrl: '', assignTo: '', source: 'Web Form', isActive: true });

export default function WebFormsPage() {
  const { can } = useAuth();
  const { t } = useI18n();
  const [forms, setForms] = useState<any[] | null>(null); const [users, setUsers] = useState<any[]>([]); const [queues, setQueues] = useState<any[]>([]);
  const [edit, setEdit] = useState<any>(null); const [show, setShow] = useState<any>(null); const [error, setError] = useState<string | null>(null); const [formErr, setFormErr] = useState<string | null>(null);
  const load = useCallback(() => {
    api('/web-forms').then((r) => setForms(r.data)).catch((e) => setError(e.message));
    api('/lookup/users').then((r) => setUsers(r.data)).catch(() => {});
    api('/lead-queues', { query: { pageSize: 100 } }).then((r) => setQueues(r.data)).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!can('forms')) return <ErrorBox error={t('You do not have access to this section.')} />;
  if (!forms) return error ? <ErrorBox error={error} /> : <Spinner />;
  const admin = can('forms', 'update');
  const has = (k: string) => edit.fields.find((f: any) => f.key === k);
  const toggle = (k: string) => setEdit({ ...edit, fields: has(k) ? edit.fields.filter((f: any) => f.key !== k) : [...edit.fields, { key: k }] });
  const req = (k: string, v: boolean) => setEdit({ ...edit, fields: edit.fields.map((f: any) => (f.key === k ? { ...f, required: v } : f)) });
  const save = async () => {
    setFormErr(null);
    const body = { name: edit.name, fields: edit.fields, successMessage: edit.successMessage, redirectUrl: edit.redirectUrl || null, assignTo: edit.assignTo || null, source: edit.source, isActive: edit.isActive };
    try { if (edit.id) await api(`/web-forms/${edit.id}`, { method: 'PATCH', body }); else await api('/web-forms', { method: 'POST', body }); setEdit(null); load(); } catch (e: any) { setFormErr(e.message); }
  };
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const snippet = (f: any) => `<form method="POST" action="${origin}/api/public/forms/${f.token}">\n${(f.fields as any[]).map((x) => `  <label>${x.label || FIELDS.find(([k]) => k === x.key)?.[1]} <input name="${x.key}"${x.key === 'lastName' || x.required ? ' required' : ''}></label>`).join('\n')}\n  <input type="text" name="hp_website" style="display:none" tabindex="-1" autocomplete="off">\n  <button type="submit">Send</button>\n</form>`;
  const target = (a: string | null) => !a ? 'Unassigned' : a.startsWith('user:') ? `User: ${users.find((u) => 'user:' + u.id === a)?.label || '?'}` : `Queue: ${queues.find((q) => 'queue:' + q.id === a)?.name || '?'}`;
  return (
    <div>
      <PageHeader title={t('Web forms')} subtitle="Capture leads from your website. Each submission creates a lead and runs your workflow rules." actions={admin && <Button size="sm" onClick={() => { setEdit(blank()); setFormErr(null); }}><Plus className="h-3.5 w-3.5" />{t('New')}</Button>} />
      <ErrorBox error={error} />
      {forms.length === 0 && <Card><Empty>No web forms yet.</Empty></Card>}
      <div className="space-y-3">{forms.map((f) => (
        <Card key={f.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><div className="font-medium">{f.name} <Badge value={f.isActive ? 'Active' : 'Inactive'} tone={f.isActive ? 'bg-green-100 text-green-700' : 'bg-slate-200 text-slate-600'} /></div>
            <div className="text-xs text-slate-500">{f.submissions} submission(s) · {target(f.assignTo)} · source “{f.source}”</div></div>
          <div className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => setShow(f)}>Embed / link</Button>
            {admin && <><Button size="sm" variant="secondary" onClick={() => { setEdit({ ...f, redirectUrl: f.redirectUrl || '', assignTo: f.assignTo || '' }); setFormErr(null); }}>{t('Edit')}</Button>
              <Button size="sm" variant="ghost" onClick={async () => { if (await ask('Delete this form? Its public link stops working.')) { await api(`/web-forms/${f.id}`, { method: 'DELETE' }); load(); } }}>{t('Delete')}</Button></>}</div>
        </Card>))}</div>
      {edit && (
        <Modal title={edit.id ? 'Edit web form' : 'New web form'} onClose={() => setEdit(null)}>
          <div className="space-y-4"><ErrorBox error={formErr} />
            <Field label="Form name"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <div><div className="mb-1 text-xs font-medium text-slate-600">Fields</div>
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">{FIELDS.map(([k, l]) => (
                <div key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!has(k)} disabled={k === 'lastName'} onChange={() => toggle(k)} />{l}
                  {has(k) && k !== 'lastName' && <label className="ms-auto flex items-center gap-1 text-xs text-slate-500"><input type="checkbox" checked={!!has(k).required} onChange={(e) => req(k, e.target.checked)} />required</label>}</div>))}</div></div>
            <Field label="Assign new leads to">
              <Select value={edit.assignTo} onChange={(e) => setEdit({ ...edit, assignTo: e.target.value })}><option value="">Nobody (a workflow rule may assign)</option>
                {queues.length > 0 && <optgroup label="Queues (round-robin)">{queues.map((q) => <option key={q.id} value={`queue:${q.id}`}>{q.name}</option>)}</optgroup>}
                <optgroup label="Users">{users.map((u) => <option key={u.id} value={`user:${u.id}`}>{u.label}</option>)}</optgroup></Select></Field>
            <Field label="Lead source"><Input value={edit.source} onChange={(e) => setEdit({ ...edit, source: e.target.value })} /></Field>
            <Field label="Thank-you message"><Textarea value={edit.successMessage} onChange={(e) => setEdit({ ...edit, successMessage: e.target.value })} /></Field>
            <Field label="Redirect to this URL after submit (optional)"><Input type="url" value={edit.redirectUrl} onChange={(e) => setEdit({ ...edit, redirectUrl: e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} />Accepting submissions</label>
            <div className="flex justify-end"><Button onClick={save} disabled={!edit.name}>{t('Save')}</Button></div></div>
        </Modal>
      )}
      {show && (
        <Modal title={`Embed: ${show.name}`} onClose={() => setShow(null)} wide>
          <div className="space-y-4 text-sm">
            <Field label="Hosted page (share this link)"><Input readOnly value={`${origin}/f/${show.token}`} onFocus={(e) => e.target.select()} /></Field>
            <Field label="Embed with an iframe"><Textarea readOnly rows={2} value={`<iframe src="${origin}/f/${show.token}" width="100%" height="520" style="border:0"></iframe>`} onFocus={(e) => e.target.select()} /></Field>
            <Field label="Or paste this HTML form into your own site"><Textarea readOnly rows={9} value={snippet(show)} onFocus={(e) => e.target.select()} /></Field>
            <p className="text-xs text-slate-500">These links must be reachable from the internet to work on a public website (your server needs a public address and HTTPS).</p>
          </div>
        </Modal>
      )}
    </div>
  );
}
