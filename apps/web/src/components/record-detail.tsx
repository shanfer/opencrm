'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, FileText, Pencil, Trash2, UserPlus, Paperclip, Download, Mail } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { api, upload } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { FieldDef, RESOURCES, ResDef } from '@/lib/resources';
import { cn, fmtDate, fmtDateTime, fmtMoney } from '@/lib/utils';
import { LookupSelect, RecordForm, customToFields } from './forms';
import { ResourceList } from './resource-list';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, Tabs, Td, Th } from './ui';
import { ask, toast } from '@/lib/feedback';

const WITH_FILES = ['leads', 'accounts', 'contacts', 'opportunities'];
const WITH_EMAIL = ['leads', 'accounts', 'contacts', 'opportunities'];

function LookupLabel({ resource, id, hrefBase }: { resource: string; id: string; hrefBase?: string }) {
  const [label, setLabel] = useState('…');
  useEffect(() => { api(`/lookup/${resource}`, { query: { id } }).then((r) => setLabel(r.data[0]?.label || '—')).catch(() => setLabel('—')); }, [resource, id]);
  return hrefBase ? <Link className="text-brand-700 hover:underline" href={`${hrefBase}/${id}`}>{label}</Link> : <>{label}</>;
}

const LOOKUP_HREF: Record<string, string> = { accounts: '/accounts', contacts: '/contacts', campaigns: '/campaigns', opportunities: '/opportunities' };

function show(f: FieldDef, r: any, value: any) {
  if (value === null || value === undefined || value === '') return <span className="text-slate-400">—</span>;
  switch (f.type) {
    case 'lookup':
      if (f.lookup === 'users') return r.owner?.name || '—';
      if (f.lookup === 'stages') return r.stage?.name || '—';
      return <LookupLabel resource={f.lookup!} id={value} hrefBase={LOOKUP_HREF[f.lookup!]} />;
    case 'date': return fmtDate(value);
    case 'datetime': return fmtDateTime(value);
    case 'currency': return fmtMoney(value);
    case 'checkbox': return value ? 'Yes' : 'No';
    case 'email': return <a className="text-brand-700 hover:underline" href={`mailto:${value}`}>{value}</a>;
    case 'url': return /^https?:\/\//.test(value) ? <a className="text-brand-700 hover:underline" target="_blank" rel="noopener noreferrer" href={value}>{value}</a> : String(value);
    case 'select': return f.key === 'status' || f.key === 'priority' ? <Badge value={value} /> : String(value);
    default: return <span className="whitespace-pre-wrap">{String(value)}</span>;
  }
}

