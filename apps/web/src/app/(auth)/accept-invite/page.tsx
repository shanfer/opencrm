'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { api } from '@/lib/api';
import { AuthShell } from '@/components/auth-shell';
import { Button, ErrorBox, Field, Input } from '@/components/ui';

function Inner() {
  const token = useSearchParams().get('token') || '';
  const router = useRouter();
  const [name, setName] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    try { await api('/auth/accept-invite', { method: 'POST', body: { token, name, password } }); router.replace('/dashboard'); } catch (err: any) { setError(err.message); }
  };
  return (
    <AuthShell title="Accept your invitation">
      <form onSubmit={submit} className="space-y-4"><ErrorBox error={error} />
        <Field label="Your name"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Password" hint="At least 8 characters, with a letter and a digit"><Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Button type="submit" className="w-full">Join</Button></form>
    </AuthShell>
  );
}
export default function Page() { return <Suspense><Inner /></Suspense>; }
