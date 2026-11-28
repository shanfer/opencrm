'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Card, ErrorBox, Field, Input, PageHeader } from '@/components/ui';

export default function ProfilePage() {
  const { user, refresh } = useAuth();
  const [name, setName] = useState(user?.name || ''); const [cur, setCur] = useState(''); const [next, setNext] = useState('');
  const [msg, setMsg] = useState<string | null>(null); const [error, setError] = useState<string | null>(null);
  const [setup, setSetup] = useState<any>(null); const [code, setCode] = useState(''); const [recovery, setRecovery] = useState<string[] | null>(null);
  const [dPw, setDPw] = useState(''); const [dCode, setDCode] = useState('');
  const run = async (fn: () => Promise<any>, ok: string) => { setMsg(null); setError(null); try { await fn(); setMsg(ok); refresh(); } catch (e: any) { setError(e.message); } };
  return (
    <div><PageHeader title="Profile" subtitle={`${user?.email} · ${user?.role}`} />
      <ErrorBox error={error} />{msg && <p className="mb-3 text-sm text-green-700">{msg}</p>}
      <div className="grid max-w-4xl gap-4 md:grid-cols-2">
        <Card className="space-y-4 p-5"><h3 className="font-semibold">Details</h3><Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Button onClick={() => run(() => api('/auth/me', { method: 'PATCH', body: { name } }), 'Profile updated')}>Save</Button>
          {user && !user.emailVerified && <Button variant="secondary" onClick={() => run(() => api('/auth/resend-verification', { method: 'POST' }), 'Verification email sent')}>Resend verification email</Button>}</Card>
        <Card className="space-y-4 p-5"><h3 className="font-semibold">Change password</h3>
          <Field label="Current password"><Input type="password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
          <Field label="New password"><Input type="password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
          <Button onClick={() => run(async () => { await api('/auth/change-password', { method: 'POST', body: { currentPassword: cur, newPassword: next } }); setCur(''); setNext(''); }, 'Password changed')}>Update password</Button></Card>

        <Card className="space-y-4 p-5 md:col-span-2">
          <h3 className="font-semibold">Two-factor authentication (authenticator app)</h3>
          {recovery ? (
            <div className="space-y-2"><p className="text-sm text-green-700">Two-factor authentication is now on. Save these one-time recovery codes somewhere safe — they are shown only once:</p>
              <pre className="rounded bg-slate-100 p-3 text-sm">{recovery.join('\n')}</pre><Button onClick={() => setRecovery(null)}>I saved them</Button></div>
          ) : user?.totpEnabled ? (
            <div className="space-y-3"><p className="text-sm text-slate-600">Two-factor authentication is <b>enabled</b>. To turn it off, confirm your password and a code.</p>
              <div className="grid gap-3 sm:grid-cols-2"><Field label="Password"><Input type="password" value={dPw} onChange={(e) => setDPw(e.target.value)} /></Field><Field label="Authenticator or recovery code"><Input value={dCode} onChange={(e) => setDCode(e.target.value)} /></Field></div>
              <Button variant="danger" onClick={() => run(async () => { await api('/auth/2fa/disable', { method: 'POST', body: { password: dPw, code: dCode } }); setDPw(''); setDCode(''); }, 'Two-factor authentication disabled')}>Disable</Button></div>
          ) : setup ? (
            <div className="space-y-3"><p className="text-sm text-slate-600">1. Scan this QR code with Google Authenticator, Microsoft Authenticator, Authy or similar. 2. Enter the 6-digit code it shows.</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={setup.qr} alt="QR code" className="h-44 w-44 rounded border" />
              <p className="break-all text-xs text-slate-500">Can’t scan? Enter this key manually: <code>{setup.secret}</code></p>
              <div className="flex max-w-xs gap-2"><Input placeholder="123456" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} />
                <Button onClick={async () => { setError(null); try { const r = await api('/auth/2fa/enable', { method: 'POST', body: { code } }); setRecovery(r.recoveryCodes); setSetup(null); setCode(''); refresh(); } catch (e: any) { setError(e.message); } }}>Enable</Button></div></div>
          ) : (
            <div className="space-y-2"><p className="text-sm text-slate-600">Add a second step at sign-in using a code from your phone. Strongly recommended for administrators.</p>
              <Button onClick={async () => { setError(null); try { setSetup(await api('/auth/2fa/setup', { method: 'POST' })); } catch (e: any) { setError(e.message); } }}>Set up two-factor authentication</Button></div>
          )}
        </Card>
      </div>
    </div>
  );
}
