import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { PrismaService } from '../prisma.service';
import { AuditService } from '../common/audit.service';
import { assertCan, CurrentUser } from '../common/decorators';
import { AuthUser, can, scopeFor } from '../common/perms';
import { findDuplicateGroups, normDomain, normEmail, normName, normPhone } from '../lib/dedupe';
import { scoreLead } from '../lib/lead-score';

const full = (r: any) => `${r.firstName || ''} ${r.lastName || ''}`.trim();
const CFG: Record<string, { model: string; perm: string; label: (r: any) => string; sub: (r: any) => string; keys: ((r: any) => string | null)[] }> = {
  leads: {
    model: 'lead', perm: 'leads', label: full, sub: (r) => r.company || r.email || '',
    keys: [(r) => normEmail(r.email), (r) => normPhone(r.phone), (r) => { const n = normName(full(r)); const c = normName(r.company); return n && c ? `${n}|${c}` : null; }],
  },
  contacts: {
    model: 'contact', perm: 'contacts', label: full, sub: (r) => r.email || r.jobTitle || '',
    keys: [(r) => normEmail(r.email), (r) => normPhone(r.phone), (r) => { const n = normName(full(r)); return n && r.accountId ? `${n}|${r.accountId}` : null; }],
  },
  accounts: {
    model: 'account', perm: 'accounts', label: (r) => r.name, sub: (r) => r.website || r.city || '',
    keys: [(r) => normName(r.name), (r) => normDomain(r.website), (r) => normPhone(r.phone)],
  },
};

