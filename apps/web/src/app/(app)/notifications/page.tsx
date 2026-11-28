'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { cn, fmtDateTime } from '@/lib/utils';
import { Button, Card, Empty, PageHeader, Spinner } from '@/components/ui';

export default function NotificationsPage() {
  const [d, setD] = useState<any>(null); const router = useRouter();
  const load = () => api('/notifications').then(setD);
  useEffect(() => { load(); }, []);
  if (!d) return <Spinner />;
  return (
    <div>
      <PageHeader title="Notifications" actions={<Button variant="secondary" size="sm" onClick={async () => { await api('/notifications/read-all', { method: 'POST' }); load(); }}>Mark all read</Button>} />
      <Card className="divide-y">
        {d.data.length === 0 && <Empty>You are all caught up.</Empty>}
        {d.data.map((n: any) => (
          <button key={n.id} className={cn('block w-full px-4 py-3 text-start hover:bg-slate-50', !n.readAt && 'bg-brand-50')}
            onClick={async () => { await api(`/notifications/${n.id}/read`, { method: 'PATCH' }); if (n.link) router.push(n.link); else load(); }}>
            <div className="text-sm font-medium">{n.title}</div>{n.body && <div className="text-xs text-slate-500">{n.body}</div>}
            <div className="text-[11px] text-slate-400">{fmtDateTime(n.createdAt)}</div>
          </button>
        ))}
      </Card>
    </div>
  );
}
