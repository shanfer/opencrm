import Link from 'next/link';
import { ReactNode } from 'react';
import { Card } from './ui';
import { LanguageSwitcher } from '@/lib/i18n';

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="relative w-full max-w-md">
        <div className="absolute end-0 -top-10"><LanguageSwitcher /></div>
        <div className="mb-6 text-center">
          <Link href="/" className="inline-flex items-center gap-2.5 text-2xl font-semibold tracking-tight text-slate-900"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-lg font-bold text-white shadow-lg shadow-slate-900/25">O</span>OpenCRM</Link>
          <h1 className="mt-5 text-xl font-semibold text-slate-900">{title}</h1>
          {subtitle && <p className="text-sm text-slate-600">{subtitle}</p>}
        </div>
        <Card className="bg-white/80 p-7 shadow-glass">{children}</Card>
        {footer && <div className="mt-4 text-center text-sm text-slate-700 [&_a]:font-medium [&_a]:text-slate-900 [&_a]:underline">{footer}</div>}
      </div>
    </div>
  );
}
