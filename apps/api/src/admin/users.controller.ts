import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { PrismaService } from '../prisma.service';
import { AuditService } from '../common/audit.service';
import { MailService } from '../common/mail.service';
import { randomToken, sha256 } from '../common/crypto';
import { assertCan, ClientIp, CurrentUser } from '../common/decorators';
import { ALL_ACTIONS, ALL_RESOURCES, AuthUser } from '../common/perms';

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private prisma: PrismaService, private audit: AuditService, private mail: MailService) {}

  @Get()
  async list(@CurrentUser() u: AuthUser) {
    assertCan(u, 'users', 'read');
    const data = await this.prisma.user.findMany({
      where: { organizationId: u.orgId }, orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, email: true, status: true, roleId: true, role: { select: { name: true } }, lastLoginAt: true, emailVerifiedAt: true, createdAt: true },
    });
    return { data };
  }

  @Get('invitations')
  async invitations(@CurrentUser() u: AuthUser) {
    assertCan(u, 'users', 'read');
    const data = await this.prisma.invitation.findMany({ where: { organizationId: u.orgId, acceptedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } });
    return { data: data.map(({ tokenHash, ...rest }) => rest) };
  }

  @Post('invite')
  async invite(@CurrentUser() u: AuthUser, @Body() b: any, @ClientIp() ip: string) {
    assertCan(u, 'users', 'create');
    const d = z.object({ email: z.string().trim().toLowerCase().email(), roleId: z.string() }).parse(b);
    if (await this.prisma.user.findUnique({ where: { email: d.email } })) throw new BadRequestException('A user with this email already exists');
    if (!(await this.prisma.role.findFirst({ where: { id: d.roleId, organizationId: u.orgId } }))) throw new BadRequestException('Invalid role');
    const token = randomToken(32);
    const inv = await this.prisma.invitation.create({
      data: { organizationId: u.orgId, email: d.email, roleId: d.roleId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 7 * 86400_000), invitedById: u.id },
    });
    const link = `${process.env.APP_URL || 'http://localhost:3000'}/accept-invite?token=${token}`;
    await this.mail.send(d.email, `${u.orgName} invited you to OpenCRM`, `${u.name} invited you to join ${u.orgName}.\n\nAccept: ${link}\n(valid for 7 days)\n`);
    await this.audit.log(u.orgId, u.id, 'users', inv.id, 'invite', { email: d.email }, ip);
    // The link is returned to the inviting admin so it can be shared manually when SMTP is not configured.
    return { id: inv.id, email: d.email, link };
  }

  @Delete('invitations/:id')
  async revoke(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    assertCan(u, 'users', 'delete');
    await this.prisma.invitation.deleteMany({ where: { id, organizationId: u.orgId } });
    return { ok: true };
  }

  @Patch(':id')
  async update(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: any, @ClientIp() ip: string) {
    assertCan(u, 'users', 'update');
    const d = z.object({ name: z.string().trim().min(1).max(120).optional(), roleId: z.string().optional(), status: z.enum(['active', 'disabled']).optional() }).parse(b);
    const target = await this.prisma.user.findFirst({ where: { id, organizationId: u.orgId }, include: { role: true } });
    if (!target) throw new NotFoundException();
    if (d.roleId && !(await this.prisma.role.findFirst({ where: { id: d.roleId, organizationId: u.orgId } }))) throw new BadRequestException('Invalid role');
    const losingAdmin = target.role.name === 'System Administrator' && ((d.status && d.status !== 'active') || (d.roleId && d.roleId !== target.roleId));
    if (losingAdmin) {
      const admins = await this.prisma.user.count({ where: { organizationId: u.orgId, status: 'active', role: { name: 'System Administrator' } } });
      if (admins <= 1) throw new BadRequestException('At least one active System Administrator is required');
    }
    if (id === u.id && d.status === 'disabled') throw new BadRequestException('You cannot disable yourself');
    const row = await this.prisma.user.update({ where: { id }, data: d });
    if (d.status === 'disabled' || d.roleId) await this.prisma.session.deleteMany({ where: { userId: id } });
    await this.audit.log(u.orgId, u.id, 'users', id, 'update', this.audit.diff(target, row, Object.keys(d)), ip);
    return { ok: true };
  }
}

const permSchema = z.record(z.object({ actions: z.array(z.enum(ALL_ACTIONS as [string, ...string[]])), scope: z.enum(['own', 'team', 'all']) }))
  .refine((m) => Object.keys(m).every((k) => ALL_RESOURCES.includes(k)), 'Unknown resource in permissions');

