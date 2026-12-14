'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { fmtDate } from '@/lib/utils';
import { Button, Card, Empty, ErrorBox, PageHeader, Spinner, Tabs } from '@/components/ui';
import { ask } from '@/lib/feedback';

export default function DuplicatesPage() {
  const { can } = useAuth();
  const { t } = useI18n();
  const tabs = [['leads', 'Leads'], ['contacts', 'Contacts'], ['accounts', 'Accounts']].filter(([k]) => can(k)).map(([id, label]) => ({ id, label }));
  const [tab, setTab] = useState(tabs[0]?.id || 'leads');
  const [groups, setGroups] = useState<any[] | null>(null); const [error, setError] = useState<string | null>(null);
  const [primary, setPrimary] = useState<Record<number, string>>({}); const [busy, setBusy] = useState<number | null>(null);
  const load = useCallback(() => { setGroups(null); setError(null); api(`/duplicates/${tab}`).then((r) => setGroups(r.data)).catch((e) => setError(e.message)); }, [tab]);
  useEffect(() => { load(); }, [load]);
  if (!can('duplicates')) return <ErrorBox error={t('You do not have access to this section.')} />;

  const merge = async (i: number, g: any) => {
    const pid = primary[i] || g.ids[0];
    if (!await ask('Merge the other records into the selected one? Their activities, files and related records move to it, and the others are deleted.')) return;
    setBusy(i);
    try { await api(`/duplicates/${tab}/merge`, { method: 'POST', body: { primaryId: pid, duplicateIds: g.ids.filter((x: string) => x !== pid) } }); load(); }
    catch (e: any) { setError(e.message); }
    setBusy(null);
  };
  return (
    <div>
      <PageHeader title={t('Duplicates')} subtitle="Records sharing an email, phone, name or website. Choose the record to keep, then merge." />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <ErrorBox error={error} />
      {!groups && !error && <Spinner />}
      {groups && groups.length === 0 && <Card><Empty>No duplicates found.</Empty></Card>}
      <div className="space-y-4">{groups?.map((g, i) => (
        <Card key={g.ids.join('-')} className="p-4">
          <div className="space-y-2">{g.records.map((r: any) => (
            <label key={r.id} className="flex items-center gap-3 rounded border p-2 text-sm hover:bg-slate-50">
              <input type="radio" name={`g${i}`} checked={(primary[i] || g.ids[0]) === r.id} onChange={() => setPrimary({ ...primary, [i]: r.id })} />
              <span className="flex-1"><Link className="font-medium text-brand-700 hover:underline" href={`/${tab}/${r.id}`}>{r.label}</Link> <span className="text-slate-500">{r.sub}</span>
                <span className="block text-xs text-slate-400">{[r.email, r.phone, fmtDate(r.createdAt)].filter(Boolean).join(' · ')}</span></span>
            </label>))}</div>
          {can('duplicates', 'update') && <div className="mt-3 flex justify-end"><Button size="sm" loading={busy === i} onClick={() => merge(i, g)}>{t('Merge')}</Button></div>}
        </Card>))}</div>
    </div>
  );
}
