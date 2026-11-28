import { Controller, Get, NotFoundException, Param, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { PrismaService } from '../prisma.service';
import { CurrencyService } from '../common/currency.service';
import { assertCan, CurrentUser } from '../common/decorators';
import { AuthUser, can, scopeFor } from '../common/perms';
import { toCsv } from '../lib/csv';

const dateRange = (q: any, field: string) => {
  const r: any = {};
  const f = q.from && new Date(q.from); const t = q.to && new Date(q.to);
  if (f && !isNaN(f.getTime())) r.gte = f;
  if (t && !isNaN(t.getTime())) { t.setHours(23, 59, 59, 999); r.lte = t; }
  return Object.keys(r).length ? { [field]: r } : {};
};
const monthKey = (d: Date) => d.toISOString().slice(0, 7);
const r2 = (n: number) => Math.round(n * 100) / 100;

@ApiTags('analytics')
@Controller()
export class AnalyticsController {
  constructor(private prisma: PrismaService, private currency: CurrencyService) {}

  private sc(u: AuthUser, res: string, fields: string[]) {
    const s = scopeFor(u, res, fields);
    return Object.keys(s).length ? { AND: [s] } : {};
  }

  @Get('dashboard')
  async dashboard(@CurrentUser() u: AuthUser, @Query() q: any) {
    assertCan(u, 'dashboard', 'read');
    const { base, conv } = await this.currency.converter(u.orgId);
    const org = { organizationId: u.orgId, deletedAt: null };
    const z = async <T>(res: string, fn: () => Promise<T>, fallback: T): Promise<T> => (can(u, res, 'read') ? fn() : fallback);

    const leadsW: any = { ...org, ...this.sc(u, 'leads', ['ownerId']), ...dateRange(q, 'createdAt') };
    const oppBase: any = { ...org, ...this.sc(u, 'opportunities', ['ownerId']) };
    const actW: any = { ...org, ...this.sc(u, 'activities', ['assigneeId', 'createdById']) };

    const [totalLeads, qualifiedLeads, convertedLeads, accounts, contacts] = await Promise.all([
      z('leads', () => this.prisma.lead.count({ where: leadsW }), 0),
      z('leads', () => this.prisma.lead.count({ where: { ...leadsW, status: 'Qualified' } }), 0),
      z('leads', () => this.prisma.lead.count({ where: { ...leadsW, convertedAt: { not: null } } }), 0),
      z('accounts', () => this.prisma.account.count({ where: { ...org, ...this.sc(u, 'accounts', ['ownerId']), ...dateRange(q, 'createdAt') } }), 0),
      z('contacts', () => this.prisma.contact.count({ where: { ...org, ...this.sc(u, 'contacts', ['ownerId']), ...dateRange(q, 'createdAt') } }), 0),
    ]);

    // Money is summed per currency in the database, then converted to the base currency.
    const agg = async (where: any) => {
      const rows: any[] = await (this.prisma.opportunity as any).groupBy({ by: ['currency'], where, _sum: { amount: true }, _count: true });
      return { count: rows.reduce((a, r) => a + r._count, 0), amount: r2(rows.reduce((a, r) => a + conv(r._sum.amount, r.currency), 0)) };
    };
    const none = { count: 0, amount: 0 };
    const [open, won, lost] = await Promise.all([
      z('opportunities', () => agg({ ...oppBase, stage: { isWon: false, isLost: false } }), none),
      z('opportunities', () => agg({ ...oppBase, stage: { isWon: true }, ...dateRange(q, 'closedAt') }), none),
      z('opportunities', () => agg({ ...oppBase, stage: { isLost: true }, ...dateRange(q, 'closedAt') }), none),
    ]);

    const stages = await this.prisma.opportunityStage.findMany({ where: { organizationId: u.orgId }, orderBy: { position: 'asc' } });
    const byStageRaw: any[] = await z('opportunities', () => (this.prisma.opportunity as any).groupBy({ by: ['stageId', 'currency'], where: oppBase, _sum: { amount: true }, _count: true }), [] as any[]);
    const pipelineByStage = stages.map((s) => {
      const rs = byStageRaw.filter((x) => x.stageId === s.id);
      return { stage: s.name, count: rs.reduce((a, r) => a + r._count, 0), amount: r2(rs.reduce((a, r) => a + conv(r._sum.amount, r.currency), 0)) };
    });

    const since = new Date(); since.setMonth(since.getMonth() - 11); since.setDate(1); since.setHours(0, 0, 0, 0);
    const wonRows: any[] = await z('opportunities', () => this.prisma.opportunity.findMany({ where: { ...oppBase, stage: { isWon: true }, closedAt: { gte: since } }, select: { amount: true, currency: true, closedAt: true, ownerId: true } }), [] as any[]);
    const months: Record<string, number> = {};
    for (let i = 0; i < 12; i++) { const d = new Date(since); d.setMonth(since.getMonth() + i); months[monthKey(d)] = 0; }
    wonRows.forEach((r: any) => { const k = monthKey(r.closedAt); if (k in months) months[k] += conv(r.amount, r.currency); });
    const monthlyRevenue = Object.entries(months).map(([month, revenue]) => ({ month, revenue: r2(revenue) }));

    const srcRaw: any[] = await z('leads', () => (this.prisma.lead as any).groupBy({ by: ['source'], where: leadsW, _count: true }), [] as any[]);
    const leadsBySource = srcRaw.map((r: any) => ({ source: r.source || 'Unknown', count: r._count }));

    const recentActivities = await z('activities', () => this.prisma.activity.findMany({ where: actW, orderBy: { createdAt: 'desc' }, take: 8 }), [] as any[]);
    const upcomingTasks = await z('activities', () => this.prisma.activity.findMany({
      where: { ...org, assigneeId: u.id, status: { in: ['Open', 'In Progress'] } }, orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }], take: 8,
    }), [] as any[]);

    const perfMap: Record<string, number> = {};
    wonRows.forEach((r: any) => { if (r.ownerId) perfMap[r.ownerId] = (perfMap[r.ownerId] || 0) + conv(r.amount, r.currency); });
    const owners = await this.prisma.user.findMany({ where: { id: { in: Object.keys(perfMap) }, organizationId: u.orgId }, select: { id: true, name: true } });
    const salesPerformance = Object.entries(perfMap).map(([id, amount]) => ({ name: owners.find((o) => o.id === id)?.name || 'Unknown', amount: r2(amount) })).sort((a, b) => b.amount - a.amount).slice(0, 10);

    return {
      baseCurrency: base,
      kpis: {
        totalLeads, qualifiedLeads, convertedLeads, accounts, contacts,
        openOpportunities: open.count, pipelineValue: open.amount, wonDeals: won.count, wonValue: won.amount, lostDeals: lost.count, lostValue: lost.amount,
      },
      pipelineByStage, monthlyRevenue, leadsBySource, salesPerformance, recentActivities, upcomingTasks,
    };
  }

  // ---------- reports ----------
  @Get('reports/:type')
  async report(@CurrentUser() u: AuthUser, @Param('type') type: string, @Query() q: any, @Res() res: Response) {
    assertCan(u, 'reports', 'read');
    const rep = await this.build(u, type, q);
    if (q.format === 'csv') {
      assertCan(u, 'reports', 'export');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="report-${type}.csv"`);
      res.send(toCsv(rep.columns, rep.rows));
      return;
    }
    res.json(rep);
  }

  private async userNames(orgId: string) {
    const us = await this.prisma.user.findMany({ where: { organizationId: orgId }, select: { id: true, name: true } });
    return new Map(us.map((x) => [x.id, x.name]));
  }

  private async build(u: AuthUser, type: string, q: any) {
    const org = { organizationId: u.orgId, deletedAt: null };
    const names = await this.userNames(u.orgId);
    const { base, conv } = await this.currency.converter(u.orgId);
    const nm = (id?: string | null) => (id ? names.get(id) || 'Unknown' : 'Unassigned');
    const leadsW: any = { ...org, ...this.sc(u, 'leads', ['ownerId']), ...dateRange(q, 'createdAt') };
    const oppW: any = { ...org, ...this.sc(u, 'opportunities', ['ownerId']) };
    const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);

    switch (type) {
      case 'leads': {
        assertCan(u, 'leads', 'read');
        const rows = await this.prisma.lead.findMany({ where: leadsW, select: { status: true, source: true, ownerId: true } });
        const tally = (f: (r: any) => string, dim: string) => {
          const m: Record<string, number> = {}; rows.forEach((r) => { const k = f(r); m[k] = (m[k] || 0) + 1; });
          return Object.entries(m).map(([name, count]) => ({ dimension: dim, name, count }));
        };
        const out = [...tally((r) => r.status, 'Status'), ...tally((r) => r.source || 'Unknown', 'Source'), ...tally((r) => nm(r.ownerId), 'Owner')];
        return { title: 'Lead report', columns: [{ key: 'dimension', label: 'Dimension' }, { key: 'name', label: 'Value' }, { key: 'count', label: 'Leads' }], rows: out, chart: { x: 'name', y: 'count', filter: { dimension: 'Status' } } };
      }
      case 'conversion': {
        assertCan(u, 'leads', 'read');
        const rows = await this.prisma.lead.findMany({ where: leadsW, select: { source: true, convertedAt: true } });
        const m: Record<string, { leads: number; converted: number }> = {};
        rows.forEach((r) => { const k = r.source || 'Unknown'; m[k] ||= { leads: 0, converted: 0 }; m[k].leads++; if (r.convertedAt) m[k].converted++; });
        const out = Object.entries(m).map(([source, v]) => ({ source, leads: v.leads, converted: v.converted, rate: pct(v.converted, v.leads) }));
        const tot = rows.length, conv2 = rows.filter((r) => r.convertedAt).length;
        out.push({ source: 'TOTAL', leads: tot, converted: conv2, rate: pct(conv2, tot) });
        return { title: 'Lead conversion rates', columns: [{ key: 'source', label: 'Source' }, { key: 'leads', label: 'Leads' }, { key: 'converted', label: 'Converted' }, { key: 'rate', label: 'Conversion %' }], rows: out, chart: { x: 'source', y: 'rate' } };
      }
      case 'opportunities': {
        assertCan(u, 'opportunities', 'read');
        const stages = await this.prisma.opportunityStage.findMany({ where: { organizationId: u.orgId }, orderBy: { position: 'asc' } });
        const rows = await this.prisma.opportunity.findMany({ where: { ...oppW, ...dateRange(q, 'createdAt') }, select: { stageId: true, amount: true, currency: true, probability: true } });
        const out = stages.map((s) => {
          const r = rows.filter((x) => x.stageId === s.id);
          return { stage: s.name, count: r.length, amount: r2(r.reduce((a, x) => a + conv(x.amount, x.currency), 0)), weighted: r2(r.reduce((a, x) => a + conv(x.amount, x.currency) * (x.probability / 100), 0)) };
        });
        return { title: `Opportunities by stage (${base})`, columns: [{ key: 'stage', label: 'Stage' }, { key: 'count', label: 'Count' }, { key: 'amount', label: `Amount (${base})` }, { key: 'weighted', label: `Weighted (${base})` }], rows: out, chart: { x: 'stage', y: 'amount' } };
      }
      case 'sales': {
        assertCan(u, 'opportunities', 'read');
        const rows = await this.prisma.opportunity.findMany({ where: { ...oppW, ...dateRange(q, 'closedAt'), stage: { OR: [{ isWon: true }, { isLost: true }] } }, select: { ownerId: true, amount: true, currency: true, stage: { select: { isWon: true } } } });
        const m: Record<string, any> = {};
        rows.forEach((r) => {
          const k = nm(r.ownerId); m[k] ||= { owner: k, won: 0, wonAmount: 0, lost: 0, lostAmount: 0 };
          const a = conv(r.amount, r.currency);
          if (r.stage.isWon) { m[k].won++; m[k].wonAmount += a; } else { m[k].lost++; m[k].lostAmount += a; }
        });
        const out = Object.values(m).map((r: any) => ({ ...r, wonAmount: r2(r.wonAmount), lostAmount: r2(r.lostAmount), winRate: pct(r.won, r.won + r.lost) }));
        return { title: `Sales report (${base})`, columns: [{ key: 'owner', label: 'Owner' }, { key: 'won', label: 'Won' }, { key: 'wonAmount', label: 'Won amount' }, { key: 'lost', label: 'Lost' }, { key: 'lostAmount', label: 'Lost amount' }, { key: 'winRate', label: 'Win rate %' }], rows: out, chart: { x: 'owner', y: 'wonAmount' } };
      }
      case 'revenue': {
        assertCan(u, 'opportunities', 'read');
        const rows = await this.prisma.opportunity.findMany({ where: { ...oppW, ...dateRange(q, 'closedAt'), stage: { isWon: true } }, select: { amount: true, currency: true, closedAt: true } });
        const m: Record<string, { deals: number; revenue: number }> = {};
        rows.forEach((r) => { const k = monthKey(r.closedAt || new Date()); m[k] ||= { deals: 0, revenue: 0 }; m[k].deals++; m[k].revenue += conv(r.amount, r.currency); });
        const out = Object.entries(m).sort(([a], [b]) => a.localeCompare(b)).map(([month, v]) => ({ month, deals: v.deals, revenue: r2(v.revenue) }));
        return { title: `Revenue by month (${base})`, columns: [{ key: 'month', label: 'Month' }, { key: 'deals', label: 'Deals' }, { key: 'revenue', label: `Revenue (${base})` }], rows: out, chart: { x: 'month', y: 'revenue' } };
      }
      case 'activities': {
        assertCan(u, 'activities', 'read');
        const rows = await this.prisma.activity.findMany({ where: { ...org, ...this.sc(u, 'activities', ['assigneeId', 'createdById']), ...dateRange(q, 'createdAt') }, select: { type: true, status: true, assigneeId: true } });
        const m: Record<string, any> = {};
        rows.forEach((r) => { const k = `${r.type}|${nm(r.assigneeId)}`; m[k] ||= { type: r.type, assignee: nm(r.assigneeId), open: 0, completed: 0, other: 0 };
          if (r.status === 'Completed') m[k].completed++; else if (r.status === 'Open' || r.status === 'In Progress') m[k].open++; else m[k].other++; });
        return { title: 'Activity report', columns: [{ key: 'type', label: 'Type' }, { key: 'assignee', label: 'Assignee' }, { key: 'open', label: 'Open' }, { key: 'completed', label: 'Completed' }, { key: 'other', label: 'Cancelled' }], rows: Object.values(m), chart: { x: 'type', y: 'completed' } };
      }
      case 'performance': {
        assertCan(u, 'opportunities', 'read');
        const [leads, opps, acts] = await Promise.all([
          this.prisma.lead.findMany({ where: leadsW, select: { ownerId: true, convertedAt: true } }),
          this.prisma.opportunity.findMany({ where: { ...oppW, stage: { isWon: true }, ...dateRange(q, 'closedAt') }, select: { ownerId: true, amount: true, currency: true } }),
          this.prisma.activity.findMany({ where: { ...org, status: 'Completed', ...this.sc(u, 'activities', ['assigneeId', 'createdById']), ...dateRange(q, 'completedAt') }, select: { assigneeId: true } }),
        ]);
        const m: Record<string, any> = {};
        const row = (id?: string | null) => (m[nm(id)] ||= { user: nm(id), leads: 0, converted: 0, wonDeals: 0, wonAmount: 0, completedActivities: 0 });
        leads.forEach((l) => { const r = row(l.ownerId); r.leads++; if (l.convertedAt) r.converted++; });
        opps.forEach((o) => { const r = row(o.ownerId); r.wonDeals++; r.wonAmount += conv(o.amount, o.currency); });
        acts.forEach((a) => { row(a.assigneeId).completedActivities++; });
        Object.values(m).forEach((r: any) => (r.wonAmount = r2(r.wonAmount)));
        return { title: `Sales performance (${base})`, columns: [{ key: 'user', label: 'User' }, { key: 'leads', label: 'Leads' }, { key: 'converted', label: 'Converted' }, { key: 'wonDeals', label: 'Won deals' }, { key: 'wonAmount', label: 'Won amount' }, { key: 'completedActivities', label: 'Activities done' }], rows: Object.values(m), chart: { x: 'user', y: 'wonAmount' } };
      }
      default: throw new NotFoundException('Unknown report');
    }
  }

  // ---------- global search ----------
  @Get('search')
  async search(@CurrentUser() u: AuthUser, @Query('q') q?: string) {
    const term = (q || '').trim();
    if (term.length < 2) return { data: [] };
    const like = (fields: string[]) => ({ OR: fields.map((f) => ({ [f]: { contains: term, mode: 'insensitive' } })) });
    const org = { organizationId: u.orgId, deletedAt: null };
    const out: any[] = [];
    const jobs: Promise<void>[] = [];
    if (can(u, 'leads', 'read')) jobs.push(this.prisma.lead.findMany({ where: { ...org, AND: [scopeFor(u, 'leads', ['ownerId']), like(['firstName', 'lastName', 'company', 'email'])] }, take: 5 }).then((r) => r.forEach((x) => out.push({ type: 'Lead', id: x.id, title: `${x.firstName || ''} ${x.lastName}`.trim(), subtitle: x.company || x.email, href: `/leads/${x.id}` }))));
    if (can(u, 'accounts', 'read')) jobs.push(this.prisma.account.findMany({ where: { ...org, ...like(['name', 'website']) }, take: 5 }).then((r) => r.forEach((x) => out.push({ type: 'Account', id: x.id, title: x.name, subtitle: x.industry, href: `/accounts/${x.id}` }))));
    if (can(u, 'contacts', 'read')) jobs.push(this.prisma.contact.findMany({ where: { ...org, ...like(['firstName', 'lastName', 'email']) }, take: 5 }).then((r) => r.forEach((x) => out.push({ type: 'Contact', id: x.id, title: `${x.firstName || ''} ${x.lastName}`.trim(), subtitle: x.email, href: `/contacts/${x.id}` }))));
    if (can(u, 'opportunities', 'read')) jobs.push(this.prisma.opportunity.findMany({ where: { ...org, AND: [scopeFor(u, 'opportunities', ['ownerId']), like(['name'])] }, take: 5 }).then((r) => r.forEach((x) => out.push({ type: 'Opportunity', id: x.id, title: x.name, subtitle: `${x.currency} ${Number(x.amount).toLocaleString()}`, href: `/opportunities/${x.id}` }))));
    await Promise.all(jobs);
    return { data: out };
  }
}
