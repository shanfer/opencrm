'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { api } from '@/lib/api';
import { AuthShell } from '@/components/auth-shell';
import { Button, ErrorBox, Field, Input } from '@/components/ui';

function Inner() {
  const token = useSearchParams().get('token') || '';
  const [password, setPassword] = useState(''); const [done, setDone] = useState(false); const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    try { await api('/auth/reset-password', { method: 'POST', body: { token, password } }); setDone(true); } catch (err: any) { setError(err.message); }
  };
  return (
    <AuthShell title="Choose a new password">
      {done ? <p className="text-sm">Password updated. <Link className="text-brand-700 underline" href="/login">Sign in</Link></p> : (
        <form onSubmit={submit} className="space-y-4"><ErrorBox error={error} />
          <Field label="New password" hint="At least 8 characters, with a letter and a digit"><Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <Button type="submit" className="w-full">Update password</Button></form>
      )}
    </AuthShell>
  );
}
export default function Page() { return <Suspense><Inner /></Suspense>; }
