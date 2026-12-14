'use client';
import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDateTime } from '@/lib/utils';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, Tabs, Td, Th } from '@/components/ui';
import { ask } from '@/lib/feedback';

const ENTITIES = ['leads', 'accounts', 'contacts', 'opportunities', 'activities'];
const OPS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'empty', 'notEmpty', 'changed', 'changed_to'];
const ACTIONS = ['assign_owner', 'create_task', 'notify', 'update_field'];
const defaults: Record<string, any> = {
  assign_owner: { type: 'assign_owner', mode: 'round_robin', roleName: 'Sales Representative' },
  create_task: { type: 'create_task', subject: 'Follow up: {{name}}', dueInDays: 2, assignTo: 'owner', priority: 'Normal' },
  notify: { type: 'notify', to: 'owner', title: 'Update on {{name}}', body: '' },
  update_field: { type: 'update_field', field: 'status', value: '' },
};

export default function WorkflowsPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState('rules');
  const [rules, setRules] = useState<any[] | null>(null); const [execs, setExecs] = useState<any[]>([]); const [error, setError] = useState<string | null>(null);
  const [queues, setQueues] = useState<any[]>([]);
  useEffect(() => { api('/lead-queues', { query: { pageSize: 100 } }).then((r) => setQueues(r.data)).catch(() => {}); }, []);
  const [edit, setEdit] = useState<any>(null); const [formErr, setFormErr] = useState<string | null>(null);
  const load = useCallback(() => {
    api('/workflows', { query: { pageSize: 100 } }).then((r) => setRules(r.data)).catch((e) => setError(e.message));
    api('/workflows/executions').then((r) => setExecs(r.data)).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!can('workflows')) return <ErrorBox error="You do not have access to this section." />;
  if (!rules) return error ? <ErrorBox error={error} /> : <Spinner />;
  const admin = can('workflows', 'update');
  const cond = (i: number, p: any) => setEdit({ ...edit, conditions: edit.conditions.map((c: any, j: number) => (j === i ? { ...c, ...p } : c)) });
  const act = (i: number, p: any) => setEdit({ ...edit, actions: edit.actions.map((c: any, j: number) => (j === i ? { ...c, ...p } : c)) });
  const save = async () => {
    setFormErr(null);
    const body = { name: edit.name, entity: edit.entity, event: edit.event, isActive: edit.isActive, actions: edit.actions,
      conditions: edit.conditions.filter((c: any) => c.field).map((c: any) => ({ field: c.field, op: c.op, value: c.value })) };
    try { if (edit.id) await api(`/workflows/${edit.id}`, { method: 'PATCH', body }); else await api('/workflows', { method: 'POST', body }); setEdit(null); load(); }
    catch (e: any) { setFormErr(e.message); }
  };
  return (
    <div>
      <PageHeader title="Workflow automation" subtitle="When something happens and conditions match, run actions" actions={admin && tab === 'rules' && <Button size="sm" onClick={() => { setEdit({ name: '', entity: 'leads', event: 'created', isActive: true, conditions: [], actions: [{ ...defaults.notify }] }); setFormErr(null); }}><Plus className="h-3.5 w-3.5" />New rule</Button>} />
      <ErrorBox error={error} />
      <Tabs tabs={[{ id: 'rules', label: 'Rules' }, { id: 'log', label: 'Execution log' }]} value={tab} onChange={setTab} />
      {tab === 'rules' && (
        <div className="space-y-3">{rules.length === 0 && <Card><Empty>No rules.</Empty></Card>}
          {rules.map((r) => (
            <Card key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div><div className="font-medium">{r.name}</div>
                <div className="text-xs text-slate-500">On <b>{r.entity}</b> {r.event} · {r.conditions.length} condition(s) · {r.actions.map((a: any) => a.type).join(', ')}</div></div>
              <div className="flex items-center gap-2"><Badge value={r.isActive ? 'Active' : 'Inactive'} tone={r.isActive ? 'bg-green-100 text-green-700' : 'bg-slate-200 text-slate-600'} />
                {admin && <><Button size="sm" variant="secondary" onClick={async () => { await api(`/workflows/${r.id}`, { method: 'PATCH', body: { isActive: !r.isActive } }); load(); }}>{r.isActive ? 'Disable' : 'Enable'}</Button>
                  <Button size="sm" variant="secondary" onClick={() => { setEdit({ ...r }); setFormErr(null); }}>Edit</Button>
                  <Button size="sm" variant="ghost" onClick={async () => { if (await ask('Delete rule?')) { await api(`/workflows/${r.id}`, { method: 'DELETE' }); load(); } }}>Delete</Button></>}</div>
            </Card>))}
        </div>
      )}
      {tab === 'log' && (
        <Card className="overflow-x-auto"><table className="w-full"><thead className="border-b bg-slate-50"><tr><Th>When</Th><Th>Rule</Th><Th>Entity</Th><Th>Status</Th><Th>Details</Th></tr></thead>
          <tbody className="divide-y">{execs.map((x) => <tr key={x.id}><Td>{fmtDateTime(x.createdAt)}</Td><Td>{x.ruleName}</Td><Td>{x.entity}</Td><Td><Badge value={x.status} /></Td><Td className="max-w-xs truncate text-xs text-slate-500">{x.error || JSON.stringify(x.result)}</Td></tr>)}</tbody></table>
          {execs.length === 0 && <Empty>No executions yet.</Empty>}</Card>
      )}
      {edit && (
        <Modal title={edit.id ? 'Edit rule' : 'New rule'} onClose={() => setEdit(null)} wide>
          <div className="space-y-4"><ErrorBox error={formErr} />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Name" className="sm:col-span-3"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
              <Field label="Object"><Select value={edit.entity} onChange={(e) => setEdit({ ...edit, entity: e.target.value })}>{ENTITIES.map((x) => <option key={x}>{x}</option>)}</Select></Field>
              <Field label="Trigger"><Select value={edit.event} onChange={(e) => setEdit({ ...edit, event: e.target.value })}>{['created', 'updated', 'overdue'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
              <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} />Active</label>
            </div>
            <div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Conditions (all must match)</span>
              <Button size="sm" variant="secondary" onClick={() => setEdit({ ...edit, conditions: [...edit.conditions, { field: '', op: 'eq', value: '' }] })}>Add condition</Button></div>
            <p className="text-xs text-slate-400">Fields use API names, e.g. status, source, ownerId, amount{edit.entity === 'opportunities' ? ', stageName' : ''}. Use "changed_to" with the updated trigger.</p>
            {edit.conditions.map((c: any, i: number) => (
              <div key={i} className="grid gap-2 sm:grid-cols-12"><div className="sm:col-span-4"><Input placeholder="field" value={c.field} onChange={(e) => cond(i, { field: e.target.value })} /></div>
                <div className="sm:col-span-3"><Select value={c.op} onChange={(e) => cond(i, { op: e.target.value })}>{OPS.map((o) => <option key={o}>{o}</option>)}</Select></div>
                <div className="sm:col-span-4"><Input placeholder="value" value={c.value ?? ''} onChange={(e) => cond(i, { value: e.target.value })} /></div>
                <button className="text-red-500 sm:col-span-1" onClick={() => setEdit({ ...edit, conditions: edit.conditions.filter((_: any, j: number) => j !== i) })}><Trash2 className="h-4 w-4" /></button></div>))}
            <div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Actions</span>
              <Select className="w-auto" value="" onChange={(e) => e.target.value && setEdit({ ...edit, actions: [...edit.actions, { ...defaults[e.target.value] }] })}><option value="">+ Add action…</option>{ACTIONS.map((a) => <option key={a}>{a}</option>)}</Select></div>
            <p className="text-xs text-slate-400">Templates: use {'{{firstName}}'}, {'{{name}}'}, {'{{subject}}'} etc.</p>
            {edit.actions.map((a: any, i: number) => (
              <Card key={i} className="space-y-2 bg-slate-50 p-3">
                <div className="flex items-center justify-between"><b className="text-sm">{a.type}</b><button className="text-red-500" onClick={() => setEdit({ ...edit, actions: edit.actions.filter((_: any, j: number) => j !== i) })}><Trash2 className="h-4 w-4" /></button></div>
                {a.type === 'assign_owner' && <div className="grid gap-2 sm:grid-cols-2">
                  <Field label="Assign using"><Select value={a.mode || 'round_robin'} onChange={(e) => act(i, { mode: e.target.value })}><option value="round_robin">Fewest leads among a role</option><option value="queue">Round-robin queue</option><option value="user">A specific user (id)</option></Select></Field>
                  {(a.mode || 'round_robin') === 'round_robin' && <Field label="Role to pick from"><Input value={a.roleName || ''} onChange={(e) => act(i, { roleName: e.target.value })} /></Field>}
                  {a.mode === 'queue' && <Field label="Queue"><Select value={a.queueId || ''} onChange={(e) => act(i, { queueId: e.target.value })}><option value="">Select…</option>{queues.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}</Select></Field>}
                  {a.mode === 'user' && <Field label="User id"><Input value={a.userId || ''} onChange={(e) => act(i, { userId: e.target.value })} /></Field>}
                </div>}
                {a.type === 'create_task' && <div className="grid gap-2 sm:grid-cols-2"><Field label="Subject" className="sm:col-span-2"><Input value={a.subject} onChange={(e) => act(i, { subject: e.target.value })} /></Field>
                  <Field label="Due in (days)"><Input type="number" value={a.dueInDays} onChange={(e) => act(i, { dueInDays: Number(e.target.value) })} /></Field>
                  <Field label="Priority"><Select value={a.priority} onChange={(e) => act(i, { priority: e.target.value })}>{['Low', 'Normal', 'High'].map((p) => <option key={p}>{p}</option>)}</Select></Field></div>}
                {a.type === 'notify' && <div className="grid gap-2"><Field label="Title"><Input value={a.title} onChange={(e) => act(i, { title: e.target.value })} /></Field><Field label="Body"><Input value={a.body || ''} onChange={(e) => act(i, { body: e.target.value })} /></Field></div>}
                {a.type === 'update_field' && <div className="grid gap-2 sm:grid-cols-2"><Field label="Field (status, rating, source, priority…)"><Input value={a.field} onChange={(e) => act(i, { field: e.target.value })} /></Field><Field label="Value"><Input value={a.value} onChange={(e) => act(i, { value: e.target.value })} /></Field></div>}
              </Card>))}
            <div className="flex justify-end border-t pt-3"><Button onClick={save} disabled={!edit.name || edit.actions.length === 0}>Save rule</Button></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
