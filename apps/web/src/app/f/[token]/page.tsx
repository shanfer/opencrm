'use client';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api } from '@/lib/api';

function Inner() {
  const { token } = useParams<{ token: string }>();
  const done = useSearchParams().get('done') === '1';
  const [form, setForm] = useState<any>(null); const [vals, setVals] = useState<Record<string, string>>({}); const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(done ? 'Thank you! We will be in touch soon.' : null); const [busy, setBusy] = useState(false);
  useEffect(() => { api('/public/forms/' + token).then(setForm).catch(() => setError('This form is not available.')); }, [token]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      const r = await api('/public/forms/' + token, { method: 'POST', body: vals });
      if (r.redirectUrl && window.top === window) window.location.href = r.redirectUrl; else setMsg(r.message || 'Thank you!');
    } catch (err: any) { setError(err.message); }
    setBusy(false);
  };
  const cls = 'w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none';
  return (
    <div className="mx-auto max-w-md p-4">
      {msg ? <div className="rounded-md bg-green-50 p-4 text-green-800">{msg}</div> : !form ? <p className="text-sm text-slate-500">{error || 'Loading…'}</p> : (
        <form onSubmit={submit} className="space-y-3">
          <h1 className="text-lg font-semibold">{form.name}</h1>
          {error && <div className="rounded-md bg-red-50 p-2 text-sm text-red-700">{error}</div>}
          {form.fields.map((f: any) => (
            <label key={f.key} className="block text-sm"><span className="mb-1 block text-xs font-medium text-slate-600">{f.label}{f.required && ' *'}</span>
              {f.multiline ? <textarea rows={4} className={cls} required={f.required} value={vals[f.key] || ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
                : <input className={cls} type={f.type} required={f.required} value={vals[f.key] || ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />}</label>))}
          <input type="text" name="hp_website" tabIndex={-1} autoComplete="off" style={{ display: 'none' }} value={vals.hp_website || ''} onChange={(e) => setVals({ ...vals, hp_website: e.target.value })} />
          <button disabled={busy} className="w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{busy ? 'Sending…' : 'Send'}</button>
        </form>)}
    </div>
  );
}
export default function Page() { return <Suspense><Inner /></Suspense>; }
