'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { CURRENCIES } from '@/lib/utils';
import { Button, Card, ErrorBox, Field, Input, PageHeader, Select, Spinner } from '@/components/ui';

export default function OrganizationPage() {
  const { can, refresh } = useAuth();
  const { t } = useI18n();
  const [o, setO] = useState<any>(null); const [error, setError] = useState<string | null>(null); const [msg, setMsg] = useState<string | null>(null);
  const [newCode, setNewCode] = useState('USD');
  useEffect(() => { api('/organizations/current').then(setO).catch((e) => setError(e.message)); }, []);
  if (!can('organization')) return <ErrorBox error={t('You do not have access to this section.')} />;
  if (!o) return error ? <ErrorBox error={error} /> : <Spinner />;
  const s = o.settings || {}; const rates: Record<string, any> = s.rates || {}; const base = (s.currency || 'AED').toUpperCase(); const edit = can('organization', 'update');
  const setS = (patch: any) => setO({ ...o, settings: { ...s, ...patch } });
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null); setMsg(null);
    const clean: Record<string, number> = {}; Object.entries(rates).forEach(([k, v]) => { const n = Number(v); if (k !== base && n > 0) clean[k] = n; });
    try { await api('/organizations/current', { method: 'PATCH', body: { name: o.name, settings: { currency: base, vatRate: Number(s.vatRate ?? 5), rates: clean } } }); setMsg('Saved'); refresh(); } catch (err: any) { setError(err.message); }
  };
  return (
    <div><PageHeader title={t('Organization')} />
      <Card className="max-w-2xl p-5"><form onSubmit={save} className="space-y-5"><ErrorBox error={error} />{msg && <p className="text-sm text-green-700">{msg}</p>}
        <Field label={t('Name')}><Input value={o.name} disabled={!edit} onChange={(e) => setO({ ...o, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label={t('Base currency')} hint="Dashboards, reports, forecast and pipeline totals are shown in this currency."><Select value={base} disabled={!edit} onChange={(e) => setS({ currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label={t('Default VAT %')}><Input type="number" step="0.01" value={s.vatRate ?? 5} disabled={!edit} onChange={(e) => setS({ vatRate: e.target.value })} /></Field></div>
        <div><div className="mb-1 text-sm font-medium">{t('Exchange rates')}</div>
          <p className="mb-2 text-xs text-slate-500">How many <b>{base}</b> one unit of each currency is worth (for example, 1 USD = 3.6725 {base}). Deals in a currency without a rate are counted 1:1.</p>
          <div className="space-y-2">{Object.entries(rates).map(([code, r]) => (
            <div key={code} className="flex items-center gap-2"><span className="w-14 text-sm font-medium">1 {code}</span><span>=</span><Input className="w-32" type="number" step="0.0001" min="0" disabled={!edit} value={r as any} onChange={(e) => setS({ rates: { ...rates, [code]: e.target.value } })} /><span className="text-sm">{base}</span>
              {edit && <button type="button" className="text-xs text-red-500" onClick={() => { const n = { ...rates }; delete n[code]; setS({ rates: n }); }}>remove</button>}</div>))}</div>
          {edit && <div className="mt-2 flex gap-2"><Select className="w-28" value={newCode} onChange={(e) => setNewCode(e.target.value)}>{CURRENCIES.filter((c) => c !== base).map((c) => <option key={c}>{c}</option>)}</Select>
            <Button type="button" variant="secondary" size="sm" onClick={() => !(newCode in rates) && setS({ rates: { ...rates, [newCode]: '' } })}>Add currency</Button></div>}</div>
        {edit && <Button type="submit">{t('Save')}</Button>}</form></Card></div>
  );
}