export function RecordDetail({ res, id }: { res: ResDef; id: string }) {
  const { can } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const [emailing, setEmailing] = useState(false);
  const [rec, setRec] = useState<any>(null);
  const [defs, setDefs] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState('details');
  const [editing, setEditing] = useState(false);
  const [converting, setConverting] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const load = useCallback(async () => {
    try { setRec(await api(`/${res.route}/${id}`)); } catch (e: any) { setError(e.message); }
  }, [res.route, id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (res.custom) api('/custom-fields', { query: { entity: res.key, pageSize: 200 } }).then((r) => setDefs(r.data)).catch(() => {}); }, [res]);

  if (error) return <ErrorBox error={error} />;
  if (!rec) return <Spinner />;

  const tabs = [{ id: 'details', label: 'Details' }];
  if (WITH_FILES.includes(res.key) && can('activities')) tabs.push({ id: 'activities', label: 'Activities' });
  if (['accounts', 'contacts'].includes(res.key)) tabs.push({ id: 'related', label: 'Related' });
  if (res.key === 'opportunities' && can('products')) tabs.push({ id: 'products', label: 'Products' });
  if (res.key === 'campaigns') tabs.push({ id: 'members', label: 'Members & performance' });
  if (WITH_EMAIL.includes(res.key) && can('email')) tabs.push({ id: 'emails', label: 'Emails' });
  if (WITH_FILES.includes(res.key) && can('attachments')) tabs.push({ id: 'files', label: 'Files' });
  tabs.push({ id: 'history', label: 'History' });

  const remove = async () => {
    if (!await ask(`Delete this ${res.singular.toLowerCase()}?`)) return;
    try { await api(`/${res.route}/${id}`, { method: 'DELETE' }); router.replace(`/${res.route}`); } catch (e: any) { toast.error(e.message); }
  };

  return (
    <div>
      <PageHeader
        title={res.nameOf(rec) || res.singular}
        subtitle={res.singular}
        actions={<>
          {res.key === 'leads' && !rec.convertedAt && can('leads', 'update') && can('accounts', 'create') && <Button variant="secondary" size="sm" onClick={() => setConverting(true)}><ArrowRightLeft className="h-3.5 w-3.5" />{t('Convert')}</Button>}
          {res.key === 'leads' && !rec.convertedAt && can('leads', 'update') && <Button variant="secondary" size="sm" onClick={() => setAssigning(true)}><UserPlus className="h-3.5 w-3.5" />{t('Assign')}</Button>}
          {res.key === 'opportunities' && can('quotes', 'create') && <Link href={`/quotes/new?opportunityId=${id}`}><Button variant="secondary" size="sm"><FileText className="h-3.5 w-3.5" />{t('New quote')}</Button></Link>}
          {WITH_EMAIL.includes(res.key) && can('email', 'create') && <Button variant="secondary" size="sm" onClick={() => setEmailing(true)}><Mail className="h-3.5 w-3.5" />{t('Send email')}</Button>}
          {can(res.perm, 'update') && <Button variant="secondary" size="sm" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" />{t('Edit')}</Button>}
          {can(res.perm, 'delete') && <Button variant="danger" size="sm" onClick={remove}><Trash2 className="h-3.5 w-3.5" />{t('Delete')}</Button>}
        </>}
      />
      {res.key === 'opportunities' && <StagePath rec={rec} canEdit={can('opportunities', 'update')} onChanged={load} />}
      {res.key === 'leads' && rec.convertedAt && (
        <div className="mb-4 rounded-md border border-purple-200 bg-purple-50 px-4 py-2 text-sm text-purple-800">
          Converted {fmtDate(rec.convertedAt)} →{' '}
          {rec.convertedAccountId && <Link className="underline" href={`/accounts/${rec.convertedAccountId}`}>Account</Link>}{' · '}
          {rec.convertedContactId && <Link className="underline" href={`/contacts/${rec.convertedContactId}`}>Contact</Link>}
          {rec.convertedOpportunityId && <>{' · '}<Link className="underline" href={`/opportunities/${rec.convertedOpportunityId}`}>Opportunity</Link></>}
        </div>
      )}
      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'details' && (
        <Card className="p-5">
          <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
            {res.fields.map((f) => (
              <div key={f.key} className={cn(f.span === 2 && 'sm:col-span-2')}>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{t(f.label)}</dt>
                <dd className="mt-0.5 text-sm">{show(f, rec, rec[f.key])}</dd>
              </div>
            ))}
            {res.key === 'leads' && <div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Score</dt><dd className="mt-0.5 text-sm">{rec.score} / 100</dd></div>}
            {defs.map((d) => {
              const f = customToFields([d])[0];
              return <div key={d.id}><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{d.label}</dt><dd className="mt-0.5 text-sm">{show(f, rec, rec.custom?.[d.key])}</dd></div>;
            })}
            <div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Created</dt><dd className="mt-0.5 text-sm">{fmtDateTime(rec.createdAt)}</dd></div>
            <div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Last modified</dt><dd className="mt-0.5 text-sm">{fmtDateTime(rec.updatedAt)}</dd></div>
          </dl>
        </Card>
      )}

      {tab === 'activities' && <ResourceList res={RESOURCES.activities} embedded extraQuery={{ relatedType: res.key, relatedId: id }} preset={{ relatedType: res.key, relatedId: id }} />}

      {tab === 'related' && (
        <div className="space-y-8">
          {res.key === 'accounts' && can('contacts') && <section><h3 className="mb-2 font-semibold">Contacts</h3><ResourceList res={RESOURCES.contacts} embedded extraQuery={{ accountId: id }} preset={{ accountId: id }} /></section>}
          {can('opportunities') && <section><h3 className="mb-2 font-semibold">Opportunities</h3>
            <ResourceList res={RESOURCES.opportunities} embedded extraQuery={res.key === 'accounts' ? { accountId: id } : { contactId: id }}
              preset={res.key === 'accounts' ? { accountId: id } : { contactId: id, accountId: rec.accountId || undefined }} /></section>}
        </div>
      )}

      {tab === 'products' && <ProductsPanel id={id} canEdit={can('opportunities', 'update')} />}
      {tab === 'members' && <CampaignPanel id={id} canEdit={can('campaigns', 'update')} />}
      {tab === 'emails' && <EmailLogPanel type={res.key} id={id} />}
      {tab === 'files' && <FilesPanel type={res.key} id={id} />}
      {tab === 'history' && <HistoryPanel type={res.key} id={id} />}

      {editing && (
        <RecordForm title={`Edit ${res.singular.toLowerCase()}`} fields={res.fields} customEntity={res.custom ? res.key : undefined} initial={rec}
          onClose={() => setEditing(false)} onSubmit={async (p) => { await api(`/${res.route}/${id}`, { method: 'PATCH', body: p }); setEditing(false); load(); }} />
      )}
      {emailing && <EmailModal type={res.key} id={id} rec={rec} onClose={() => setEmailing(false)} onSent={() => { setEmailing(false); setTab('emails'); }} />}
      {converting && <ConvertModal lead={rec} onClose={() => setConverting(false)} />}
      {assigning && <AssignModal id={id} onClose={() => setAssigning(false)} onDone={() => { setAssigning(false); load(); }} />}
    </div>
  );
}

