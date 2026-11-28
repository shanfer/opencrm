import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { PrismaService } from '../prisma.service';
import { CrudService } from '../crud/crud.service';
import { assertCan, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/perms';

@ApiTags('campaigns')
@Controller('campaigns')
export class CampaignsController {
  constructor(private prisma: PrismaService, private crud: CrudService) {}

  @Get(':id/members')
  async members(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    await this.crud.get('campaigns', u, id);
    const members = await this.prisma.campaignMember.findMany({ where: { campaignId: id }, orderBy: { createdAt: 'desc' }, take: 1000 });
    const leadIds = members.filter((m) => m.memberType === 'leads').map((m) => m.memberId);
    const contactIds = members.filter((m) => m.memberType === 'contacts').map((m) => m.memberId);
    const [leads, contacts] = await Promise.all([
      this.prisma.lead.findMany({ where: { id: { in: leadIds }, organizationId: u.orgId }, select: { id: true, firstName: true, lastName: true, email: true } }),
      this.prisma.contact.findMany({ where: { id: { in: contactIds }, organizationId: u.orgId }, select: { id: true, firstName: true, lastName: true, email: true } }),
    ]);
    const map = new Map<string, any>([...leads, ...contacts].map((x) => [x.id, x]));
    return { data: members.map((m) => { const x = map.get(m.memberId); return { ...m, name: x ? `${x.firstName || ''} ${x.lastName}`.trim() : '(deleted)', email: x?.email }; }) };
  }

  @Post(':id/members')
  async addMembers(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: any) {
    assertCan(u, 'campaigns', 'update');
    await this.crud.get('campaigns', u, id);
    const d = z.object({ memberType: z.enum(['leads', 'contacts']), ids: z.array(z.string()).min(1).max(1000) }).parse(b);
    const model: any = d.memberType === 'leads' ? this.prisma.lead : this.prisma.contact;
    const valid = await model.findMany({ where: { id: { in: d.ids }, organizationId: u.orgId, deletedAt: null }, select: { id: true } });
    if (!valid.length) throw new BadRequestException('No valid records');
    const r = await this.prisma.campaignMember.createMany({ data: valid.map((v: any) => ({ campaignId: id, memberType: d.memberType, memberId: v.id })), skipDuplicates: true });
    return { added: r.count };
  }

  @Patch(':id/members/:memberId')
  async updateMember(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('memberId') memberId: string, @Body() b: any) {
    assertCan(u, 'campaigns', 'update');
    await this.crud.get('campaigns', u, id);
    const d = z.object({ status: z.enum(['Sent', 'Responded', 'Converted', 'Bounced', 'Unsubscribed']) }).parse(b);
    const m = await this.prisma.campaignMember.findFirst({ where: { id: memberId, campaignId: id } });
    if (!m) throw new NotFoundException();
    return this.prisma.campaignMember.update({ where: { id: memberId }, data: { status: d.status, respondedAt: d.status === 'Responded' ? new Date() : m.respondedAt } });
  }

  @Delete(':id/members/:memberId')
  async removeMember(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('memberId') memberId: string) {
    assertCan(u, 'campaigns', 'update');
    await this.crud.get('campaigns', u, id);
    await this.prisma.campaignMember.deleteMany({ where: { id: memberId, campaignId: id } });
    return { ok: true };
  }

  @Get(':id/performance')
  async performance(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    const c: any = await this.crud.get('campaigns', u, id);
    const members = await this.prisma.campaignMember.findMany({ where: { campaignId: id } });
    const byStatus: Record<string, number> = {};
    members.forEach((m) => (byStatus[m.status] = (byStatus[m.status] || 0) + 1));
    const leadIds = members.filter((m) => m.memberType === 'leads').map((m) => m.memberId);
    const convertedLeads = leadIds.length ? await this.prisma.lead.count({ where: { id: { in: leadIds }, organizationId: u.orgId, convertedAt: { not: null } } }) : 0;
    const won = await this.prisma.opportunity.aggregate({
      where: { organizationId: u.orgId, campaignId: id, deletedAt: null, stage: { isWon: true } }, _sum: { amount: true }, _count: true,
    });
    const revenue = Number(won._sum.amount || 0);
    const cost = Number(c.actualCost || 0);
    return {
      members: members.length, byStatus, responded: (byStatus['Responded'] || 0) + (byStatus['Converted'] || 0),
      convertedLeads, wonOpportunities: won._count, wonRevenue: revenue,
      expectedRevenue: Number(c.expectedRevenue || 0), budget: Number(c.budget || 0), actualCost: cost,
      roi: cost > 0 ? Math.round(((revenue - cost) / cost) * 1000) / 10 : null,
    };
  }
}
