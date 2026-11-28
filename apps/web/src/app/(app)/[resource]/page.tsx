'use client';
import Link from 'next/link';
import { notFound, useParams } from 'next/navigation';
import { KanbanSquare } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { RESOURCES } from '@/lib/resources';
import { ResourceList } from '@/components/resource-list';
import { Button, ErrorBox, PageHeader } from '@/components/ui';

export default function ResourcePage() {
  const { resource } = useParams<{ resource: string }>();
  const { can } = useAuth();
  const res = RESOURCES[resource];
  if (!res) notFound();
  if (!can(res.perm, 'read')) return <ErrorBox error="You do not have access to this section." />;
  return (
    <div>
      <PageHeader title={res.label} actions={res.key === 'opportunities' ? <Link href="/opportunities/board"><Button variant="secondary" size="sm"><KanbanSquare className="h-3.5 w-3.5" />Pipeline board</Button></Link> : undefined} />
      <ResourceList res={res} />
    </div>
  );
}
