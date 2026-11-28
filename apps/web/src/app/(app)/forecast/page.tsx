'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { fmtMoney } from '@/lib/utils';
import { Button, Card, Empty, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, Td, Th } from '@/components/ui';

const now = new Date();
function build(kind: string, year: number, sub: number) {
  if (kind === 'year') return String(year);
  if (kind === 'month') return `${year}-${String(sub).padStart(2, '0')}`;
  return `${year}-Q${sub}`;
}

export default function ForecastPage() {
  const { can } = useAuth();
  const { t } = useI18n();
  const [kind, setKind] = useState('quarter'); const [year, setYear] = useState(now.getFullYear()); const [sub, setSub] = useState(Math.floor(now.getMonth() / 3) + 1);
  const [d, setD] = useState<any>(null); const [error, setError] = useState<string | null>(null);
  const [quotas, setQuotas] = useState<any[] | null>(null); const [saving, setSaving] = useState(false);
  const period = build(kind, year, sub);

  const load = useCallback(() => { setD(null); setError(null); api('/forecast', { query: { period } }).then(setD).catch((e) => setError(e.message)); }, [period]);
  useEffect(() => { load(); }, [load]);
  if (!can('forecast')) return <ErrorBox error={t('You do not have access to this section.')} />;

  const money = (v: any) => fmtMoney(v, d?.baseCurrency);
  const openQuotas = async () => { try { setQuotas((await api('/quotas', { query: { period } })).data); } catch (e: any) { setError(e.message); } };
  const saveQuotas = async () => {
    setSaving(true);
    try { await api('/quotas', { method: 'PUT', body: { period, items: quotas!.map((q) => ({ userId: q.userId, amount: Number(q.amount) || 0 })) } }); setQuotas(null); load(); }
    catch (e: any) { setError(e.message); }
    setSaving(false);
  };
  const bar = (v: number | null) => v === null ? <span className="text-slate-400">—</span> : (
    <div className="flex items-center gap-2"><div className="h-2 w-24 overflow-hidden rounded bg-slate-200"><div className="h-2 bg-brand-600" style={{ width: `${Math.min(100, v)}%` }} /></div><span className="text-xs">{v}%</span></div>
  );

  return (
    <div>
      <PageHeader title={t('Sales forecast')} subtitle={d ? `${d.period} · ${d.baseCurrency}` : ''} actions={can('forecast', 'manage') && <Button size="sm" variant="secondary" onClick={openQuotas}>{t('Set quotas')}</Button>} />
      <Card className="mb-4 flex flex-wrap items-end gap-3 p-4">
        <Field label={t('Period')}><Select value={kind} onChange={(e) => { setKind(e.target.value); setSub(1); }}><option value="month">Month</option><option value="quarter">Quarter</option><option value="year">Year</option></Select></Field>
        <Field label="Year"><Input type="number" className="w-24" value={year} onChange={(e) => setYear(Number(e.target.value) || now.getFullYear())} /></Field>
        {kind === 'month' && <Field label="Month"><Select value={sub} onChange={(e) => setSub(Number(e.target.value))}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</Select></Field>}
        {kind === 'quarter' && <Field label="Quarter"><Select value={sub} onChange={(e) => setSub(Number(e.target.value))}>{[1, 2, 3, 4].map((q) => <option key={q} value={q}>Q{q}</option>)}</Select></Field>}
        <p className="text-xs text-slate-500">Commit = open deals ≥ 70%, Best case = 40–69%, Pipeline = below 40%. Open deals count when their expected close date falls in the period.</p>
      </Card>
      <ErrorBox error={error} />
      {!d && !error && <Spinner />}
      {d && (
        <Card className="overflow-x-auto">
          <table className="w-full"><thead className="border-b bg-slate-50"><tr><Th>{t('Name')}</Th><Th>{t('Quota')}</Th><Th>{t('Closed')}</Th><Th>{t('Commit')}</Th><Th>{t('Best case')}</Th><Th>Pipeline</Th><Th>{t('Weighted')}</Th><Th>Forecast (closed + commit)</Th><Th>{t('Attainment')}</Th></tr></thead>
            <tbody className="divide-y">{d.rows.map((r: any) => (
              <tr key={r.userId || 'none'}><Td className="font-medium">{r.name}</Td><Td>{money(r.quota)}</Td><Td>{money(r.closed)}</Td><Td>{money(r.commit)}</Td><Td>{money(r.bestCase)}</Td><Td>{money(r.pipeline)}</Td><Td>{money(r.weighted)}</Td><Td>{money(r.forecast)}</Td><Td>{bar(r.attainment)}</Td></tr>))}
              <tr className="bg-slate-50 font-semibold"><Td>{t('Total')}</Td><Td>{money(d.totals.quota)}</Td><Td>{money(d.totals.closed)}</Td><Td>{money(d.totals.commit)}</Td><Td>{money(d.totals.bestCase)}</Td><Td>{money(d.totals.pipeline)}</Td><Td>{money(d.totals.weighted)}</Td><Td>{money(d.totals.forecast)}</Td><Td>{bar(d.totals.attainment)}</Td></tr></tbody></table>
          {d.rows.length === 0 && <Empty>No deals or quotas in this period.</Empty>}
        </Card>
      )}
      {quotas && (
        <Modal title={`${t('Set quotas')} — ${period}`} onClose={() => setQuotas(null)}>
          <div className="space-y-3"><p className="text-xs text-slate-500">Amounts in {d?.baseCurrency}. A quarterly quota left empty is the sum of its monthly quotas. Set 0 to clear.</p>
            {quotas.map((q, i) => <div key={q.userId} className="flex items-center gap-3"><span className="w-48 text-sm">{q.name}</span><Input type="number" min="0" value={q.amount} onChange={(e) => setQuotas(quotas.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} /></div>)}
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setQuotas(null)}>{t('Cancel')}</Button><Button loading={saving} onClick={saveQuotas}>{t('Save')}</Button></div></div>
        </Modal>
      )}
    </div>
  );
}