function StagePath({ rec, canEdit, onChanged }: { rec: any; canEdit: boolean; onChanged: () => void }) {
  const [stages, setStages] = useState<any[]>([]);
  useEffect(() => { api('/lookup/stages').then((r) => setStages(r.data)); }, []);
  const [busy, setBusy] = useState(false);
  const move = async (stageId: string) => {
    if (!canEdit || stageId === rec.stageId) return;
    setBusy(true);
    try { await api(`/opportunities/${rec.id}`, { method: 'PATCH', body: { stageId } }); onChanged(); } catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };
  const idx = stages.findIndex((s) => s.id === rec.stageId);
  return (
    <div className="mb-4 flex flex-wrap gap-1">
      {stages.map((s, i) => (
        <button key={s.id} disabled={busy || !canEdit} onClick={() => move(s.id)}
          className={cn('rounded-md px-3 py-1.5 text-xs font-medium', i === idx ? 'bg-brand-600 text-white' : i < idx ? 'bg-brand-100 text-brand-700' : 'bg-slate-200 text-slate-600 hover:bg-slate-300')}>{s.label}</button>
      ))}
    </div>
  );
}

function ConvertModal({ lead, onClose }: { lead: any; onClose: () => void }) {
  const router = useRouter();
  const { can } = useAuth();
  const [f, setF] = useState({ accountId: '', accountName: lead.company || '', createOpportunity: true, opportunityName: '', amount: '', expectedCloseDate: '' });
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      const r = await api(`/leads/${lead.id}/convert`, { method: 'POST', body: { ...f, accountId: f.accountId || null, accountName: f.accountName || null, opportunityName: f.opportunityName || null, expectedCloseDate: f.expectedCloseDate || null } });
      router.replace(`/accounts/${r.accountId}`);
    } catch (err: any) { setError(err.message); setBusy(false); }
  };
  return (
    <Modal title="Convert lead" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-600">Creates a contact and an account (or attaches to an existing account), and optionally an opportunity.</p>
        <ErrorBox error={error} />
        <Field label="Attach to existing account (optional)"><LookupSelect resource="accounts" value={f.accountId} onChange={(id) => setF({ ...f, accountId: id })} /></Field>
        {!f.accountId && <Field label="New account name"><Input value={f.accountName} onChange={(e) => setF({ ...f, accountName: e.target.value })} /></Field>}
        {can('opportunities', 'create') && (
          <>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.createOpportunity} onChange={(e) => setF({ ...f, createOpportunity: e.target.checked })} />Create an opportunity</label>
            {f.createOpportunity && (
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Opportunity name"><Input value={f.opportunityName} onChange={(e) => setF({ ...f, opportunityName: e.target.value })} /></Field>
                <Field label="Amount"><Input type="number" min="0" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
                <Field label="Expected close"><Input type="date" value={f.expectedCloseDate} onChange={(e) => setF({ ...f, expectedCloseDate: e.target.value })} /></Field>
              </div>
            )}
          </>
        )}
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Convert</Button></div>
      </form>
    </Modal>
  );
}

