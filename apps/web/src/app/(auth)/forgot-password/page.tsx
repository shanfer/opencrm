'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api';
import { AuthShell } from '@/components/auth-shell';
import { Button, ErrorBox, Field, Input } from '@/components/ui';

export default function ForgotPage() {
  const [email, setEmail] = useState(''); const [done, setDone] = useState(false); const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    try { await api('/auth/forgot-password', { method: 'POST', body: { email } }); setDone(true); } catch (err: any) { setError(err.message); }
  };
  return (
    <AuthShell title="Reset your password" footer={<Link className="text-brand-700 hover:underline" href="/login">Back to sign in</Link>}>
      {done ? <p className="text-sm text-slate-600">If an account exists for that email, a reset link has been sent (check the API log if SMTP is not configured).</p> : (
        <form onSubmit={submit} className="space-y-4"><ErrorBox error={error} />
          <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Button type="submit" className="w-full">Send reset link</Button></form>
      )}
    </AuthShell>
  );
}
