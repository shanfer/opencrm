'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Button, Card, Empty, ErrorBox, Field, Input, Modal, PageHeader, Spinner } from '@/components/ui';
import { ask } from '@/lib/feedback';

export default function QueuesPage() {
  const { can } = useAuth();
  const { t } = useI18n();
  const [qs, setQs] = useState<any[] | null>(null); const [users, setUsers] = useState<any[]>([]); const [edit, setEdit] = useState<any>(null); const [error, setError] = useState<string | null>(null); const [formErr, setFormErr] = useState<string | null>(null);
  const load = useCallback(() => { api('/lead-queues', { query: { pageSize: 100 } }).then((r) => setQs(r.data)).catch((e) => setError(e.message)); api('/lookup/users').then((r) => setUsers(r.data)); }, []);
  useEffect(() => { load(); }, [load]);
  if (!can('forms')) return <ErrorBox error={t('You do not have access to this section.')} />;
  if (!qs) return error ? <ErrorBox error={error} /> : <Spinner />;
  const name = (id: string) => users.find((u) => u.id === id)?.label || '?';
  const save = async () => {
    setFormErr(null);
    try { const body = { name: edit.name, memberIds: edit.memberIds }; if (edit.id) await api(`/lead-queues/${edit.id}`, { method: 'PATCH', body }); else await api('/lead-queues', { method: 'POST', body }); setEdit(null); load(); } catch (e: any) { setFormErr(e.message); }
  };
  return (
    <div>
      <PageHeader title={t('Lead queues')} subtitle="Leads sent to a queue are handed to its members in turn (round-robin). Use a queue in a web form or in a workflow rule (assign_owner → queue)." actions={can('forms', 'create') && <Button size="sm" onClick={() => { setEdit({ name: '', memberIds: [] }); setFormErr(null); }}>{t('New')}</Button>} />
      <ErrorBox error={error} />
      {qs.length === 0 && <Card><Empty>No queues yet.</Empty></Card>}
      <div className="grid gap-3 md:grid-cols-2">{qs.map((q) => (
        <Card key={q.id} className="p-4"><div className="flex items-center justify-between"><b>{q.name}</b>
          <div className="flex gap-2">{can('forms', 'update') && <Button size="sm" variant="secondary" onClick={() => { setEdit({ ...q }); setFormErr(null); }}>{t('Edit')}</Button>}
            {can('forms', 'delete') && <Button size="sm" variant="ghost" onClick={async () => { if (await ask('Delete queue?')) { try { await api(`/lead-queues/${q.id}`, { method: 'DELETE' }); load(); } catch (e: any) { setError(e.message); } } }}>{t('Delete')}</Button>}</div></div>
          <p className="mt-1 text-sm">{(q.memberIds as string[]).length ? (q.memberIds as string[]).map(name).join(' → ') : 'No members'}</p></Card>))}</div>
      {edit && (
        <Modal title={edit.id ? 'Edit queue' : 'New queue'} onClose={() => setEdit(null)}>
          <div className="space-y-4"><ErrorBox error={formErr} />
            <Field label={t('Name')}><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Members (assigned in the order shown)"><div className="grid max-h-56 grid-cols-2 gap-1 overflow-auto rounded border p-2">{users.map((u) => (
              <label key={u.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.memberIds.includes(u.id)} onChange={() => setEdit({ ...edit, memberIds: edit.memberIds.includes(u.id) ? edit.memberIds.filter((x: string) => x !== u.id) : [...edit.memberIds, u.id] })} />{u.label}</label>))}</div></Field>
            <div className="flex justify-end"><Button onClick={save} disabled={!edit.name}>{t('Save')}</Button></div></div>
        </Modal>
      )}
    </div>
  );
}
