'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Card, ErrorBox, Field, Input, Modal, PageHeader, Spinner } from '@/components/ui';
import { LookupSelect } from '@/components/forms';
import { ask } from '@/lib/feedback';

export default function TeamsPage() {
  const { can } = useAuth();
  const [teams, setTeams] = useState<any[] | null>(null); const [users, setUsers] = useState<any[]>([]); const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<any>(null);
  const load = useCallback(() => { api('/teams').then((r) => setTeams(r.data)).catch((e) => setError(e.message)); api('/lookup/users').then((r) => setUsers(r.data)); }, []);
  useEffect(() => { load(); }, [load]);
  if (!can('teams')) return <ErrorBox error="You do not have access to this section." />;
  if (!teams) return error ? <ErrorBox error={error} /> : <Spinner />;
  const save = async () => {
    try {
      const body = { name: edit.name, managerId: edit.managerId || null, memberIds: edit.memberIds };
      if (edit.id) await api(`/teams/${edit.id}`, { method: 'PATCH', body }); else await api('/teams', { method: 'POST', body });
      setEdit(null); load();
    } catch (e: any) { setError(e.message); }
  };
  const name = (id: string) => users.find((u) => u.id === id)?.label || id;
  return (
    <div>
      <PageHeader title="Teams" subtitle="Team scope in a role lets managers see their team's records" actions={can('teams', 'create') && <Button size="sm" onClick={() => setEdit({ name: '', managerId: '', memberIds: [] })}>New team</Button>} />
      <ErrorBox error={error} />
      <div className="grid gap-3 md:grid-cols-2">{teams.map((t) => (
        <Card key={t.id} className="p-4"><div className="flex items-center justify-between"><b>{t.name}</b>
          <div className="flex gap-2">{can('teams', 'update') && <Button size="sm" variant="secondary" onClick={() => setEdit({ ...t, managerId: t.managerId || '' })}>Edit</Button>}
            {can('teams', 'delete') && <Button size="sm" variant="ghost" onClick={async () => { if (await ask('Delete team?')) { await api(`/teams/${t.id}`, { method: 'DELETE' }); load(); } }}>Delete</Button>}</div></div>
          <p className="mt-1 text-xs text-slate-500">Manager: {t.managerId ? name(t.managerId) : '—'}</p>
          <p className="mt-1 text-sm">{t.memberIds.length ? t.memberIds.map(name).join(', ') : 'No members'}</p></Card>))}</div>
      {edit && (
        <Modal title={edit.id ? 'Edit team' : 'New team'} onClose={() => setEdit(null)}>
          <div className="space-y-4">
            <Field label="Name"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Manager"><LookupSelect resource="users" value={edit.managerId} onChange={(v) => setEdit({ ...edit, managerId: v })} /></Field>
            <Field label="Members"><div className="grid max-h-48 grid-cols-2 gap-1 overflow-auto rounded border p-2">{users.map((u) => (
              <label key={u.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.memberIds.includes(u.id)} onChange={() => setEdit({ ...edit, memberIds: edit.memberIds.includes(u.id) ? edit.memberIds.filter((x: string) => x !== u.id) : [...edit.memberIds, u.id] })} />{u.label}</label>))}</div></Field>
            <div className="flex justify-end"><Button onClick={save} disabled={!edit.name}>Save</Button></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
