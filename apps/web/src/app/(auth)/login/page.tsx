'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { AuthShell } from '@/components/auth-shell';
import { Button, ErrorBox, Field, Input } from '@/components/ui';

function Inner() {
  const router = useRouter();
  const { t } = useI18n();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [challenge, setChallenge] = useState<string | null>(null); const [code, setCode] = useState('');
  const [providers, setProviders] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(useSearchParams().get('error')); const [busy, setBusy] = useState(false);
  useEffect(() => { api('/auth/providers').then((r) => setProviders(r.data)).catch(() => {}); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      if (challenge) { await api('/auth/2fa/verify', { method: 'POST', body: { challenge, code } }); router.replace('/dashboard'); return; }
      const r = await api('/auth/login', { method: 'POST', body: { email, password } });
      if (r.mfaRequired) { setChallenge(r.challenge); setBusy(false); return; }
      router.replace('/dashboard');
    } catch (err: any) { setError(err.message); setBusy(false); }
  };
  return (
    <AuthShell title={challenge ? t('Two-factor authentication') : t('Sign in')} subtitle={challenge ? 'Enter the 6-digit code from your authenticator app, or a recovery code.' : undefined}
      footer={<>{t('No account?')} <Link className="text-brand-700 hover:underline" href="/register">{t('Create one')}</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox error={error} />
        {!challenge ? (
          <>
            <Field label={t('Email')}><Input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label={t('Password')}><Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          </>
        ) : (
          <Field label={`${t('Verification code')} / ${t('Recovery code')}`}><Input required autoFocus inputMode="text" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} /></Field>
        )}
        <Button type="submit" className="w-full" loading={busy}>{challenge ? t('Verify') : t('Sign in')}</Button>
        {!challenge && <div className="text-center text-sm"><Link className="text-slate-500 hover:underline" href="/forgot-password">{t('Forgot password?')}</Link></div>}
        {challenge && <button type="button" className="w-full text-center text-sm text-slate-500 hover:underline" onClick={() => { setChallenge(null); setCode(''); }}>{t('Cancel')}</button>}
      </form>
      {!challenge && providers.length > 0 && (
        <div className="mt-5 border-t pt-4"><p className="mb-2 text-center text-xs text-slate-500">{t('Or continue with')}</p>
          <div className="flex flex-col gap-2">{providers.map((p) => <a key={p.id} href={`/api/auth/sso/${p.id}/start`} className="rounded-md border border-slate-300 px-3 py-2 text-center text-sm font-medium hover:bg-slate-50">{p.name}</a>)}</div></div>
      )}
    </AuthShell>
  );
}
export default function LoginPage() { return <Suspense><Inner /></Suspense>; }
