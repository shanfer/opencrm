import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma.service';
import { CurrentUser } from '../common/decorators';
import { AuthUser, can } from '../common/perms';

// Small id/label lookups for select boxes. Requires read permission on the target resource
// (users, stages and roles are available to any signed-in user so forms can render).
@ApiTags('lookup')
@Controller('lookup')
export class LookupController {
  constructor(private prisma: PrismaService) {}

  @Get(':resource')
  async lookup(@CurrentUser() u: AuthUser, @Param('resource') resource: string, @Query('q') q?: string, @Query('id') id?: string) {
    const org = { organizationId: u.orgId };
    const search = (fields: string[]) => (q ? { OR: fields.map((f) => ({ [f]: { contains: q, mode: 'insensitive' } })) } : {});
    const idw = id ? { id } : {};
    const guard = (perm: string) => { if (!can(u, perm, 'read')) throw new NotFoundException(); };
    let data: { id: string; label: string; extra?: any }[] = [];
    switch (resource) {
      case 'accounts': guard('accounts');
        data = (await this.prisma.account.findMany({ where: { ...org, deletedAt: null, ...idw, ...search(['name']) }, orderBy: { name: 'asc' }, take: 20, select: { id: true, name: true } })).map((a) => ({ id: a.id, label: a.name })); break;
      case 'contacts': guard('contacts');
        data = (await this.prisma.contact.findMany({ where: { ...org, deletedAt: null, ...idw, ...search(['firstName', 'lastName', 'email']) }, orderBy: { lastName: 'asc' }, take: 20, select: { id: true, firstName: true, lastName: true, accountId: true } })).map((c) => ({ id: c.id, label: `${c.firstName || ''} ${c.lastName}`.trim(), extra: { accountId: c.accountId } })); break;
      case 'leads': guard('leads');
        data = (await this.prisma.lead.findMany({ where: { ...org, deletedAt: null, ...idw, ...search(['firstName', 'lastName', 'company']) }, orderBy: { lastName: 'asc' }, take: 20, select: { id: true, firstName: true, lastName: true, company: true } })).map((l) => ({ id: l.id, label: `${l.firstName || ''} ${l.lastName}${l.company ? ' (' + l.company + ')' : ''}`.trim() })); break;
      case 'opportunities': guard('opportunities');
        data = (await this.prisma.opportunity.findMany({ where: { ...org, deletedAt: null, ...idw, ...search(['name']) }, orderBy: { name: 'asc' }, take: 20, select: { id: true, name: true, accountId: true } })).map((o) => ({ id: o.id, label: o.name, extra: { accountId: o.accountId } })); break;
      case 'campaigns': guard('campaigns');
        data = (await this.prisma.campaign.findMany({ where: { ...org, deletedAt: null, ...idw, ...search(['name']) }, orderBy: { name: 'asc' }, take: 20, select: { id: true, name: true } })).map((c) => ({ id: c.id, label: c.name })); break;
      case 'products': guard('products');
        data = (await this.prisma.product.findMany({ where: { ...org, deletedAt: null, isActive: true, ...idw, ...search(['name', 'sku']) }, orderBy: { name: 'asc' }, take: 20, select: { id: true, name: true, sku: true, price: true } })).map((p) => ({ id: p.id, label: `${p.name} (${p.sku})`, extra: { name: p.name, price: Number(p.price) } })); break;
      case 'users':
        data = (await this.prisma.user.findMany({ where: { ...org, status: 'active', ...idw, ...search(['name', 'email']) }, orderBy: { name: 'asc' }, take: 200, select: { id: true, name: true } })).map((x) => ({ id: x.id, label: x.name })); break;
      case 'stages':
        data = (await this.prisma.opportunityStage.findMany({ where: { ...org, ...idw }, orderBy: { position: 'asc' }, select: { id: true, name: true, probability: true } })).map((s) => ({ id: s.id, label: s.name, extra: { probability: s.probability } })); break;
      case 'roles':
        data = (await this.prisma.role.findMany({ where: { ...org, ...idw }, orderBy: { name: 'asc' }, select: { id: true, name: true } })).map((r) => ({ id: r.id, label: r.name })); break;
      default: throw new NotFoundException('Unknown lookup');
    }
    return { data };
  }
}
