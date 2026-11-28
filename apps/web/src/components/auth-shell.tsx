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
          <Link href="/" className="text-2xl font-bold text-brand-700">OpenCRM</Link>
          <h1 className="mt-4 text-lg font-semibold">{title}</h1>
          {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
        </div>
        <Card className="p-6">{children}</Card>
        {footer && <div className="mt-4 text-center text-sm text-slate-500">{footer}</div>}
      </div>
    </div>
  );
}
