'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  BarChart3, Bell, Building2, ChevronRight, ClipboardList, FileText, GitBranch, History, KanbanSquare, LayoutDashboard, LogOut, Megaphone,
  Menu, Package, Search, Settings, Shield, SlidersHorizontal, Target, User, Users, Workflow, Contact, Briefcase, CalendarCheck, Boxes,
  TrendingUp, Copy, Globe, ListOrdered, Mail, ChevronDown,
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
    <nav className="flex flex-wrap items-center gap-1 text-sm text-slate-600">
      <Link href="/dashboard" className="hover:text-slate-900">{t('Home')}</Link>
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
    <div className="relative hidden w-28 md:block xl:w-36 2xl:w-52">
      <Search className="absolute start-3.5 top-3 h-4 w-4 text-slate-500" />
      <input className="w-full rounded-full border border-white bg-white/80 py-2.5 ps-10 pe-4 text-sm shadow-sm transition focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/30"
        placeholder={t('Search leads, accounts, contacts, opportunities…')} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 200)} />
      {open && q.trim().length >= 2 && (
        <div className="absolute z-40 mt-2 max-h-96 w-80 animate-pop overflow-auto rounded-2xl border border-white bg-white/95 shadow-pop backdrop-blur-xl">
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
      <button onClick={() => { setOpen((o) => !o); load(); }} className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white bg-white/80 text-slate-700 shadow-sm hover:bg-white">
        <Bell className="h-5 w-5" />
        {data.unreadCount > 0 && <span className="absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-coral-500 px-1 text-[10px] font-bold text-white">{data.unreadCount}</span>}
      </button>
      {open && (
        <div className="absolute end-0 z-40 mt-2 w-80 animate-pop overflow-hidden rounded-2xl border border-white bg-white/95 shadow-pop backdrop-blur-xl">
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
  const [more, setMore] = useState(false);
  const [objects, setObjects] = useState<any[]>([]);
  useEffect(() => { setMobile(false); setMore(false); }, [path]);
  useEffect(() => { if (user) api('/custom-objects', { query: { pageSize: 50 } }).then((r) => setObjects(r.data)).catch(() => {}); }, [user]);

  if (loading || !user) return <div className="flex min-h-screen items-center justify-center"><Spinner /></div>;

  const active = (h: string) => path === h || (h !== '/dashboard' && path.startsWith(h + '/') && !(h === '/opportunities' && path.startsWith('/opportunities/board')));
  const main = MAIN.filter((i) => can(i.perm));
  const settings = SETTINGS.filter((i) => can(i.perm));
  const customNav = can('customRecords') ? objects.map((o) => ({ href: `/o/${o.apiName}`, label: o.pluralLabel, icon: ClipboardList })) : [];
  const PRIMARY = ['/dashboard', '/leads', '/accounts', '/contacts', '/opportunities', '/opportunities/board', '/activities', '/quotes', '/reports'];
  const primary = main.filter((i) => PRIMARY.includes(i.href));
  const CORE = ['/dashboard', '/leads', '/accounts', '/contacts', '/opportunities'];
  // narrower screens show fewer pills; the rest live in "More"
  const SHOW: Record<string, string> = { '/activities': 'hidden xl:inline-flex', '/opportunities/board': 'hidden 2xl:inline-flex', '/quotes': 'hidden 2xl:inline-flex', '/reports': 'hidden 2xl:inline-flex' };
  const HIDE: Record<string, string> = { '/activities': 'xl:hidden', '/opportunities/board': '2xl:hidden', '/quotes': '2xl:hidden', '/reports': '2xl:hidden' };
  const overflow = [...main.filter((i) => !CORE.includes(i.href)), ...customNav];

  const pill = (i: any) => (
    <Link key={i.href} href={i.href} className={cn('whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium transition-colors', SHOW[i.href], active(i.href) ? 'bg-slate-900 text-white shadow-md shadow-slate-900/20' : 'text-slate-700 hover:bg-white/70')}>{t(i.label)}</Link>
  );
  const drawerLink = (i: any, extra?: string) => (
    <Link key={i.href} href={i.href} className={cn('flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium', extra, active(i.href) ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-white/70')}>
      <i.icon className="h-4 w-4 shrink-0" />{t(i.label)}
    </Link>
  );

  return (
    <div className="min-h-screen p-2 sm:p-4 lg:p-5">
      {mobile && <div className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm lg:hidden" onClick={() => setMobile(false)} />}
      {/* mobile drawer: everything in one list */}
      <aside className={cn('fixed inset-y-0 start-0 z-40 w-72 overflow-y-auto border-e border-white bg-white/90 p-4 shadow-pop backdrop-blur-xl transition-transform lg:hidden', mobile ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full')}>
        <div className="mb-4 flex items-center gap-2 px-2 text-lg font-semibold"><Logo />OpenCRM</div>
        <nav className="space-y-0.5">{[...main, ...customNav].map((i) => drawerLink(i))}</nav>
        {settings.length > 0 && <><div className="mb-1.5 mt-5 px-3 text-xs font-medium text-slate-500">{t('Settings')}</div><nav className="space-y-0.5">{settings.map((i) => drawerLink(i))}</nav></>}
      </aside>

      <div className="mx-auto flex min-h-[calc(100vh-2.5rem)] max-w-[1680px] flex-col rounded-[2rem] border border-white/70 bg-white/35 shadow-glass backdrop-blur-2xl">
        <header className="flex items-center gap-3 px-4 py-4 sm:px-6">
          <button className="flex h-10 w-10 items-center justify-center rounded-full border border-white bg-white/80 shadow-sm lg:hidden" onClick={() => setMobile(true)} aria-label="Menu"><Menu className="h-5 w-5" /></button>
          <Link href="/dashboard" className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Logo /><span className="hidden xl:inline">OpenCRM</span></Link>
          <nav className="mx-2 hidden min-w-0 flex-1 lg:flex">
            <div className="mx-auto flex items-center gap-0.5"><div className="flex items-center gap-0.5">{primary.map(pill)}</div>
            {overflow.length > 0 && (
              <div className="relative">
                <button onClick={() => setMore((o) => !o)} className={cn('flex items-center gap-1 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium text-slate-700 hover:bg-white/70', overflow.some((i) => active(i.href)) && 'bg-slate-900 text-white hover:bg-slate-900')}>{t('More')}<ChevronDown className="h-3.5 w-3.5" /></button>
                {more && (
                  <div className="absolute start-0 z-40 mt-2 w-56 animate-pop rounded-2xl border border-white bg-white/95 p-1.5 shadow-pop backdrop-blur-xl" onMouseLeave={() => setMore(false)}>
                    {overflow.map((i) => drawerLink(i, HIDE[i.href]))}
                  </div>
                )}
              </div>
            )}
            </div>
          </nav>
          <div className="ms-auto flex items-center gap-2 lg:ms-0">
            <GlobalSearch />
            <LanguageSwitcher />
            <Notifications />
            <div className="relative">
              <button onClick={() => setUserMenu((o) => !o)} className="flex h-10 items-center gap-2 rounded-full border border-white bg-white/80 py-1 pe-3 ps-1 shadow-sm hover:bg-white" aria-label="Account">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">{user.name.slice(0, 1).toUpperCase()}</span>
                <span className="hidden text-start text-xs leading-tight 2xl:block"><span className="block font-medium">{user.name}</span><span className="block text-slate-500">{user.role}</span></span>
              </button>
              {userMenu && (
                <div className="absolute end-0 z-40 mt-2 w-56 animate-pop rounded-2xl border border-white bg-white/95 py-1 shadow-pop backdrop-blur-xl" onMouseLeave={() => setUserMenu(false)}>
                  <div className="border-b border-slate-200/60 px-4 py-2.5 text-xs text-slate-500">{user.orgName}<br />{user.email}</div>
                  <Link href="/settings/profile" className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50"><User className="h-4 w-4" />{t('Profile')}</Link>
                  <button onClick={logout} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50"><LogOut className="h-4 w-4" />{t('Sign out')}</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="flex flex-1 gap-4 px-3 pb-5 sm:px-6">
          {settings.length > 0 && (
            <aside className="sticky top-5 hidden h-fit shrink-0 flex-col items-center gap-2 lg:flex">
              <Link href="/dashboard" title={t('Home')} className="flex h-11 w-11 items-center justify-center rounded-full border border-white bg-white/70 text-slate-600 shadow-sm hover:bg-white"><LayoutDashboard className="h-[18px] w-[18px]" /></Link>
              <div className="my-1 h-px w-6 bg-slate-400/30" />
              {settings.map((i) => (
                <Link key={i.href} href={i.href} title={t(i.label)} aria-label={t(i.label)}
                  className={cn('flex h-11 w-11 items-center justify-center rounded-full border shadow-sm transition-colors', active(i.href) ? 'border-slate-900 bg-slate-900 text-white' : 'border-white bg-white/70 text-slate-600 hover:bg-white')}>
                  <i.icon className="h-[18px] w-[18px]" />
                </Link>
              ))}
            </aside>
          )}
          <div className="min-w-0 flex-1">
            <div className="mb-4 px-1"><Breadcrumbs /></div>
            <main>{children}</main>
          </div>
        </div>
      </div>
    </div>
  );
}

function Logo() {
  return <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white shadow-md shadow-slate-900/25">O</span>;
}
