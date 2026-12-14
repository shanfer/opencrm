'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDateTime } from '@/lib/utils';
import { LookupSelect } from '@/components/forms';
import { Badge, Button, Card, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, Td, Th } from '@/components/ui';
import { toast } from '@/lib/feedback';

export default function UsersPage() {
  const { can, user: me } = useAuth();
  const [users, setUsers] = useState<any[] | null>(null); const [invs, setInvs] = useState<any[]>([]); const [roles, setRoles] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null); const [inviting, setInviting] = useState(false); const [link, setLink] = useState<string | null>(null);
  const [email, setEmail] = useState(''); const [roleId, setRoleId] = useState('');
  const load = useCallback(() => {
    api('/users').then((r) => setUsers(r.data)).catch((e) => setError(e.message));
    api('/users/invitations').then((r) => setInvs(r.data)).catch(() => {});
    api('/lookup/roles').then((r) => setRoles(r.data)).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);
  const patch = async (id: string, body: any) => { try { await api(`/users/${id}`, { method: 'PATCH', body }); load(); } catch (e: any) { toast.error(e.message); } };
  if (!can('users')) return <ErrorBox error="You do not have access to this section." />;
  if (!users) return error ? <ErrorBox error={error} /> : <Spinner />;
  return (
    <div>
      <PageHeader title="Users" subtitle="Invite teammates and manage their roles" actions={can('users', 'create') && <Button size="sm" onClick={() => { setInviting(true); setLink(null); setEmail(''); }}>Invite user</Button>} />
      <ErrorBox error={error} />
      <Card className="mb-6 overflow-x-auto"><table className="w-full"><thead className="border-b bg-slate-50"><tr><Th>Name</Th><Th>Email</Th><Th>Role</Th><Th>Status</Th><Th>Last login</Th></tr></thead>
        <tbody className="divide-y">{users.map((u) => (
          <tr key={u.id}><Td>{u.name}{u.id === me.id && <span className="ms-1 text-xs text-slate-400">(you)</span>}</Td><Td>{u.email}</Td>
            <Td>{can('users', 'update') ? <Select className="w-52" value={u.roleId} onChange={(e) => patch(u.id, { roleId: e.target.value })}>{roles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</Select> : u.role.name}</Td>
            <Td>{can('users', 'update') && u.id !== me.id ? <Button size="sm" variant="secondary" onClick={() => patch(u.id, { status: u.status === 'active' ? 'disabled' : 'active' })}>{u.status === 'active' ? 'Disable' : 'Enable'}</Button> : null}{' '}
              <Badge value={u.status} tone={u.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-slate-200 text-slate-600'} /></Td>
            <Td>{fmtDateTime(u.lastLoginAt)}</Td></tr>))}</tbody></table></Card>
      {invs.length > 0 && (<><h3 className="mb-2 font-semibold">Pending invitations</h3>
        <Card className="overflow-x-auto"><table className="w-full"><tbody className="divide-y">{invs.map((i) => (
          <tr key={i.id}><Td>{i.email}</Td><Td>Expires {fmtDateTime(i.expiresAt)}</Td><Td className="text-end">{can('users', 'delete') && <Button size="sm" variant="ghost" onClick={async () => { await api(`/users/invitations/${i.id}`, { method: 'DELETE' }); load(); }}>Revoke</Button>}</Td></tr>))}</tbody></table></Card></>)}
      {inviting && (
        <Modal title="Invite user" onClose={() => { setInviting(false); load(); }}>
          {link ? (
            <div className="space-y-3"><p className="text-sm">Invitation created. If SMTP is not configured, share this link with the user:</p>
              <Input readOnly value={link} onFocus={(e) => e.target.select()} /><div className="flex justify-end"><Button onClick={() => { setInviting(false); load(); }}>Done</Button></div></div>
          ) : (
            <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); try { const r = await api('/users/invite', { method: 'POST', body: { email, roleId } }); setLink(r.link); } catch (err: any) { setError(err.message); setInviting(false); } }}>
              <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
              <Field label="Role"><LookupSelect resource="roles" value={roleId} onChange={setRoleId} required /></Field>
              <div className="flex justify-end"><Button type="submit" disabled={!roleId}>Send invitation</Button></div>
            </form>)}
        </Modal>
      )}
    </div>
  );
}
