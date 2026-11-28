'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDateTime, fmtMoney } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, PageHeader, Spinner } from '@/components/ui';

const COLORS = ['#6366f1', '#22c55e', '#f59e0b', '#ef4444', '#0ea5e9', '#a855f7', '#14b8a6'];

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
      <PageHeader title={t('Dashboard')} actions={<div className="flex items-end gap-2">
        <Field label={t('From')}><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label={t('To')}><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        {(from || to) && <Button variant="secondary" onClick={() => { setFrom(''); setTo(''); }}>Clear</Button>}
      </div>} />
      {!data ? <Spinner /> : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {kpis.map(([l, v]: any) => <Card key={l} className="p-4"><div className="text-xs text-slate-500">{t(l)}</div><div className="mt-1 text-xl font-semibold">{v}</div></Card>)}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4"><h3 className="mb-3 text-sm font-semibold">{t('Pipeline by stage')}</h3>
              <ResponsiveContainer width="100%" height={250}><BarChart data={data.pipelineByStage}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="stage" fontSize={11} /><YAxis fontSize={11} /><Tooltip formatter={(v: any) => fmtMoney(v)} /><Bar dataKey="amount" fill="#6366f1" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></Card>
            <Card className="p-4"><h3 className="mb-3 text-sm font-semibold">Revenue (Closed Won, last 12 months)</h3>
              <ResponsiveContainer width="100%" height={250}><LineChart data={data.monthlyRevenue}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" fontSize={11} /><YAxis fontSize={11} /><Tooltip formatter={(v: any) => fmtMoney(v)} /><Line type="monotone" dataKey="revenue" stroke="#22c55e" strokeWidth={2} /></LineChart></ResponsiveContainer></Card>
            <Card className="p-4"><h3 className="mb-3 text-sm font-semibold">{t('Leads by source')}</h3>
              {data.leadsBySource.length === 0 ? <Empty>No leads in range.</Empty> : <ResponsiveContainer width="100%" height={250}><PieChart><Pie data={data.leadsBySource} dataKey="count" nameKey="source" outerRadius={90} label>{data.leadsBySource.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Legend /><Tooltip /></PieChart></ResponsiveContainer>}</Card>
            <Card className="p-4"><h3 className="mb-3 text-sm font-semibold">Sales performance (won, last 12 months)</h3>
              {data.salesPerformance.length === 0 ? <Empty>No closed deals yet.</Empty> : <ResponsiveContainer width="100%" height={250}><BarChart data={data.salesPerformance} layout="vertical"><CartesianGrid strokeDasharray="3 3" /><XAxis type="number" fontSize={11} /><YAxis type="category" dataKey="name" fontSize={11} width={90} /><Tooltip formatter={(v: any) => fmtMoney(v)} /><Bar dataKey="amount" fill="#f59e0b" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer>}</Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4"><h3 className="mb-2 text-sm font-semibold">{t('Upcoming tasks (mine)')}</h3>
              {data.upcomingTasks.length === 0 && <Empty>No open tasks.</Empty>}
              <ul className="divide-y">{data.upcomingTasks.map((t: any) => <li key={t.id} className="flex items-center justify-between py-2 text-sm"><Link className="text-brand-700 hover:underline" href={`/activities/${t.id}`}>{t.subject}</Link><span className="text-xs text-slate-500">{fmtDateTime(t.dueAt)}</span></li>)}</ul></Card>
            <Card className="p-4"><h3 className="mb-2 text-sm font-semibold">{t('Recent activities')}</h3>
              {data.recentActivities.length === 0 && <Empty>No activity yet.</Empty>}
              <ul className="divide-y">{data.recentActivities.map((t: any) => <li key={t.id} className="flex items-center justify-between py-2 text-sm"><span><Badge value={t.type} tone="bg-slate-100 text-slate-700" /> <Link className="ms-1 text-brand-700 hover:underline" href={`/activities/${t.id}`}>{t.subject}</Link></span><Badge value={t.status} /></li>)}</ul></Card>
          </div>
        </div>
      )}
    </div>
  );
}
