import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma.service';
import { sha256 } from './crypto';
import { IS_PUBLIC } from './decorators';
import { AuthUser, PermMap } from './perms';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private prisma: PrismaService, private reflector: Reflector) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    const req = ctx.switchToHttp().getRequest();
    const sid = req.cookies?.sid;
    const deny = () => {
      if (isPublic) return true;
      throw new UnauthorizedException('Not authenticated');
    };
    if (!sid) return deny();

    const session = await this.prisma.session.findUnique({
      where: { tokenHash: sha256(sid) },
      include: { user: { include: { role: true, organization: true } } },
    });
    if (!session || session.expiresAt < new Date() || session.user.status !== 'active') return deny();

    const u = session.user;
    const perms = u.role.permissions as unknown as PermMap;
    let teamUserIds: string[] = [u.id];
    if (Object.values(perms).some((e) => e.scope === 'team')) {
      const mine = await this.prisma.team.findMany({
        where: { organizationId: u.organizationId, OR: [{ managerId: u.id }, { members: { some: { userId: u.id } } }] },
        select: { id: true },
      });
      if (mine.length) {
        const members = await this.prisma.teamMember.findMany({
          where: { teamId: { in: mine.map((t) => t.id) } },
          select: { userId: true },
        });
        teamUserIds = Array.from(new Set([u.id, ...members.map((m) => m.userId)]));
      }
    }
    const user: AuthUser = {
      id: u.id, orgId: u.organizationId, orgName: u.organization.name, name: u.name, email: u.email,
      roleId: u.roleId, roleName: u.role.name, perms, teamUserIds, emailVerified: !!u.emailVerifiedAt,
    };
    req.user = user;
    return true;
  }
}
