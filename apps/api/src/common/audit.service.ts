import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  async log(orgId: string, actorId: string | null, entity: string, entityId: string, action: string, changes?: any, ip?: string) {
    try {
      await this.prisma.auditLog.create({
        data: { organizationId: orgId, actorId, entity, entityId, action, changes: changes ?? undefined, ip },
      });
    } catch (e) { /* audit must never break the request */ }
  }

  diff(before: any, after: any, keys: string[]) {
    const out: Record<string, { from: any; to: any }> = {};
    for (const k of keys) {
      const a = before?.[k]; const b = after?.[k];
      if (JSON.stringify(a) !== JSON.stringify(b)) out[k] = { from: a ?? null, to: b ?? null };
    }
    return out;
  }
}