@ApiTags('roles')
@Controller('roles')
export class RolesController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  @Get()
  async list(@CurrentUser() u: AuthUser) {
    assertCan(u, 'roles', 'read');
    const data = await this.prisma.role.findMany({ where: { organizationId: u.orgId }, orderBy: { name: 'asc' }, include: { _count: { select: { users: true } } } });
    return { data, resources: ALL_RESOURCES, actions: ALL_ACTIONS };
  }

  @Post()
  async create(@CurrentUser() u: AuthUser, @Body() b: any) {
    assertCan(u, 'roles', 'create');
    const d = z.object({ name: z.string().trim().min(2).max(80), description: z.string().max(255).optional(), permissions: permSchema }).parse(b);
    const row = await this.prisma.role.create({ data: { organizationId: u.orgId, name: d.name, description: d.description, permissions: d.permissions as any } });
    await this.audit.log(u.orgId, u.id, 'roles', row.id, 'create');
    return row;
  }

  @Patch(':id')
  async update(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: any) {
    assertCan(u, 'roles', 'update');
    const role = await this.prisma.role.findFirst({ where: { id, organizationId: u.orgId } });
    if (!role) throw new NotFoundException();
    if (role.name === 'System Administrator') throw new BadRequestException('The System Administrator role cannot be modified');
    const d = z.object({ description: z.string().max(255).optional(), permissions: permSchema.optional() }).parse(b);
    const row = await this.prisma.role.update({ where: { id }, data: { description: d.description, permissions: d.permissions as any } });
    await this.audit.log(u.orgId, u.id, 'roles', id, 'update', { permissions: 'changed' });
    return row;
  }

  @Delete(':id')
  async remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    assertCan(u, 'roles', 'delete');
    const role = await this.prisma.role.findFirst({ where: { id, organizationId: u.orgId }, include: { _count: { select: { users: true } } } });
    if (!role) throw new NotFoundException();
    if (role.isSystem) throw new BadRequestException('System roles cannot be deleted');
    if (role._count.users) throw new BadRequestException('Role is assigned to users');
    await this.prisma.role.delete({ where: { id } });
    return { ok: true };
  }
}

@ApiTags('teams')
@Controller('teams')
export class TeamsController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() u: AuthUser) {
    assertCan(u, 'teams', 'read');
    const teams = await this.prisma.team.findMany({ where: { organizationId: u.orgId }, orderBy: { name: 'asc' }, include: { members: true } });
    return { data: teams.map((t) => ({ ...t, memberIds: t.members.map((m) => m.userId) })) };
  }

  private async validUsers(u: AuthUser, ids: string[]) {
    const n = await this.prisma.user.count({ where: { id: { in: ids }, organizationId: u.orgId } });
    if (n !== new Set(ids).size) throw new BadRequestException('Invalid user');
  }

  @Post()
  async create(@CurrentUser() u: AuthUser, @Body() b: any) {
    assertCan(u, 'teams', 'create');
    const d = z.object({ name: z.string().trim().min(1).max(80), managerId: z.string().nullable().optional(), memberIds: z.array(z.string()).max(500).optional() }).parse(b);
    await this.validUsers(u, [...(d.memberIds || []), ...(d.managerId ? [d.managerId] : [])]);
    return this.prisma.team.create({
      data: { organizationId: u.orgId, name: d.name, managerId: d.managerId || null, members: { create: (d.memberIds || []).map((userId) => ({ userId })) } },
    });
  }

  @Patch(':id')
  async update(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: any) {
    assertCan(u, 'teams', 'update');
    const t = await this.prisma.team.findFirst({ where: { id, organizationId: u.orgId } });
    if (!t) throw new NotFoundException();
    const d = z.object({ name: z.string().trim().min(1).max(80).optional(), managerId: z.string().nullable().optional(), memberIds: z.array(z.string()).max(500).optional() }).parse(b);
    await this.validUsers(u, [...(d.memberIds || []), ...(d.managerId ? [d.managerId] : [])]);
    await this.prisma.$transaction(async (tx) => {
      await tx.team.update({ where: { id }, data: { name: d.name, managerId: d.managerId } });
      if (d.memberIds) {
        await tx.teamMember.deleteMany({ where: { teamId: id } });
        await tx.teamMember.createMany({ data: d.memberIds.map((userId) => ({ teamId: id, userId })) });
      }
    });
    return { ok: true };
  }

  @Delete(':id')
  async remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    assertCan(u, 'teams', 'delete');
    await this.prisma.team.deleteMany({ where: { id, organizationId: u.orgId } });
    return { ok: true };
  }
}