function AssignModal({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  const [owner, setOwner] = useState(''); const [error, setError] = useState<string | null>(null);
  return (
    <Modal title="Assign lead" onClose={onClose}>
      <div className="space-y-4"><ErrorBox error={error} />
        <Field label="New owner"><LookupSelect resource="users" value={owner} onChange={setOwner} required /></Field>
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={!owner} onClick={async () => { try { await api(`/leads/${id}/assign`, { method: 'POST', body: { ownerId: owner } }); onDone(); } catch (e: any) { setError(e.message); } }}>Assign</Button></div>
      </div>
    </Modal>
  );
}

function ProductsPanel({ id, canEdit }: { id: string; canEdit: boolean }) {
  const [rows, setRows] = useState<any[] | null>(null); const [msg, setMsg] = useState<string | null>(null); const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api(`/opportunities/${id}/products`).then((r) => setRows(r.data.map((i: any) => ({ productId: i.productId, quantity: i.quantity, unitPrice: Number(i.unitPrice), discountPct: Number(i.discountPct) })))).catch((e) => setError(e.message));
  }, [id]);
  if (!rows) return error ? <ErrorBox error={error} /> : <Spinner />;
  const set = (i: number, patch: any) => setRows((r) => r!.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const total = rows.reduce((a, r) => a + r.quantity * r.unitPrice * (1 - (r.discountPct || 0) / 100), 0);
  const save = async () => {
    setError(null); setMsg(null);
    try { await api(`/opportunities/${id}/products`, { method: 'PUT', body: { items: rows } }); setMsg('Saved'); } catch (e: any) { setError(e.message); }
  };
  return (
    <Card className="p-4">
      <ErrorBox error={error} />{msg && <p className="mb-2 text-sm text-green-700">{msg}</p>}
      <table className="w-full"><thead><tr><Th>Product</Th><Th>Qty</Th><Th>Unit price</Th><Th>Disc %</Th><Th className="text-end">Line total</Th><Th /></tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i}>
            <Td className="min-w-56"><LookupSelect resource="products" value={r.productId} disabled={!canEdit} onChange={(pid, item) => set(i, { productId: pid, ...(item ? { unitPrice: item.extra.price } : {}) })} /></Td>
            <Td><Input className="w-20" type="number" min="1" value={r.quantity} disabled={!canEdit} onChange={(e) => set(i, { quantity: Number(e.target.value) })} /></Td>
            <Td><Input className="w-28" type="number" min="0" step="0.01" value={r.unitPrice} disabled={!canEdit} onChange={(e) => set(i, { unitPrice: Number(e.target.value) })} /></Td>
            <Td><Input className="w-20" type="number" min="0" max="100" value={r.discountPct} disabled={!canEdit} onChange={(e) => set(i, { discountPct: Number(e.target.value) })} /></Td>
            <Td className="text-end">{fmtMoney(r.quantity * r.unitPrice * (1 - (r.discountPct || 0) / 100))}</Td>
            <Td>{canEdit && <button className="text-red-500" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button>}</Td>
          </tr>))}</tbody></table>
      {rows.length === 0 && <Empty>No products on this opportunity.</Empty>}
      <div className="mt-3 flex items-center justify-between">
        <div>{canEdit && <Button variant="secondary" size="sm" onClick={() => setRows([...rows, { productId: '', quantity: 1, unitPrice: 0, discountPct: 0 }])}>Add product</Button>}</div>
        <div className="flex items-center gap-4"><span className="text-sm font-semibold">Total: {fmtMoney(total)}</span>{canEdit && <Button size="sm" onClick={save}>Save products</Button>}</div>
      </div>
    </Card>
  );
}

