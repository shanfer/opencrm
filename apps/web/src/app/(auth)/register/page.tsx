'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { AuthShell } from '@/components/auth-shell';
import { Button, ErrorBox, Field, Input } from '@/components/ui';

export default function RegisterPage() {
  const router = useRouter();
  const [f, setF] = useState({ orgName: '', name: '', email: '', password: '' });
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [verify, setVerify] = useState(false);
  const set = (k: string) => (e: any) => setF((s) => ({ ...s, [k]: e.target.value }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      const r = await api('/auth/register', { method: 'POST', body: f });
      if (r.verificationRequired) setVerify(true); else router.replace('/dashboard');
    } catch (err: any) { setError(err.message); setBusy(false); }
  };
  if (verify) return <AuthShell title="Check your email"><p className="text-sm text-slate-600">We sent a verification link to <b>{f.email}</b>. After verifying, you can <Link className="text-brand-700 underline" href="/login">sign in</Link>.</p></AuthShell>;
  return (
    <AuthShell title="Create your organization" subtitle="You become the System Administrator" footer={<>Already registered? <Link className="text-brand-700 hover:underline" href="/login">Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox error={error} />
        <Field label="Organization name"><Input required value={f.orgName} onChange={set('orgName')} /></Field>
        <Field label="Your name"><Input required value={f.name} onChange={set('name')} /></Field>
        <Field label="Email"><Input type="email" required value={f.email} onChange={set('email')} /></Field>
        <Field label="Password" hint="At least 8 characters, with a letter and a digit"><Input type="password" required minLength={8} value={f.password} onChange={set('password')} /></Field>
        <Button type="submit" className="w-full" loading={busy}>Create account</Button>
      </form>
    </AuthShell>
  );
}
