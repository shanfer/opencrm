import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { PrismaService } from '../prisma.service';
import { CurrencyService } from '../common/currency.service';
import { CurrentUser, assertCan } from '../common/decorators';
import { AuthUser, can, scopeFor } from '../common/perms';
import { CATALOG, FILTER_OPS } from '../lib/report-catalog';
import { runReport } from '../lib/report-engine';

const VIEW_RESOURCES = ['leads', 'accounts', 'contacts', 'opportunities', 'activities', 'campaigns', 'products'];

@ApiTags('views')
@Controller('views')
export class ViewsController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() u: AuthUser, @Query('resource') resource: string) {
    const data = await this.prisma.savedView.findMany({
      where: { organizationId: u.orgId, resource, OR: [{ userId: u.id }, { isShared: true }] }, orderBy: { name: 'asc' },
    });
    return { data: data.map((v) => ({ ...v, mine: v.userId === u.id })) };
  }

  @Post()
  async create(@CurrentUser() u: AuthUser, @Body() b: any) {
    const d = z.object({
      resource: z.enum(VIEW_RESOURCES as [string, ...string[]]), name: z.string().trim().min(1).max(80), isShared: z.boolean().optional(),
      config: z.object({ q: z.string().max(200).optional(), sort: z.string().max(40).optional(), filters: z.record(z.string().max(100)).optional() }),
    }).parse(b);
    assertCan(u, d.resource, 'read');
    return this.prisma.savedView.create({
      data: { organizationId: u.orgId, userId: u.id, resource: d.resource, name: d.name, config: d.config as any, isShared: !!d.isShared && can(u, 'reports', 'manage') },
    });
  }

  @Delete(':id')
  async remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    const v = await this.prisma.savedView.findFirst({ where: { id, organizationId: u.orgId } });
    if (!v || (v.userId !== u.id && !can(u, 'reports', 'manage'))) throw new NotFoundException();
    await this.prisma.savedView.delete({ where: { id } });
    return { ok: true };
  }
}

const configSchema = z.object({
  entity: z.enum(Object.keys(CATALOG) as [string, ...string[]]),
  groupBy: z.string().max(60).optional(),
  metric: z.enum(['count', 'sum', 'avg']),
  metricField: z.string().max(60).optional(),
  filters: z.array(z.object({ field: z.string().max(60), op: z.enum(FILTER_OPS as [string, ...string[]]), value: z.any().optional() })).max(10).optional(),
  from: z.string().max(40).optional(), to: z.string().max(40).optional(),
});

@ApiTags('reports')
@Controller('custom-reports')
export class CustomReportsController {
  constructor(private prisma: PrismaService, private currency: CurrencyService) {}

  @Get('catalog')
  catalog(@CurrentUser() u: AuthUser) {
    assertCan(u, 'reports', 'read');
    return { data: Object.entries(CATALOG).filter(([, c]) => can(u, c.perm, 'read')).map(([entity, c]) => ({ entity, groupBy: c.groupBy, numeric: c.numeric, filters: c.filters })) };
  }

  @Get()
  async list(@CurrentUser() u: AuthUser) {
    assertCan(u, 'reports', 'read');
    const data = await this.prisma.customReport.findMany({ where: { organizationId: u.orgId, OR: [{ ownerId: u.id }, { isShared: true }] }, orderBy: { name: 'asc' } });
    return { data: data.map((r) => ({ ...r, mine: r.ownerId === u.id })) };
  }

  private validate(cfg: z.infer<typeof configSchema>) {
    const c = CATALOG[cfg.entity];
    if (cfg.groupBy && !c.groupBy.some(([k]) => k === cfg.groupBy)) throw new BadRequestException('Invalid group-by field');
    if (cfg.metric !== 'count' && !c.numeric.some(([k]) => k === cfg.metricField)) throw new BadRequestException('Choose a numeric field for sum/average');
    for (const f of cfg.filters || []) if (!c.filters.some(([k]) => k === f.field)) throw new BadRequestException(`Invalid filter field: ${f.field}`);
  }

