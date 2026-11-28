'use client';
import { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes, forwardRef, useEffect } from 'react';
import { Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; size?: 'sm' | 'md'; loading?: boolean };
export function Button({ variant = 'primary', size = 'md', loading, className, children, disabled, ...p }: BtnProps) {
  const v = {
    primary: 'bg-brand-600 text-white hover:bg-brand-700',
    secondary: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    ghost: 'text-slate-600 hover:bg-slate-100',
  }[variant];
  return (
    <button {...p} disabled={disabled || loading}
      className={cn('inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition disabled:opacity-50 disabled:cursor-not-allowed', size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm', v, className)}>
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{children}
    </button>
  );
}

const base = 'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:bg-slate-100';
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) { return <input ref={ref} {...p} className={cn(base, className)} />; });
export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) { return <select {...p} className={cn(base, className)}>{children}</select>; }
export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea rows={3} {...p} className={cn(base, className)} />; }

export function Field({ label, required, children, hint, className }: { label: string; required?: boolean; children: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}{required && <span className="text-red-500"> *</span>}</span>
      {children}{hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('rounded-lg border border-slate-200 bg-white shadow-sm', className)}>{children}</div>;
}

const tones: Record<string, string> = {
  New: 'bg-blue-100 text-blue-700', Contacted: 'bg-sky-100 text-sky-700', Working: 'bg-amber-100 text-amber-700', Qualified: 'bg-green-100 text-green-700',
  Unqualified: 'bg-slate-200 text-slate-600', Converted: 'bg-purple-100 text-purple-700',
  Open: 'bg-blue-100 text-blue-700', 'In Progress': 'bg-amber-100 text-amber-700', Completed: 'bg-green-100 text-green-700', Cancelled: 'bg-slate-200 text-slate-600',
  High: 'bg-red-100 text-red-700', Normal: 'bg-slate-100 text-slate-600', Low: 'bg-slate-100 text-slate-500',
  Planned: 'bg-slate-100 text-slate-700', Active: 'bg-green-100 text-green-700', Aborted: 'bg-red-100 text-red-700',
  Draft: 'bg-slate-100 text-slate-700', Sent: 'bg-blue-100 text-blue-700', Accepted: 'bg-green-100 text-green-700', Rejected: 'bg-red-100 text-red-700', Expired: 'bg-slate-200 text-slate-600',
  success: 'bg-green-100 text-green-700', error: 'bg-red-100 text-red-700',
};
export function Badge({ value, tone }: { value: any; tone?: string }) {
  if (value === null || value === undefined || value === '') return <span className="text-slate-400">—</span>;
  return <span className={cn('inline-block rounded-full px-2 py-0.5 text-xs font-medium', tone || tones[String(value)] || 'bg-slate-100 text-slate-700')}>{String(value)}</span>;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const { t } = useI18n();
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 pt-12" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cn('w-full rounded-lg bg-white shadow-xl', wide ? 'max-w-4xl' : 'max-w-2xl')}>
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h2 className="text-base font-semibold">{t(title)}</h2>
          <button onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Spinner() { return <div className="flex justify-center p-8 text-slate-400"><Loader2 className="h-5 w-5 animate-spin" /></div>; }
export function Empty({ children }: { children: ReactNode }) { return <div className="p-8 text-center text-sm text-slate-500">{children}</div>; }
export function ErrorBox({ error }: { error?: string | null }) { return error ? <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null; }

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-xl font-semibold">{title}</h1>{subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}</div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }: { tabs: { id: string; label: string }[]; value: string; onChange: (id: string) => void }) {
  const { t } = useI18n();
  return (
    <div className="mb-4 flex gap-1 border-b">
      {tabs.map((tab) => (
        <button key={tab.id} onClick={() => onChange(tab.id)}
          className={cn('-mb-px border-b-2 px-4 py-2 text-sm font-medium', value === tab.id ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800')}>{t(tab.label)}</button>
      ))}
    </div>
  );
}

export function Pager({ meta, onPage }: { meta: any; onPage: (p: number) => void }) {
  const { t } = useI18n();
  if (!meta) return null;
  return (
    <div className="flex items-center justify-between border-t px-4 py-2 text-xs text-slate-500">
      <span>{meta.total} {t(meta.total === 1 ? 'record' : 'records')} · {t('page')} {meta.page} {t('of')} {meta.totalPages}</span>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>{t('Previous')}</Button>
        <Button size="sm" variant="secondary" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>{t('Next')}</Button>
      </div>
    </div>
  );
}

export const Th = ({ children, onClick, className }: { children?: ReactNode; onClick?: () => void; className?: string }) => (
  <th onClick={onClick} className={cn('whitespace-nowrap px-4 py-2.5 text-start text-xs font-semibold uppercase tracking-wide text-slate-500', onClick && 'cursor-pointer select-none hover:text-slate-800', className)}>{children}</th>
);
export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => <td className={cn('px-4 py-2.5 text-sm', className)}>{children}</td>;
