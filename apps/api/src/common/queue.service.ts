import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class QueueService {
  constructor(private prisma: PrismaService) {}

  // Round-robin pick among the active members of a queue. Returns null if the queue has no active members.
  async pick(orgId: string, queueId: string): Promise<string | null> {
    const q: any = await this.prisma.leadQueue.findFirst({ where: { id: queueId, organizationId: orgId } });
    if (!q) throw new BadRequestException('Queue not found');
    const ids: string[] = Array.isArray(q.memberIds) ? q.memberIds : [];
    const active = await this.prisma.user.findMany({ where: { id: { in: ids }, organizationId: orgId, status: 'active' }, select: { id: true } });
    const ordered = ids.filter((id) => active.some((a) => a.id === id));
    if (!ordered.length) return null;
    const updated = await this.prisma.leadQueue.update({ where: { id: queueId }, data: { lastIndex: { increment: 1 } } });
    return ordered[(updated.lastIndex - 1) % ordered.length];
  }
}
