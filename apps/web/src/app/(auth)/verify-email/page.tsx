'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { AuthShell } from '@/components/auth-shell';

function Inner() {
  const token = useSearchParams().get('token') || '';
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading'); const [msg, setMsg] = useState('');
  useEffect(() => {
    api('/auth/verify-email', { method: 'POST', body: { token } }).then(() => setState('ok')).catch((e) => { setMsg(e.message); setState('error'); });
  }, [token]);
  return (
    <AuthShell title="Email verification">
      {state === 'loading' && <p className="text-sm text-slate-500">Verifying…</p>}
      {state === 'ok' && <p className="text-sm">Your email is verified. <Link className="text-brand-700 underline" href="/dashboard">Continue</Link></p>}
      {state === 'error' && <p className="text-sm text-red-600">{msg}</p>}
    </AuthShell>
  );
}
export default function Page() { return <Suspense><Inner /></Suspense>; }