  @Post()
  async create(@CurrentUser() u: AuthUser, @Body() b: any) {
    assertCan(u, 'reports', 'read');
    const d = z.object({ name: z.string().trim().min(1).max(100), isShared: z.boolean().optional(), config: configSchema }).parse(b);
    this.validate(d.config);
    return this.prisma.customReport.create({ data: { organizationId: u.orgId, ownerId: u.id, name: d.name, config: d.config as any, isShared: !!d.isShared && can(u, 'reports', 'manage') } });
  }

  @Delete(':id')
  async remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    const r = await this.prisma.customReport.findFirst({ where: { id, organizationId: u.orgId } });
    if (!r || (r.ownerId !== u.id && !can(u, 'reports', 'manage'))) throw new NotFoundException();
    await this.prisma.customReport.delete({ where: { id } });
    return { ok: true };
  }

  @Post('run')
  async runAdhoc(@CurrentUser() u: AuthUser, @Body() b: any) {
    assertCan(u, 'reports', 'read');
    const cfg = configSchema.parse(b);
    this.validate(cfg);
    return this.execute(u, cfg);
  }

  @Get(':id/run')
  async runSaved(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    assertCan(u, 'reports', 'read');
    const r = await this.prisma.customReport.findFirst({ where: { id, organizationId: u.orgId, OR: [{ ownerId: u.id }, { isShared: true }] } });
    if (!r) throw new NotFoundException();
    const cfg = configSchema.parse(r.config);
    this.validate(cfg);
    return { ...(await this.execute(u, cfg)), title: r.name };
  }

  private async execute(u: AuthUser, cfg: z.infer<typeof configSchema>) {
    const c = CATALOG[cfg.entity];
    assertCan(u, c.perm, 'read');
    const where: any = { organizationId: u.orgId, deletedAt: null };
    const scope = scopeFor(u, c.perm, c.ownerFields);
    if (Object.keys(scope).length) where.AND = [scope];
    const from = cfg.from && new Date(cfg.from); const to = cfg.to && new Date(cfg.to);
    if ((from && !isNaN(+from)) || (to && !isNaN(+to))) where.createdAt = { ...(from && !isNaN(+from) ? { gte: from } : {}), ...(to && !isNaN(+to) ? { lte: to } : {}) };
    const rows: any[] = await (this.prisma as any)[c.model].findMany({ where, take: 20000 });

    const users = await this.prisma.user.findMany({ where: { organizationId: u.orgId }, select: { id: true, name: true } });
    const um = new Map(users.map((x) => [x.id, x.name]));
    const { base, conv } = await this.currency.converter(u.orgId);
    let stages = new Map<string, any>(); let accounts = new Map<string, string>();
    if (cfg.entity === 'opportunities') stages = new Map((await this.prisma.opportunityStage.findMany({ where: { organizationId: u.orgId } })).map((s) => [s.id, s]));
    const accIds = Array.from(new Set(rows.map((r) => r.accountId).filter(Boolean)));
    if (accIds.length) accounts = new Map((await this.prisma.account.findMany({ where: { id: { in: accIds }, organizationId: u.orgId }, select: { id: true, name: true } })).map((a) => [a.id, a.name]));

    const flat = rows.map((r) => ({
      ...r,
      ownerName: um.get(r.ownerId || r.assigneeId) || '(unassigned)',
      accountName: r.accountId ? accounts.get(r.accountId) || '(unknown)' : '(none)',
      stageName: stages.get(r.stageId)?.name, isWon: !!stages.get(r.stageId)?.isWon, isLost: !!stages.get(r.stageId)?.isLost,
      amountBase: cfg.entity === 'opportunities' ? conv(r.amount, r.currency) : undefined,
      annualRevenue: r.annualRevenue !== undefined && r.annualRevenue !== null ? Number(r.annualRevenue) : r.annualRevenue,
    }));
    const out = runReport(flat, { entity: cfg.entity, groupBy: cfg.groupBy, metric: cfg.metric, metricField: cfg.metricField, filters: cfg.filters as any });
    return { title: 'Custom report', baseCurrency: base, truncated: rows.length >= 20000, ...out };
  }
}
