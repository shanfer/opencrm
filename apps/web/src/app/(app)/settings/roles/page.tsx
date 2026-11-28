'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Card, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, Td, Th } from '@/components/ui';

export default function RolesPage() {
  const { can } = useAuth();
  const [d, setD] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [perms, setPerms] = useState<any>({});
  const [error, setError] = useState<string | null>(null); const [msg, setMsg] = useState<string | null>(null); const [creating, setCreating] = useState(false); const [name, setName] = useState('');
  const load = useCallback(() => api('/roles').then(setD).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const pick = (r: any) => { setSel(r); setPerms(JSON.parse(JSON.stringify(r.permissions))); setMsg(null); };
  if (!can('roles')) return <ErrorBox error="You do not have access to this section." />;
  if (!d) return error ? <ErrorBox error={error} /> : <Spinner />;
  const locked = !sel || sel.name === 'System Administrator' || !can('roles', 'update');
  const toggle = (res: string, a: string) => {
    const cur = perms[res] || { actions: [], scope: 'all' };
    const actions = cur.actions.includes(a) ? cur.actions.filter((x: string) => x !== a) : [...cur.actions, a];
    const next = { ...perms, [res]: { ...cur, actions } };
    if (actions.length === 0) delete next[res];
    setPerms(next);
  };
  const scope = (res: string, s: string) => setPerms({ ...perms, [res]: { ...(perms[res] || { actions: [] }), scope: s } });
  const save = async () => { try { await api(`/roles/${sel.id}`, { method: 'PATCH', body: { permissions: perms } }); setMsg('Saved. Changes apply on the next request.'); load(); } catch (e: any) { setError(e.message); } };
  return (
    <div>
      <PageHeader title="Roles & permissions" subtitle="Permissions are enforced by the API on every request" actions={can('roles', 'create') && <Button size="sm" onClick={() => setCreating(true)}>New role</Button>} />
      <ErrorBox error={error} />
      <div className="grid gap-4 lg:grid-cols-4">
        <Card className="divide-y lg:col-span-1">{d.data.map((r: any) => (
          <button key={r.id} onClick={() => pick(r)} className={`block w-full px-4 py-3 text-start hover:bg-slate-50 ${sel?.id === r.id ? 'bg-brand-50' : ''}`}>
            <div className="text-sm font-medium">{r.name}</div><div className="text-xs text-slate-500">{r._count.users} user(s){r.isSystem ? ' · system' : ''}</div></button>))}</Card>
        <div className="lg:col-span-3">
          {!sel ? <Card className="p-6 text-sm text-slate-500">Select a role to view its permissions.</Card> : (
            <Card className="overflow-x-auto"><div className="flex items-center justify-between border-b p-3"><div><b>{sel.name}</b><div className="text-xs text-slate-500">{sel.description}</div></div>
              <div className="flex items-center gap-3">{msg && <span className="text-xs text-green-700">{msg}</span>}{!locked && <Button size="sm" onClick={save}>Save</Button>}
                {sel.name === 'System Administrator' && <span className="text-xs text-slate-500">Read-only</span>}
                {!sel.isSystem && can('roles', 'delete') && <Button size="sm" variant="danger" onClick={async () => { try { await api(`/roles/${sel.id}`, { method: 'DELETE' }); setSel(null); load(); } catch (e: any) { setError(e.message); } }}>Delete</Button>}</div></div>
              <table className="w-full text-sm"><thead className="bg-slate-50"><tr><Th>Resource</Th>{d.actions.map((a: string) => <Th key={a}>{a}</Th>)}<Th>Scope</Th></tr></thead>
                <tbody className="divide-y">{d.resources.map((res: string) => (
                  <tr key={res}><Td className="font-medium">{res}</Td>
                    {d.actions.map((a: string) => <Td key={a}><input type="checkbox" disabled={locked} checked={!!perms[res]?.actions.includes(a)} onChange={() => toggle(res, a)} /></Td>)}
                    <Td><Select className="w-24" disabled={locked || !perms[res]} value={perms[res]?.scope || 'all'} onChange={(e) => scope(res, e.target.value)}><option value="own">own</option><option value="team">team</option><option value="all">all</option></Select></Td></tr>))}</tbody></table></Card>
          )}
        </div>
      </div>
      {creating && (
        <Modal title="New role" onClose={() => setCreating(false)}>
          <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); try { await api('/roles', { method: 'POST', body: { name, permissions: { leads: { actions: ['read'], scope: 'own' }, dashboard: { actions: ['read'], scope: 'own' } } } }); setCreating(false); setName(''); load(); } catch (err: any) { setError(err.message); setCreating(false); } }}>
            <Field label="Role name"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field><p className="text-xs text-slate-500">Starts with minimal access; adjust it in the matrix afterwards.</p>
            <div className="flex justify-end"><Button type="submit">Create</Button></div></form>
        </Modal>
      )}
    </div>
  );
}
