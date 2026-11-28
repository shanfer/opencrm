import { BadRequestException, Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { PrismaService } from '../prisma.service';
import { MailService } from '../common/mail.service';
import { AuditService } from '../common/audit.service';
import { CrudService } from '../crud/crud.service';
import { assertCan, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/perms';
import { renderTemplate } from '../lib/conditions';

const sendSchema = z.object({
  relatedType: z.enum(['leads', 'contacts', 'accounts', 'opportunities']),
  relatedId: z.string().min(1),
  to: z.string().trim().email().max(255).optional(),
  subject: z.string().trim().min(1).max(250),
  body: z.string().trim().min(1).max(20000),
  preview: z.boolean().optional(),
});

@ApiTags('email')
@Controller('email')
export class EmailController {
  constructor(private prisma: PrismaService, private crud: CrudService, private mail: MailService, private audit: AuditService) {}

  // Recipients are limited to addresses already stored in the CRM for the record (prevents use as a spam relay).
  private async allowedRecipients(u: AuthUser, type: string, rec: any): Promise<string[]> {
    const set = new Set<string>();
    if (rec.email) set.add(String(rec.email).toLowerCase());
    if (type === 'accounts') {
      const cs = await this.prisma.contact.findMany({ where: { organizationId: u.orgId, accountId: rec.id, deletedAt: null, email: { not: null } }, select: { email: true } });
      cs.forEach((c) => c.email && set.add(c.email.toLowerCase()));
    }
    if (type === 'opportunities') {
      if (rec.contactId) { const c = await this.prisma.contact.findFirst({ where: { id: rec.contactId, organizationId: u.orgId }, select: { email: true } }); if (c?.email) set.add(c.email.toLowerCase()); }
    }
    return Array.from(set);
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('send')
  async send(@CurrentUser() u: AuthUser, @Body() b: any) {
    assertCan(u, 'email', 'create');
    const d = sendSchema.parse(b);
    const rec: any = await this.crud.get(d.relatedType, u, d.relatedId); // enforces read permission + record scope
    const allowed = await this.allowedRecipients(u, d.relatedType, rec);
    const to = (d.to || allowed[0] || '').toLowerCase();
    if (!to) throw new BadRequestException('This record has no email address');
    if (!allowed.includes(to)) throw new BadRequestException('Recipient must be an email address stored on this record or its contacts');

    const ctx = { ...rec, owner: rec.owner, sender: { name: u.name, email: u.email }, company: rec.company || rec.account?.name || '' };
    const subject = renderTemplate(d.subject, ctx).replace(/[\r\n]+/g, ' ').slice(0, 250);
    const body = renderTemplate(d.body, ctx);
    if (d.preview) return { to, subject, body };

    const r = await this.mail.send(to, subject, body, u.email);
    await this.prisma.emailLog.create({ data: { organizationId: u.orgId, userId: u.id, relatedType: d.relatedType, relatedId: d.relatedId, toEmail: to, subject, body, status: r.status, error: r.error } });
    if (r.status !== 'failed') {
      await this.prisma.activity.create({
        data: { organizationId: u.orgId, type: 'Email', subject: `Email: ${subject}`.slice(0, 255), description: `To: ${to}\n\n${body}`.slice(0, 5000), status: 'Completed', completedAt: new Date(), assigneeId: u.id, createdById: u.id, relatedType: d.relatedType, relatedId: d.relatedId },
      });
    }
    await this.audit.log(u.orgId, u.id, d.relatedType, d.relatedId, 'email', { to, subject });
    if (r.status === 'failed') throw new BadRequestException(`Email could not be sent: ${r.error}`);
    return { status: r.status, to, note: r.status === 'logged' ? 'SMTP is not configured, so the email was only logged (see API log).' : undefined };
  }

  @Get('log')
  async log(@CurrentUser() u: AuthUser, @Query('relatedType') t: string, @Query('relatedId') id: string) {
    assertCan(u, 'email', 'read');
    if (!['leads', 'contacts', 'accounts', 'opportunities'].includes(t)) throw new BadRequestException('Invalid related type');
    await this.crud.get(t, u, id);
    const data = await this.prisma.emailLog.findMany({ where: { organizationId: u.orgId, relatedType: t, relatedId: id }, orderBy: { createdAt: 'desc' }, take: 50 });
    return { data };
  }
}
