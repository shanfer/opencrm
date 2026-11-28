'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  BarChart3, Bell, Building2, ChevronRight, ClipboardList, FileText, GitBranch, History, KanbanSquare, LayoutDashboard, LogOut, Megaphone,
  Menu, Package, Search, Settings, Shield, SlidersHorizontal, Target, User, Users, Workflow, Contact, Briefcase, CalendarCheck, Boxes,
  TrendingUp, Copy, Globe, ListOrdered, Mail,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn, fmtDateTime } from '@/lib/utils';
import { LanguageSwitcher, useI18n } from '@/lib/i18n';
import { Spinner } from './ui';

const MAIN = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard' },
  { href: '/leads', label: 'Leads', icon: Target, perm: 'leads' },
  { href: '/accounts', label: 'Accounts', icon: Building2, perm: 'accounts' },
  { href: '/contacts', label: 'Contacts', icon: Contact, perm: 'contacts' },
  { href: '/opportunities', label: 'Opportunities', icon: Briefcase, perm: 'opportunities' },
  { href: '/opportunities/board', label: 'Pipeline', icon: KanbanSquare, perm: 'opportunities' },
  { href: '/activities', label: 'Activities', icon: CalendarCheck, perm: 'activities' },
  { href: '/campaigns', label: 'Campaigns', icon: Megaphone, perm: 'campaigns' },
  { href: '/products', label: 'Products', icon: Package, perm: 'products' },
  { href: '/quotes', label: 'Quotes', icon: FileText, perm: 'quotes' },
  { href: '/reports', label: 'Reports', icon: BarChart3, perm: 'reports' },
  { href: '/forecast', label: 'Forecast', icon: TrendingUp, perm: 'forecast' },
  { href: '/duplicates', label: 'Duplicates', icon: Copy, perm: 'duplicates' },
];
const SETTINGS = [
  { href: '/settings/users', label: 'Users', icon: Users, perm: 'users' },
  { href: '/settings/roles', label: 'Roles & permissions', icon: Shield, perm: 'roles' },
  { href: '/settings/teams', label: 'Teams', icon: Boxes, perm: 'teams' },
  { href: '/settings/pipeline', label: 'Pipeline stages', icon: GitBranch, perm: 'stages', admin: true },
  { href: '/settings/custom-fields', label: 'Custom fields', icon: SlidersHorizontal, perm: 'customFields', admin: true },
  { href: '/settings/custom-objects', label: 'Custom objects', icon: ClipboardList, perm: 'customObjects', admin: true },
  { href: '/settings/workflows', label: 'Workflows', icon: Workflow, perm: 'workflows' },
  { href: '/settings/web-forms', label: 'Web forms', icon: Globe, perm: 'forms' },
  { href: '/settings/queues', label: 'Lead queues', icon: ListOrdered, perm: 'forms' },
  { href: '/settings/email-templates', label: 'Email templates', icon: Mail, perm: 'email', admin: true },
  { href: '/settings/audit-log', label: 'Audit log', icon: History, perm: 'audit' },
  { href: '/settings/organization', label: 'Organization', icon: Settings, perm: 'organization' },
];

const LABELS: Record<string, string> = { board: 'Pipeline', new: 'New', settings: 'Settings', 'web-forms': 'Web forms', 'email-templates': 'Email templates', queues: 'Lead queues', builder: 'Report builder', 'audit-log': 'Audit log', 'custom-fields': 'Custom fields', 'custom-objects': 'Custom objects', o: 'Custom objects' };
const isId = (s: string) => /^[0-9a-f]{8}-|^[0-9a-f]{20,}$/i.test(s);

function Breadcrumbs() {
  const path = usePathname();
  const { t } = useI18n();
  const parts = path.split('/').filter(Boolean);
  let href = '';
  return (
    <nav className="flex items-center gap-1 text-sm text-slate-500">
      <Link href="/dashboard" className="hover:text-slate-800">{t('Home')}</Link>
      {parts.map((p, i) => {
        href += '/' + p;
        const label = isId(p) ? 'Record' : LABELS[p] || p.charAt(0).toUpperCase() + p.slice(1);
        return <span key={href} className="flex items-center gap-1"><ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />{i === parts.length - 1 ? <span className="text-slate-800">{t(label)}</span> : <Link href={href} className="hover:text-slate-800">{t(label)}</Link>}</span>;
      })}
    </nav>
  );
}