@ApiTags('duplicates')
@Controller('duplicates')
export class DuplicatesController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  private cfg(resource: string) { const c = CFG[resource]; if (!c) throw new NotFoundException('Unknown resource'); return c; }
  private visible(u: AuthUser, perm: string) {
    const w: any = { organizationId: u.orgId, deletedAt: null };
    const s = scopeFor(u, perm, ['ownerId']); if (Object.keys(s).length) w.AND = [s];
    return w;
  }

  // Warn-before-create check used by the UI
  @Get('check')
  async check(@CurrentUser() u: AuthUser, @Query() q: any) {
    const c = this.cfg(q.resource);
    assertCan(u, c.perm, 'read');
    const or: any[] = [];
    const email = normEmail(q.email); const phone = normPhone(q.phone);
    if (q.resource !== 'accounts') {
      if (email) or.push({ email: { equals: email, mode: 'insensitive' } });
      if (phone) or.push({ phone: { contains: phone } });
      if (q.lastName) or.push({ lastName: { equals: String(q.lastName), mode: 'insensitive' }, ...(q.firstName ? { firstName: { equals: String(q.firstName), mode: 'insensitive' } } : {}), ...(q.resource === 'leads' && q.company ? { company: { equals: String(q.company), mode: 'insensitive' } } : {}) });
    } else if (q.name) or.push({ name: { contains: String(q.name).trim(), mode: 'insensitive' } });
    if (!or.length) return { data: [] };
    const rows = await (this.prisma as any)[c.model].findMany({ where: { ...this.visible(u, c.perm), OR: or }, take: 5 });
    return { data: rows.map((r: any) => ({ id: r.id, label: c.label(r), sub: c.sub(r), href: `/${q.resource}/${r.id}` })) };
  }

  @Get(':resource')
  async groups(@CurrentUser() u: AuthUser, @Param('resource') resource: string) {
    const c = this.cfg(resource);
    assertCan(u, 'duplicates', 'read'); assertCan(u, c.perm, 'read');
    const rows: any[] = await (this.prisma as any)[c.model].findMany({ where: this.visible(u, c.perm), take: 20000, orderBy: { createdAt: 'asc' } });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const groups = findDuplicateGroups(rows, c.keys).slice(0, 100);
    return {
      data: groups.map((ids) => ({
        ids,
        records: ids.map((id) => { const r = byId.get(id); return { id, label: c.label(r), sub: c.sub(r), email: r.email || null, phone: r.phone || null, createdAt: r.createdAt }; }),
      })),
    };
  }

  @Post(':resource/merge')
  async merge(@CurrentUser() u: AuthUser, @Param('resource') resource: string, @Body() b: any) {
    const c = this.cfg(resource);
    assertCan(u, 'duplicates', 'update'); assertCan(u, c.perm, 'update'); assertCan(u, c.perm, 'delete');
    const d = z.object({ primaryId: z.string(), duplicateIds: z.array(z.string()).min(1).max(10) }).parse(b);
    if (d.duplicateIds.includes(d.primaryId)) throw new BadRequestException('Primary record cannot be in the duplicate list');
    const all = [d.primaryId, ...d.duplicateIds];
    const rows: any[] = await (this.prisma as any)[c.model].findMany({ where: { ...this.visible(u, c.perm), id: { in: all } } });
    if (rows.length !== all.length) throw new BadRequestException('One or more records were not found or are not accessible');
    const primary = rows.find((r) => r.id === d.primaryId);
    const dups = d.duplicateIds.map((id) => rows.find((r) => r.id === id));

    const SKIP = new Set(['id', 'organizationId', 'createdAt', 'updatedAt', 'deletedAt', 'custom', 'score']);
    const updates: any = {};
    for (const key of Object.keys(primary)) {
      if (SKIP.has(key)) continue;
      const empty = (v: any) => v === null || v === undefined || v === '';
      if (!empty(primary[key])) continue;
      const src = dups.find((x) => !empty(x[key]));
      if (src) updates[key] = src[key];
    }
    updates.custom = Object.assign({}, ...dups.map((x) => x.custom || {}).reverse(), primary.custom || {});
    if (resource === 'leads') updates.score = scoreLead({ ...primary, ...updates });

    const ids = d.duplicateIds; const org = u.orgId; const pid = d.primaryId;
    await this.prisma.$transaction(async (tx: any) => {
      await tx[c.model].update({ where: { id: pid }, data: updates });
      await tx.activity.updateMany({ where: { organizationId: org, relatedType: resource, relatedId: { in: ids } }, data: { relatedId: pid } });
      await tx.attachment.updateMany({ where: { organizationId: org, relatedType: resource, relatedId: { in: ids } }, data: { relatedId: pid } });
      if (resource === 'leads' || resource === 'contacts') {
        const have = new Set((await tx.campaignMember.findMany({ where: { memberType: resource, memberId: pid } })).map((m: any) => m.campaignId));
        const mine = await tx.campaignMember.findMany({ where: { memberType: resource, memberId: { in: ids } } });
        for (const m of mine) {
          if (have.has(m.campaignId)) await tx.campaignMember.delete({ where: { id: m.id } });
          else { await tx.campaignMember.update({ where: { id: m.id }, data: { memberId: pid } }); have.add(m.campaignId); }
        }
      }
      if (resource === 'contacts') {
        await tx.opportunity.updateMany({ where: { organizationId: org, contactId: { in: ids } }, data: { contactId: pid } });
        await tx.quote.updateMany({ where: { organizationId: org, contactId: { in: ids } }, data: { contactId: pid } });
      }
      if (resource === 'accounts') {
        await tx.contact.updateMany({ where: { organizationId: org, accountId: { in: ids } }, data: { accountId: pid } });
        await tx.opportunity.updateMany({ where: { organizationId: org, accountId: { in: ids } }, data: { accountId: pid } });
        await tx.quote.updateMany({ where: { organizationId: org, accountId: { in: ids } }, data: { accountId: pid } });
        await tx.account.updateMany({ where: { organizationId: org, parentAccountId: { in: ids } }, data: { parentAccountId: pid } });
      }
      await tx[c.model].updateMany({ where: { id: { in: ids }, organizationId: org }, data: { deletedAt: new Date() } });
    });
    await this.audit.log(org, u.id, resource, pid, 'merge', { mergedIds: ids });
    for (const id of ids) await this.audit.log(org, u.id, resource, id, 'delete', { mergedInto: pid });
    return { ok: true, primaryId: pid, merged: ids.length };
  }
}
