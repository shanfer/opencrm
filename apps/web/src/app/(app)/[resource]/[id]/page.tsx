'use client';
import { notFound, useParams } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { RESOURCES } from '@/lib/resources';
import { RecordDetail } from '@/components/record-detail';
import { ErrorBox } from '@/components/ui';

export default function DetailPage() {
  const { resource, id } = useParams<{ resource: string; id: string }>();
  const { can } = useAuth();
  const res = RESOURCES[resource];
  if (!res) notFound();
  if (!can(res.perm, 'read')) return <ErrorBox error="You do not have access to this section." />;
  return <RecordDetail res={res} id={id} />;
}
