import { BadRequestException, Body, Controller, Get, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { PrismaService } from '../prisma.service';
import { CurrencyService } from '../common/currency.service';
import { assertCan, CurrentUser } from '../common/decorators';
import { AuthUser, scopeFor } from '../common/perms';
import { currentQuarter, forecastCategory, monthsOf, periodRange } from '../lib/forecast';

const r2 = (n: number) => Math.round(n * 100) / 100;

@ApiTags('forecast')
@Controller()
export class ForecastController {
  constructor(private prisma: PrismaService, private currency: CurrencyService) {}

  private range(period: string) {
    try { return periodRange(period); } catch (e: any) { throw new BadRequestException(e.message); }
  }

  @Get('forecast')
  async forecast(@CurrentUser() u: AuthUser, @Query('period') periodRaw?: string) {
    assertCan(u, 'forecast', 'read'); assertCan(u, 'opportunities', 'read');
    const period = periodRaw || currentQuarter();
    const { start, end } = this.range(period);
    const { base, conv } = await this.currency.converter(u.orgId);

    const baseWhere: any = { organizationId: u.orgId, deletedAt: null };
    const scope = scopeFor(u, 'forecast', ['ownerId']);
    if (Object.keys(scope).length) baseWhere.AND = [scope];
    const [open, won] = await Promise.all([
      this.prisma.opportunity.findMany({ where: { ...baseWhere, stage: { isWon: false, isLost: false }, expectedCloseDate: { gte: start, lte: end } }, select: { ownerId: true, amount: true, currency: true, probability: true }, take: 20000 }),
      this.prisma.opportunity.findMany({ where: { ...baseWhere, stage: { isWon: true }, closedAt: { gte: start, lte: end } }, select: { ownerId: true, amount: true, currency: true }, take: 20000 }),
    ]);

    const quotas = await this.prisma.quota.findMany({ where: { organizationId: u.orgId, period: { in: [period, ...monthsOf(period)] } } });
    const quotaOf = (userId: string) => {
      const mine = quotas.filter((q) => q.userId === userId);
      const direct = mine.find((q) => q.period === period);
      return direct ? Number(direct.amount) : mine.reduce((a, q) => a + Number(q.amount), 0);
    };

    const rows = new Map<string, any>();
    const row = (id: string | null) => {
      const key = id || '_none';
      if (!rows.has(key)) rows.set(key, { userId: id, closed: 0, commit: 0, bestCase: 0, pipeline: 0, weighted: 0, openCount: 0, wonCount: 0 });
      return rows.get(key);
    };
    won.forEach((o) => { const r = row(o.ownerId); r.closed += conv(o.amount, o.currency); r.wonCount++; });
    open.forEach((o) => {
      const r = row(o.ownerId); const a = conv(o.amount, o.currency); const cat = forecastCategory(o.probability, false, false);
      if (cat === 'Commit') r.commit += a; else if (cat === 'Best Case') r.bestCase += a; else r.pipeline += a;
      r.weighted += a * (o.probability / 100); r.openCount++;
    });
    // include users that only have a quota
    quotas.forEach((q) => { if (Object.keys(scope).length === 0 || u.id === q.userId || (u.teamUserIds || []).includes(q.userId)) row(q.userId); });

    const ids = Array.from(rows.keys()).filter((k) => k !== '_none');
    const users = await this.prisma.user.findMany({ where: { id: { in: ids }, organizationId: u.orgId }, select: { id: true, name: true } });
    const nm = new Map(users.map((x) => [x.id, x.name]));
    const out = Array.from(rows.values()).map((r) => {
      const quota = r.userId ? quotaOf(r.userId) : 0;
      return {
        ...r, name: r.userId ? nm.get(r.userId) || 'Unknown' : 'Unassigned', quota,
        forecast: r2(r.closed + r.commit), bestCaseForecast: r2(r.closed + r.commit + r.bestCase),
        attainment: quota > 0 ? r2((r.closed / quota) * 100) : null, forecastAttainment: quota > 0 ? r2(((r.closed + r.commit) / quota) * 100) : null,
        closed: r2(r.closed), commit: r2(r.commit), bestCase: r2(r.bestCase), pipeline: r2(r.pipeline), weighted: r2(r.weighted),
      };
    }).sort((a, b) => b.closed - a.closed);
    const sum = (k: string) => r2(out.reduce((a, r) => a + (r as any)[k], 0));
    const totals = { quota: sum('quota'), closed: sum('closed'), commit: sum('commit'), bestCase: sum('bestCase'), pipeline: sum('pipeline'), weighted: sum('weighted'), forecast: sum('forecast'), bestCaseForecast: sum('bestCaseForecast') };
    return { period, start, end, baseCurrency: base, rows: out, totals: { ...totals, attainment: totals.quota > 0 ? r2((totals.closed / totals.quota) * 100) : null } };
  }

  @Get('quotas')
  async quotas(@CurrentUser() u: AuthUser, @Query('period') period: string) {
    assertCan(u, 'forecast', 'manage');
    this.range(period);
    const rows = await this.prisma.quota.findMany({ where: { organizationId: u.orgId, period } });
    const users = await this.prisma.user.findMany({ where: { organizationId: u.orgId, status: 'active' }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
    return { data: users.map((x) => ({ userId: x.id, name: x.name, amount: Number(rows.find((r) => r.userId === x.id)?.amount || 0) })) };
  }

  @Put('quotas')
  async setQuotas(@CurrentUser() u: AuthUser, @Body() b: any) {
    assertCan(u, 'forecast', 'manage');
    const d = z.object({ period: z.string(), items: z.array(z.object({ userId: z.string(), amount: z.preprocess(Number, z.number().min(0).max(1e12)) })).max(500) }).parse(b);
    this.range(d.period);
    const n = await this.prisma.user.count({ where: { id: { in: d.items.map((i) => i.userId) }, organizationId: u.orgId } });
    if (n !== new Set(d.items.map((i) => i.userId)).size) throw new BadRequestException('Invalid user');
    for (const i of d.items) {
      const amount = Number(i.amount);
      if (amount > 0) await this.prisma.quota.upsert({ where: { organizationId_userId_period: { organizationId: u.orgId, userId: i.userId, period: d.period } }, create: { organizationId: u.orgId, userId: i.userId, period: d.period, amount }, update: { amount } });
      else await this.prisma.quota.deleteMany({ where: { organizationId: u.orgId, userId: i.userId, period: d.period } });
    }
    return { ok: true };
  }
}