function GlobalSearch() {
  const { t } = useI18n();
  const [q, setQ] = useState(''); const [res, setRes] = useState<any[]>([]); const [open, setOpen] = useState(false);
  const timer = useRef<any>(); const router = useRouter();
  useEffect(() => {
    clearTimeout(timer.current);
    if (q.trim().length < 2) { setRes([]); return; }
    timer.current = setTimeout(() => api('/search', { query: { q } }).then((r) => setRes(r.data)).catch(() => {}), 250);
  }, [q]);
  return (
    <div className="relative w-full max-w-md">
      <Search className="absolute start-3 top-2.5 h-4 w-4 text-slate-400" />
      <input className="w-full rounded-md border border-slate-300 bg-slate-50 py-2 ps-9 pe-3 text-sm focus:border-brand-500 focus:bg-white focus:outline-none"
        placeholder={t('Search leads, accounts, contacts, opportunities…')} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 200)} />
      {open && q.trim().length >= 2 && (
        <div className="absolute z-40 mt-1 max-h-96 w-full overflow-auto rounded-md border bg-white shadow-lg">
          {res.length === 0 && <div className="px-3 py-3 text-sm text-slate-400">{t('No results')}</div>}
          {res.map((r) => (
            <button key={r.type + r.id} onMouseDown={(e) => { e.preventDefault(); setOpen(false); setQ(''); router.push(r.href); }} className="flex w-full items-center justify-between px-3 py-2 text-start hover:bg-slate-100">
              <span><span className="block text-sm font-medium">{r.title}</span><span className="block text-xs text-slate-500">{r.subtitle}</span></span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{r.type}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Notifications() {
  const { t } = useI18n();
  const [data, setData] = useState<any>({ data: [], unreadCount: 0 }); const [open, setOpen] = useState(false); const router = useRouter();
  const load = () => api('/notifications').then(setData).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, []);
  return (
    <div className="relative">
      <button onClick={() => { setOpen((o) => !o); load(); }} className="relative rounded-md p-2 text-slate-600 hover:bg-slate-100">
        <Bell className="h-5 w-5" />
        {data.unreadCount > 0 && <span className="absolute end-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{data.unreadCount}</span>}
      </button>
      {open && (
        <div className="absolute end-0 z-40 mt-1 w-80 rounded-md border bg-white shadow-lg">
          <div className="flex items-center justify-between border-b px-3 py-2 text-sm font-semibold">{t('Notifications')}
            <button className="text-xs font-normal text-brand-700" onClick={async () => { await api('/notifications/read-all', { method: 'POST' }); load(); }}>{t('Mark all read')}</button></div>
          <div className="max-h-96 overflow-auto">
            {data.data.length === 0 && <div className="p-4 text-center text-sm text-slate-400">{t('Nothing yet')}</div>}
            {data.data.slice(0, 10).map((n: any) => (
              <button key={n.id} onClick={async () => { await api(`/notifications/${n.id}/read`, { method: 'PATCH' }); setOpen(false); load(); if (n.link) router.push(n.link); }}
                className={cn('block w-full border-b px-3 py-2 text-start hover:bg-slate-50', !n.readAt && 'bg-brand-50')}>
                <span className="block text-sm font-medium">{n.title}</span>
                {n.body && <span className="block text-xs text-slate-500">{n.body}</span>}
                <span className="block text-[11px] text-slate-400">{fmtDateTime(n.createdAt)}</span>
              </button>
            ))}
          </div>
          <Link href="/notifications" onClick={() => setOpen(false)} className="block px-3 py-2 text-center text-xs text-brand-700 hover:bg-slate-50">{t('View all')}</Link>
        </div>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, can, logout } = useAuth();
  const { t } = useI18n();
  const path = usePathname();
  const [mobile, setMobile] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [objects, setObjects] = useState<any[]>([]);
  useEffect(() => { setMobile(false); }, [path]);
  useEffect(() => { if (user) api('/custom-objects', { query: { pageSize: 50 } }).then((r) => setObjects(r.data)).catch(() => {}); }, [user]);

  if (loading || !user) return <div className="flex min-h-screen items-center justify-center"><Spinner /></div>;

  const active = (h: string) => path === h || (h !== '/dashboard' && path.startsWith(h + '/') && !(h === '/opportunities' && path.startsWith('/opportunities/board')));
  const link = (i: any) => (
    <Link key={i.href} href={i.href} className={cn('flex items-center gap-2.5 rounded-md px-3 py-2 text-sm', active(i.href) ? 'bg-brand-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white')}>
      <i.icon className="h-4 w-4" />{t(i.label)}
    </Link>
  );
  const main = MAIN.filter((i) => can(i.perm));
  const settings = SETTINGS.filter((i) => can(i.perm));

  return (
    <div className="min-h-screen">
      {mobile && <div className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden" onClick={() => setMobile(false)} />}
      <aside className={cn('fixed inset-y-0 start-0 z-40 w-60 overflow-y-auto bg-slate-900 p-3 transition-transform lg:translate-x-0 lg:rtl:translate-x-0', mobile ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full')}>
        <div className="mb-4 px-3 py-2 text-lg font-bold text-white">OpenCRM</div>
        <nav className="space-y-0.5">{main.map(link)}</nav>
        {objects.length > 0 && can('customRecords') && (
          <><div className="mb-1 mt-5 px-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('Custom')}</div>
            <nav className="space-y-0.5">{objects.map((o) => link({ href: `/o/${o.apiName}`, label: o.pluralLabel, icon: ClipboardList }))}</nav></>
        )}
        {settings.length > 0 && (
          <><div className="mb-1 mt-5 px-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('Settings')}</div>
            <nav className="space-y-0.5">{settings.map(link)}</nav></>
        )}
      </aside>
      <div className="lg:ps-60">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-white px-4 py-2.5">
          <button className="rounded p-2 hover:bg-slate-100 lg:hidden" onClick={() => setMobile(true)}><Menu className="h-5 w-5" /></button>
          <GlobalSearch />
          <div className="ms-auto flex items-center gap-1">
            <LanguageSwitcher />
            <Notifications />
            <div className="relative">
              <button onClick={() => setUserMenu((o) => !o)} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-slate-100">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">{user.name.slice(0, 1).toUpperCase()}</span>
                <span className="hidden text-start text-xs sm:block"><span className="block font-medium">{user.name}</span><span className="block text-slate-500">{user.role}</span></span>
              </button>
              {userMenu && (
                <div className="absolute end-0 mt-1 w-48 rounded-md border bg-white py-1 shadow-lg" onMouseLeave={() => setUserMenu(false)}>
                  <div className="border-b px-3 py-2 text-xs text-slate-500">{user.orgName}<br />{user.email}</div>
                  <Link href="/settings/profile" className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-slate-50"><User className="h-4 w-4" />{t('Profile')}</Link>
                  <button onClick={logout} className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-slate-50"><LogOut className="h-4 w-4" />{t('Sign out')}</button>
                </div>
              )}
            </div>
          </div>
        </header>
        <div className="border-b bg-white px-4 py-2"><Breadcrumbs /></div>
        <main className="p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
