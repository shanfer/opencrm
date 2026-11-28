import { BadRequestException, Body, Controller, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { parse } from 'csv-parse/sync';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { z } from 'zod';
import { PrismaService } from '../prisma.service';
import { AuditService } from '../common/audit.service';
import { NotifyService } from '../common/notify.service';
import { CrudService } from '../crud/crud.service';
import { assertCan, ClientIp, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/perms';

const HEADER_MAP: Record<string, string> = {
  firstname: 'firstName', 'first name': 'firstName', lastname: 'lastName', 'last name': 'lastName', company: 'company',
  email: 'email', phone: 'phone', source: 'source', status: 'status', rating: 'rating', description: 'description',
};

@ApiTags('leads')
@Controller('leads')
export class LeadsController {
  constructor(
    private prisma: PrismaService, private crud: CrudService, private audit: AuditService,
    private notify: NotifyService, private events: EventEmitter2,
  ) {}

  // POST /leads/import  { csv: "firstName,lastName,..." }
  @Post('import')
  async import(@CurrentUser() u: AuthUser, @Body() b: any) {
    assertCan(u, 'leads', 'import');
    const text = String(b?.csv || '');
    if (!text.trim()) throw new BadRequestException('csv is required');
    if (text.length > 5_000_000) throw new BadRequestException('CSV too large');
    let records: any[];
    try { records = parse(text, { columns: (h: string[]) => h.map((x) => HEADER_MAP[x.trim().toLowerCase()] || x.trim()), skip_empty_lines: true, trim: true, bom: true }); }
    catch (e: any) { throw new BadRequestException('Could not parse CSV: ' + e.message); }
    if (records.length > 5000) throw new BadRequestException('Maximum 5000 rows per import');
    let created = 0; const errors: { row: number; error: string }[] = [];
    for (let i = 0; i < records.length; i++) {
      const r = records[i]; const row: any = {};
      for (const k of Object.values(HEADER_MAP)) if (r[k] !== undefined) row[k] = r[k];
      if (row.status && !['New', 'Contacted', 'Working', 'Qualified', 'Unqualified'].includes(row.status)) row.status = 'New';
      try { await this.crud.create('leads', u, row); created++; }
      catch (e: any) { errors.push({ row: i + 2, error: e?.issues ? e.issues.map((x: any) => `${x.path.join('.')}: ${x.message}`).join('; ') : e?.message || 'Invalid' }); }
    }
    return { total: records.length, created, failed: errors.length, errors: errors.slice(0, 50) };
  }

  @Post(':id/assign')
  async assign(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: any, @ClientIp() ip: string) {
    const { ownerId } = z.object({ ownerId: z.string().min(1) }).parse(b);
    const lead = await this.crud.update('leads', u, id, { ownerId }, 'user', ip);
    if (ownerId !== u.id) await this.notify.send(u.orgId, ownerId, { type: 'assignment', title: `Lead assigned: ${lead.firstName || ''} ${lead.lastName}`.trim(), link: `/leads/${id}` });
    return lead;
  }

  @Post(':id/convert')
  async convert(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: any) {
    assertCan(u, 'leads', 'update'); assertCan(u, 'accounts', 'create'); assertCan(u, 'contacts', 'create');
    const d = z.object({
      accountId: z.string().optional().nullable(), accountName: z.string().trim().max(255).optional().nullable(),
      createOpportunity: z.boolean().optional(), opportunityName: z.string().trim().max(255).optional().nullable(),
      amount: z.preprocess((v) => (v === '' || v == null ? 0 : Number(v)), z.number().min(0).optional()),
      expectedCloseDate: z.preprocess((v) => (v ? new Date(v as string) : null), z.date().nullable().optional()),
    }).parse(b || {});
    if (d.createOpportunity) assertCan(u, 'opportunities', 'create');

    const lead: any = await this.crud.get('leads', u, id);
    if (lead.convertedAt) throw new BadRequestException('Lead is already converted');

    let account: any = null;
    if (d.accountId) {
      account = await this.prisma.account.findFirst({ where: { id: d.accountId, organizationId: u.orgId, deletedAt: null } });
      if (!account) throw new BadRequestException('Account not found');
    }
    const stage = d.createOpportunity ? await this.prisma.opportunityStage.findFirst({ where: { organizationId: u.orgId }, orderBy: { position: 'asc' } }) : null;
    if (d.createOpportunity && !stage) throw new BadRequestException('No pipeline stages configured');
    const ownerId = lead.ownerId || u.id;

    const result = await this.prisma.$transaction(async (tx) => {
      if (!account) {
        account = await tx.account.create({
          data: { organizationId: u.orgId, name: d.accountName || lead.company || `${lead.firstName || ''} ${lead.lastName}`.trim(), phone: lead.phone, ownerId },
        });
      }
      const contact = await tx.contact.create({
        data: { organizationId: u.orgId, accountId: account.id, firstName: lead.firstName, lastName: lead.lastName, email: lead.email, phone: lead.phone, ownerId },
      });
      let opp: any = null;
      if (stage) {
        opp = await tx.opportunity.create({
          data: {
            organizationId: u.orgId, accountId: account.id, contactId: contact.id,
            name: d.opportunityName || `${account.name} - Opportunity`, amount: d.amount || 0,
            expectedCloseDate: d.expectedCloseDate || null, stageId: stage.id, probability: stage.probability, ownerId,
          },
        });
      }
      await tx.lead.update({
        where: { id },
        data: { status: 'Converted', convertedAt: new Date(), convertedAccountId: account.id, convertedContactId: contact.id, convertedOpportunityId: opp?.id || null },
      });
      return { account, contact, opp };
    });

    await this.audit.log(u.orgId, u.id, 'leads', id, 'convert', { accountId: result.account.id, contactId: result.contact.id, opportunityId: result.opp?.id || null });
    await this.audit.log(u.orgId, u.id, 'accounts', result.account.id, 'create', { convertedFromLead: id });
    await this.audit.log(u.orgId, u.id, 'contacts', result.contact.id, 'create', { convertedFromLead: id });
    if (result.opp) {
      await this.audit.log(u.orgId, u.id, 'opportunities', result.opp.id, 'create', { convertedFromLead: id });
      this.events.emit('record.event', { orgId: u.orgId, resource: 'opportunities', event: 'created', record: result.opp, actorId: u.id, source: 'user' });
    }
    return { accountId: result.account.id, contactId: result.contact.id, opportunityId: result.opp?.id || null };
  }
}
