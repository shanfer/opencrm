'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { List, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { RESOURCES } from '@/lib/resources';
import { fmtDate, fmtMoney, cn } from '@/lib/utils';
import { RecordForm } from '@/components/forms';
import { Button, ErrorBox, PageHeader, Spinner } from '@/components/ui';

export default function BoardPage() {
  const { can } = useAuth();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [creating, setCreating] = useState<string | null>(null);

  const load = useCallback(() => api('/opportunities/board').then(setData).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const drop = async (stageId: string) => {
    setOver(null);
    if (!dragId || !can('opportunities', 'update')) return;
    const id = dragId; setDragId(null);
    // optimistic move
    setData((d: any) => {
      let card: any;
      d.stages.forEach((s: any) => { const f = s.opportunities.find((o: any) => o.id === id); if (f) card = f; });
      if (!card || card.stageId === stageId) return d;
      return { ...d, stages: d.stages.map((s: any) => {
        const without = s.opportunities.filter((o: any) => o.id !== id);
        const opps = s.id === stageId ? [{ ...card, stageId }, ...without] : without;
        return { ...s, opportunities: opps, count: opps.length, total: opps.reduce((a: number, o: any) => a + Number(o.amount), 0) };
      }) };
    });
    try { await api(`/opportunities/${id}`, { method: 'PATCH', body: { stageId } }); } catch (e: any) { setError(e.message); }
    load();
  };

  if (!can('opportunities')) return <ErrorBox error="You do not have access to this section." />;
  if (!data) return error ? <ErrorBox error={error} /> : <Spinner />;
  return (
    <div>
      <PageHeader title="Sales pipeline" subtitle="Drag cards between stages" actions={<Link href="/opportunities"><Button variant="secondary" size="sm"><List className="h-3.5 w-3.5" />Table view</Button></Link>} />
      <ErrorBox error={error} />
      {data.truncated && <p className="mb-2 text-xs text-amber-600">Showing the first 500 opportunities.</p>}
      <div className="flex gap-3 overflow-x-auto pb-4">
        {data.stages.map((s: any) => (
          <div key={s.id} onDragOver={(e) => { e.preventDefault(); setOver(s.id); }} onDragLeave={() => setOver(null)} onDrop={() => drop(s.id)}
            className={cn('w-72 flex-shrink-0 rounded-3xl border border-white/70 bg-white/40 p-3 backdrop-blur-md transition', over === s.id && 'bg-white/70 ring-2 ring-brand-500/60')}>
            <div className="mb-2 flex items-start justify-between px-1">
              <div><div className={cn('flex items-center gap-1.5 text-sm font-semibold', s.isWon && 'text-green-700', s.isLost && 'text-red-700')}><span className={cn('h-2 w-2 rounded-full', s.isWon ? 'bg-green-500' : s.isLost ? 'bg-coral-500' : 'bg-brand-500')} />{s.name}</div>
                <div className="text-xs text-slate-500">{s.count} · {fmtMoney(s.total)}</div></div>
              {can('opportunities', 'create') && <button className="rounded-md p-1 text-slate-500 hover:bg-white" onClick={() => setCreating(s.id)}><Plus className="h-4 w-4" /></button>}
            </div>
            <div className="space-y-2">
              {s.opportunities.map((o: any) => (
                <div key={o.id} draggable onDragStart={() => setDragId(o.id)} onDragEnd={() => setDragId(null)}
                  className={cn('cursor-grab rounded-2xl border border-white bg-white/90 p-3.5 shadow-card transition hover:-translate-y-px hover:shadow-md active:cursor-grabbing', dragId === o.id && 'opacity-40')}>
                  <Link href={`/opportunities/${o.id}`} className="text-sm font-medium text-brand-700 hover:underline">{o.name}</Link>
                  <div className="text-xs text-slate-500">{o.account?.name || 'No account'}</div>
                  <div className="mt-2 flex items-center justify-between text-xs"><span className="text-sm font-semibold text-slate-900">{fmtMoney(o.amount, o.currency)}</span><span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">{o.probability}%</span></div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400"><span>{o.owner?.name}</span><span>{fmtDate(o.expectedCloseDate)}</span></div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {creating && (
        <RecordForm title="New opportunity" fields={RESOURCES.opportunities.fields} customEntity="opportunities" preset={{ stageId: creating }} onClose={() => setCreating(null)}
          onSubmit={async (p) => { await api('/opportunities', { method: 'POST', body: p }); setCreating(null); load(); }} />
      )}
    </div>
  );
}