function CampaignPanel({ id, canEdit }: { id: string; canEdit: boolean }) {
  const [perf, setPerf] = useState<any>(null); const [members, setMembers] = useState<any[]>([]);
  const [type, setType] = useState('leads'); const [pick, setPick] = useState(''); const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api(`/campaigns/${id}/performance`).then(setPerf).catch((e) => setError(e.message));
    api(`/campaigns/${id}/members`).then((r) => setMembers(r.data)).catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => { load(); }, [load]);
  const stat = (l: string, v: any) => <Card className="p-3"><div className="text-xs text-slate-500">{l}</div><div className="text-lg font-semibold">{v}</div></Card>;
  return (
    <div className="space-y-4">
      <ErrorBox error={error} />
      {perf && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
          {stat('Members', perf.members)}{stat('Responded', perf.responded)}{stat('Converted leads', perf.convertedLeads)}
          {stat('Won deals', perf.wonOpportunities)}{stat('Won revenue', fmtMoney(perf.wonRevenue))}{stat('ROI', perf.roi === null ? '—' : `${perf.roi}%`)}
        </div>
      )}
      {canEdit && (
        <Card className="flex flex-wrap items-end gap-3 p-4">
          <Field label="Add"><Select value={type} onChange={(e) => { setType(e.target.value); setPick(''); }}><option value="leads">Lead</option><option value="contacts">Contact</option></Select></Field>
          <Field label="Record" className="min-w-64"><LookupSelect key={type} resource={type} value={pick} onChange={setPick} /></Field>
          <Button disabled={!pick} onClick={async () => { try { await api(`/campaigns/${id}/members`, { method: 'POST', body: { memberType: type, ids: [pick] } }); setPick(''); load(); } catch (e: any) { setError(e.message); } }}>Add member</Button>
        </Card>
      )}
      <Card className="overflow-hidden"><table className="w-full"><thead className="border-b bg-slate-50"><tr><Th>Name</Th><Th>Type</Th><Th>Email</Th><Th>Status</Th><Th /></tr></thead>
        <tbody className="divide-y">{members.map((m) => (
          <tr key={m.id}><Td>{m.name}</Td><Td>{m.memberType === 'leads' ? 'Lead' : 'Contact'}</Td><Td>{m.email || '—'}</Td>
            <Td>{canEdit ? <Select className="w-36" value={m.status} onChange={async (e) => { await api(`/campaigns/${id}/members/${m.id}`, { method: 'PATCH', body: { status: e.target.value } }); load(); }}>
              {['Sent', 'Responded', 'Converted', 'Bounced', 'Unsubscribed'].map((s) => <option key={s}>{s}</option>)}</Select> : m.status}</Td>
            <Td>{canEdit && <button className="text-red-500" onClick={async () => { await api(`/campaigns/${id}/members/${m.id}`, { method: 'DELETE' }); load(); }}><Trash2 className="h-4 w-4" /></button>}</Td></tr>))}</tbody></table>
        {members.length === 0 && <Empty>No members yet.</Empty>}</Card>
    </div>
  );
}

function FilesPanel({ type, id }: { type: string; id: string }) {
  const { can } = useAuth();
  const [files, setFiles] = useState<any[]>([]); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const load = useCallback(() => api('/attachments', { query: { relatedType: type, relatedId: id } }).then((r) => setFiles(r.data)).catch((e) => setError(e.message)), [type, id]);
  useEffect(() => { load(); }, [load]);
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return;
    setBusy(true); setError(null);
    const fd = new FormData(); fd.append('relatedType', type); fd.append('relatedId', id); fd.append('file', f);
    try { await upload('/attachments', fd); load(); } catch (err: any) { setError(err.message); }
    setBusy(false); e.target.value = '';
  };
  return (
    <Card className="p-4">
      <ErrorBox error={error} />
      {can('attachments', 'create') && <label className="mb-3 inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50"><Paperclip className="h-4 w-4" />{busy ? 'Uploading…' : 'Upload file'}<input type="file" className="hidden" onChange={onFile} disabled={busy} /></label>}
      {files.length === 0 && <Empty>No files attached.</Empty>}
      <ul className="divide-y">{files.map((f) => (
        <li key={f.id} className="flex items-center justify-between py-2 text-sm">
          <span>{f.filename} <span className="text-xs text-slate-400">({Math.round(f.size / 1024)} KB · {fmtDate(f.createdAt)})</span></span>
          <span className="flex gap-3"><a className="text-brand-700" href={`/api/attachments/${f.id}/download`}><Download className="h-4 w-4" /></a>
            {can('attachments', 'delete') && <button className="text-red-500" onClick={async () => { if (await ask('Delete file?')) { await api(`/attachments/${f.id}`, { method: 'DELETE' }); load(); } }}><Trash2 className="h-4 w-4" /></button>}</span>
        </li>))}</ul>
    </Card>
  );
}

function HistoryPanel({ type, id }: { type: string; id: string }) {
  const [rows, setRows] = useState<any[] | null>(null); const [error, setError] = useState<string | null>(null);
  useEffect(() => { api(`/history/${type}/${id}`).then((r) => setRows(r.data)).catch((e) => setError(e.message)); }, [type, id]);
  if (error) return <ErrorBox error={error} />;
  if (!rows) return <Spinner />;
  const fmt = (v: any) => (v === null || v === undefined ? '∅' : typeof v === 'object' ? JSON.stringify(v).slice(0, 60) : String(v).slice(0, 60));
  return (
    <Card className="divide-y">
      {rows.length === 0 && <Empty>No history yet.</Empty>}
      {rows.map((r) => (
        <div key={r.id} className="px-4 py-3 text-sm">
          <div className="flex items-center justify-between"><span><b>{r.actorName}</b> <Badge value={r.action} tone="bg-slate-100 text-slate-700" /></span><span className="text-xs text-slate-400">{fmtDateTime(r.createdAt)}</span></div>
          {r.changes && Object.keys(r.changes).length > 0 && (
            <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
              {Object.entries(r.changes).map(([k, v]: any) => <li key={k}>{k}: {v && typeof v === 'object' && 'from' in v ? <>{fmt(v.from)} → <b>{fmt(v.to)}</b></> : fmt(v)}</li>)}
            </ul>
          )}
        </div>))}
    </Card>
  );
}

