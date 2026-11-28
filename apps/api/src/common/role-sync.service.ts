import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { defaultRoles } from './perms';

// New releases add permission resources. This adds any missing resource keys to the built-in roles
// (never changes entries that already exist, so admin customisations are preserved).
@Injectable()
export class RoleSyncService implements OnModuleInit {
  private log = new Logger('RoleSync');
  constructor(private prisma: PrismaService) {}

  async onModuleInit() {
    try {
      const defaults = new Map(defaultRoles().map((r) => [r.name, r.permissions]));
      const roles = await this.prisma.role.findMany({ where: { isSystem: true } });
      for (const r of roles) {
        const def = defaults.get(r.name);
        if (!def) continue;
        const cur: any = r.permissions || {};
        let changed = false;
        for (const [k, v] of Object.entries(def)) if (!cur[k]) { cur[k] = v; changed = true; }
        if (changed) { await this.prisma.role.update({ where: { id: r.id }, data: { permissions: cur } }); this.log.log(`Added new permissions to role "${r.name}"`); }
      }
    } catch (e: any) { this.log.warn(`Role sync skipped: ${e?.message}`); }
  }
}
