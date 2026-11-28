import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class NotifyService {
  constructor(private prisma: PrismaService) {}

  async send(orgId: string, userId: string | null | undefined, n: { type: string; title: string; body?: string; link?: string }) {
    if (!userId) return;
    await this.prisma.notification.create({ data: { organizationId: orgId, userId, type: n.type, title: n.title, body: n.body, link: n.link } });
  }
}