function EmailModal({ type, id, rec, onClose, onSent }: { type: string; id: string; rec: any; onClose: () => void; onSent: () => void }) {
  const [templates, setTemplates] = useState<any[]>([]);
  const [f, setF] = useState({ to: '', subject: '', body: '' });
  const [preview, setPreview] = useState<any>(null); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [note, setNote] = useState<string | null>(null);
  useEffect(() => { api('/email-templates', { query: { pageSize: 100 } }).then((r) => setTemplates(r.data)).catch(() => {}); }, []);
  const payload = () => ({ relatedType: type, relatedId: id, subject: f.subject, body: f.body, ...(f.to ? { to: f.to } : {}) });
  const run = async (isPreview: boolean) => {
    setBusy(true); setError(null); setNote(null);
    try {
      const r = await api('/email/send', { method: 'POST', body: { ...payload(), preview: isPreview } });
      if (isPreview) setPreview(r); else if (r.note) { setNote(r.note); setTimeout(onSent, 2500); } else onSent();
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  return (
    <Modal title="Send email" onClose={onClose}>
      <div className="space-y-4">
        <ErrorBox error={error} />{note && <p className="rounded bg-amber-50 p-2 text-sm text-amber-800">{note}</p>}
        <Field label="Template"><Select value="" onChange={(e) => { const t = templates.find((x) => x.id === e.target.value); if (t) setF({ ...f, subject: t.subject, body: t.body }); setPreview(null); }}>
          <option value="">— None —</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field>
        <Field label="To" hint={rec.email ? `Default: ${rec.email}` : 'Leave empty to use the first email address stored on this record or its contacts'}><Input type="email" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field>
        <Field label="Subject"><Input value={f.subject} onChange={(e) => { setF({ ...f, subject: e.target.value }); setPreview(null); }} /></Field>
        <Field label="Message" hint="Merge fields such as {{firstName}}, {{lastName}}, {{company}}, {{owner.name}}, {{sender.name}} are filled in when sent."><textarea rows={8} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" value={f.body} onChange={(e) => { setF({ ...f, body: e.target.value }); setPreview(null); }} /></Field>
        {preview && <div className="rounded border bg-slate-50 p-3 text-sm"><div className="text-xs text-slate-500">To: {preview.to}</div><div className="font-medium">{preview.subject}</div><div className="mt-2 whitespace-pre-wrap">{preview.body}</div></div>}
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="secondary" disabled={!f.subject || !f.body} loading={busy} onClick={() => run(true)}>Preview</Button>
          <Button disabled={!f.subject || !f.body} loading={busy} onClick={() => run(false)}>Send</Button></div>
      </div>
    </Modal>
  );
}

function EmailLogPanel({ type, id }: { type: string; id: string }) {
  const [rows, setRows] = useState<any[] | null>(null); const [error, setError] = useState<string | null>(null);
  useEffect(() => { api('/email/log', { query: { relatedType: type, relatedId: id } }).then((r) => setRows(r.data)).catch((e) => setError(e.message)); }, [type, id]);
  if (error) return <ErrorBox error={error} />;
  if (!rows) return <Spinner />;
  return (
    <Card className="divide-y">
      {rows.length === 0 && <Empty>No emails sent from the CRM yet.</Empty>}
      {rows.map((r) => (
        <div key={r.id} className="px-4 py-3 text-sm">
          <div className="flex items-center justify-between"><b>{r.subject}</b><Badge value={r.status === 'logged' ? 'logged only' : r.status} tone={r.status === 'sent' ? 'bg-green-100 text-green-700' : r.status === 'failed' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'} /></div>
          <div className="text-xs text-slate-500">To {r.toEmail} · {fmtDateTime(r.createdAt)}</div>
          <div className="mt-1 whitespace-pre-wrap text-slate-700">{r.body}</div>
          {r.error && <div className="text-xs text-red-600">{r.error}</div>}
        </div>))}
    </Card>
  );
}
