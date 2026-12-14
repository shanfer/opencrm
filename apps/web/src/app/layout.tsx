import './globals.css';
import type { Metadata } from 'next';
import { I18nProvider } from '@/lib/i18n';
import { FeedbackHost } from '@/lib/feedback';

export const metadata: Metadata = { title: 'OpenCRM', description: 'Open-source, self-hostable CRM' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><I18nProvider>{children}<FeedbackHost /></I18nProvider></body>
    </html>
  );
}
