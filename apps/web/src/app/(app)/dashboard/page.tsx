'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDateTime, fmtMoney } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import { Briefcase, Building2, Contact, DollarSign, Target, ThumbsDown, Trophy, UserCheck } from 'lucide-react';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, PageHeader, Spinner } from '@/components/ui';

const COLORS = ['#7f9fe0', '#f4727d', '#f6b26b', '#7bc8a4', '#a78bda', '#6cc4d8', '#e9a3c0'];
const KPI_STYLE: Record<string, [any, string]> = {
  'Total leads': [Target, 'bg-brand-100 text-brand-700'], 'Qualified leads': [UserCheck, 'bg-emerald-100 text-emerald-700'], Accounts: [Building2, 'bg-violet-100 text-violet-700'], Contacts: [Contact, 'bg-sky-100 text-sky-700'],
  'Open opportunities': [Briefcase, 'bg-amber-100 text-amber-700'], 'Pipeline value': [DollarSign, 'bg-brand-100 text-brand-700'], 'Won deals': [Trophy, 'bg-emerald-100 text-emerald-700'], 'Lost deals': [ThumbsDown, 'bg-coral-100 text-coral-600'],
};

export default function Dashboard() {
  const { can } = useAuth();
  const { t } = useI18n();
  const [data, setData] = useState<any>(null); const [error, setError] = useState<string | null>(null);
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  useEffect(() => { setData(null); api('/dashboard', { query: { from, to } }).then(setData).catch((e) => setError(e.message)); }, [from, to]);
  if (!can('dashboard')) return <ErrorBox error="You do not have access to this section." />;
  if (error) return <ErrorBox error={error} />;
  const k = data?.kpis;
  const kpis = k && [
    ['Total leads', k.totalLeads], ['Qualified leads', k.qualifiedLeads], ['Accounts', k.accounts], ['Contacts', k.contacts],
    ['Open opportunities', k.openOpportunities], ['Pipeline value', fmtMoney(k.pipelineValue)],
    ['Won deals', `${k.wonDeals} · ${fmtMoney(k.wonValue)}`], ['Lost deals', `${k.lostDeals} · ${fmtMoney(k.lostValue)}`],
  ];
  return (
    <div>
      <PageHeader title={t('Dashboard')} subtitle={t('Track key metrics, performance trends & business insights')} actions={<div className="flex items-end gap-2">
        <Field label={t('From')}><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label={t('To')}><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        {(from || to) && <Button variant="secondary" onClick={() => { setFrom(''); setTo(''); }}>Clear</Button>}
      </div>} />
      {!data ? <Spinner /> : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {kpis.map(([l, v]: any) => { const [Icon, tone] = KPI_STYLE[l] || [Target, 'bg-slate-100 text-slate-600']; return (
              <Card key={l} className="flex items-center gap-3 p-4"><span className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ' + tone}><Icon className="h-5 w-5" /></span>
                <div className="min-w-0"><div className="truncate text-xs font-medium text-slate-500">{t(l)}</div><div className="mt-0.5 truncate text-xl font-semibold tracking-tight">{v}</div></div></Card>); })}
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <WinGauge won={k.wonDeals} lost={k.lostDeals} />
            <Card className="p-5 lg:col-span-2">
              <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold text-slate-800">{t('Pipeline by stage')}</h3><span className="rounded-full bg-white/80 px-3 py-1 text-xs text-slate-500">{fmtMoney(k.pipelineValue)}</span></div>
              <ResponsiveContainer width="100%" height={210}><BarChart data={data.pipelineByStage}><CartesianGrid strokeDasharray="3 3" stroke="#ffffff" strokeOpacity={0.9} vertical={false} /><XAxis dataKey="stage" fontSize={11} tickLine={false} axisLine={false} /><YAxis fontSize={11} tickLine={false} axisLine={false} /><Tooltip formatter={(v: any) => fmtMoney(v)} cursor={{ fill: 'rgba(255,255,255,0.5)' }} /><Bar dataKey="amount" fill="#7f9fe0" radius={[6, 6, 0, 0]} barSize={22} /></BarChart></ResponsiveContainer>
            </Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5"><h3 className="mb-4 text-sm font-semibold text-slate-800">Revenue (Closed Won, last 12 months)</h3>
              <ResponsiveContainer width="100%" height={250}><LineChart data={data.monthlyRevenue}><CartesianGrid strokeDasharray="3 3" stroke="#ffffff" strokeOpacity={0.9} vertical={false} /><XAxis dataKey="month" fontSize={11} /><YAxis fontSize={11} /><Tooltip formatter={(v: any) => fmtMoney(v)} /><Line type="monotone" dataKey="revenue" stroke="#f4727d" strokeWidth={3} dot={false} /></LineChart></ResponsiveContainer></Card>
            <Card className="p-5"><h3 className="mb-4 text-sm font-semibold text-slate-800">{t('Leads by source')}</h3>
              {data.leadsBySource.length === 0 ? <Empty>No leads in range.</Empty> : <ResponsiveContainer width="100%" height={250}><PieChart><Pie data={data.leadsBySource} dataKey="count" nameKey="source" innerRadius={55} outerRadius={90} paddingAngle={3} cornerRadius={6} stroke="none">{data.leadsBySource.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Legend /><Tooltip /></PieChart></ResponsiveContainer>}</Card>
            <Card className="p-5"><h3 className="mb-4 text-sm font-semibold text-slate-800">Sales performance (won, last 12 months)</h3>
              {data.salesPerformance.length === 0 ? <Empty>No closed deals yet.</Empty> : <ResponsiveContainer width="100%" height={250}><BarChart data={data.salesPerformance} layout="vertical"><CartesianGrid strokeDasharray="3 3" stroke="#ffffff" strokeOpacity={0.9} vertical={false} /><XAxis type="number" fontSize={11} /><YAxis type="category" dataKey="name" fontSize={11} width={90} /><Tooltip formatter={(v: any) => fmtMoney(v)} /><Bar dataKey="amount" fill="#f4727d" radius={[0, 6, 6, 0]} barSize={12} /></BarChart></ResponsiveContainer>}</Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5"><h3 className="mb-2 text-sm font-semibold">{t('Upcoming tasks (mine)')}</h3>
              {data.upcomingTasks.length === 0 && <Empty>No open tasks.</Empty>}
              <ul className="divide-y">{data.upcomingTasks.map((t: any) => <li key={t.id} className="flex items-center justify-between py-2 text-sm"><Link className="text-brand-700 hover:underline" href={`/activities/${t.id}`}>{t.subject}</Link><span className="text-xs text-slate-500">{fmtDateTime(t.dueAt)}</span></li>)}</ul></Card>
            <Card className="p-5"><h3 className="mb-2 text-sm font-semibold">{t('Recent activities')}</h3>
              {data.recentActivities.length === 0 && <Empty>No activity yet.</Empty>}
              <ul className="divide-y">{data.recentActivities.map((t: any) => <li key={t.id} className="flex items-center justify-between py-2 text-sm"><span><Badge value={t.type} tone="bg-slate-100 text-slate-700" /> <Link className="ms-1 text-brand-700 hover:underline" href={`/activities/${t.id}`}>{t.subject}</Link></span><Badge value={t.status} /></li>)}</ul></Card>
          </div>
        </div>
      )}
    </div>
  );
}

function WinGauge({ won, lost }: { won: number; lost: number }) {
  const { t } = useI18n();
  const total = won + lost;
  const pct = total ? Math.round((won / total) * 100) : 0;
  const R = 80, C = Math.PI * R;
  return (
    <Card className="p-5">
      <h3 className="text-sm font-semibold text-slate-800">{t('Win rate')}</h3>
      <div className="relative mx-auto mt-2 w-full max-w-[260px]">
        <svg viewBox="0 0 200 110" className="w-full">
          <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="#fff" strokeWidth="16" strokeLinecap="round" />
          <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="#f4727d" strokeWidth="16" strokeLinecap="round" strokeDasharray={`${(C * pct) / 100} ${C}`} />
        </svg>
        <div className="absolute inset-x-0 bottom-1 text-center"><div className="text-4xl font-semibold tracking-tight">{pct}%</div><div className="text-xs text-slate-500">{total ? `${won} / ${total} ${t('closed deals')}` : t('No closed deals yet.')}</div></div>
      </div>
    </Card>
  );
}
