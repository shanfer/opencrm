import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Req, Res } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { z } from 'zod';
import { PrismaService } from '../prisma.service';
import { AuditService } from '../common/audit.service';
import { NotifyService } from '../common/notify.service';
import { QueueService } from '../common/queue.service';
import { assertCan, CurrentUser, Public } from '../common/decorators';
import { AuthUser } from '../common/perms';
import { randomToken } from '../common/crypto';
import { scoreLead } from '../lib/lead-score';

const FORM_FIELDS = ['firstName', 'lastName', 'company', 'email', 'phone', 'description'] as const;
const LABELS: Record<string, string> = { firstName: 'First name', lastName: 'Last name', company: 'Company', email: 'Email', phone: 'Phone', description: 'Message' };
const MAXLEN: Record<string, number> = { firstName: 100, lastName: 100, company: 255, email: 255, phone: 40, description: 3000 };

const formSchema = z.object({
  name: z.string().trim().min(1).max(120),
  fields: z.array(z.object({ key: z.enum(FORM_FIELDS), label: z.string().trim().max(80).optional(), required: z.boolean().optional() })).min(1).max(6),
  successMessage: z.string().trim().max(500).optional(),
  redirectUrl: z.preprocess((v) => (v === '' ? null : v), z.string().url().max(500).refine((u) => /^https?:\/\//.test(u), 'Must be http(s)').nullable().optional()),
  assignTo: z.preprocess((v) => (v === '' ? null : v), z.string().regex(/^(user|queue):[\w-]+$/).nullable().optional()),
  source: z.string().trim().max(60).optional(),
  isActive: z.boolean().optional(),
});

@ApiTags('web-forms')
@Controller('web-forms')
export class WebFormsController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  private async check(u: AuthUser, d: any) {
    if (d.fields && !d.fields.some((f: any) => f.key === 'lastName')) throw new BadRequestException('A web form must include the Last name field');
    if (d.assignTo) {
      const [kind, id] = d.assignTo.split(':');
      const ok = kind === 'user' ? await this.prisma.user.findFirst({ where: { id, organizationId: u.orgId, status: 'active' } }) : await this.prisma.leadQueue.findFirst({ where: { id, organizationId: u.orgId } });
      if (!ok) throw new BadRequestException('Invalid assignment target');
    }
  }

  @Get()
  async list(@CurrentUser() u: AuthUser) {
    assertCan(u, 'forms', 'read');
    return { data: await this.prisma.webForm.findMany({ where: { organizationId: u.orgId }, orderBy: { createdAt: 'desc' } }) };
  }

  @Post()
  async create(@CurrentUser() u: AuthUser, @Body() b: any) {
    assertCan(u, 'forms', 'create');
    const d: any = formSchema.parse(b);
    await this.check(u, d);
    const row = await this.prisma.webForm.create({
      data: { organizationId: u.orgId, name: d.name, token: randomToken(16), fields: d.fields, successMessage: d.successMessage || undefined, redirectUrl: d.redirectUrl || null, assignTo: d.assignTo || null, source: d.source || 'Web Form', isActive: d.isActive ?? true },
    });
    await this.audit.log(u.orgId, u.id, 'web-forms', row.id, 'create');
    return row;
  }

  @Patch(':id')
  async update(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: any) {
    assertCan(u, 'forms', 'update');
    const d: any = formSchema.partial().parse(b);
    await this.check(u, d);
    const ex = await this.prisma.webForm.findFirst({ where: { id, organizationId: u.orgId } });
    if (!ex) throw new NotFoundException();
    return this.prisma.webForm.update({ where: { id }, data: { ...d, redirectUrl: d.redirectUrl === undefined ? undefined : d.redirectUrl || null, assignTo: d.assignTo === undefined ? undefined : d.assignTo || null } });
  }

  @Delete(':id')
  async remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    assertCan(u, 'forms', 'delete');
    await this.prisma.webForm.deleteMany({ where: { id, organizationId: u.orgId } });
    return { ok: true };
  }
}

// ---- anonymous endpoints (no login). Protected by rate limiting, a honeypot field and strict validation. ----
@ApiTags('public')
@Controller('public/forms')
export class PublicFormsController {
  constructor(private prisma: PrismaService, private audit: AuditService, private notify: NotifyService, private queues: QueueService, private events: EventEmitter2) {}

  @Public() @Throttle({ default: { limit: 60, ttl: 60_000 } }) @Get(':token')
  async config(@Param('token') token: string) {
    const f = await this.prisma.webForm.findUnique({ where: { token } });
    if (!f || !f.isActive) throw new NotFoundException('Form not found');
    return { name: f.name, successMessage: f.successMessage, fields: (f.fields as any[]).map((x) => ({ key: x.key, label: x.label || LABELS[x.key], required: x.key === 'lastName' || !!x.required, multiline: x.key === 'description', type: x.key === 'email' ? 'email' : x.key === 'phone' ? 'tel' : 'text' })) };
  }

  @Public() @Throttle({ default: { limit: 5, ttl: 60_000 } }) @Post(':token')
  async submit(@Param('token') token: string, @Body() body: any, @Req() req: Request, @Res() res: Response) {
    const form = await this.prisma.webForm.findUnique({ where: { token } });
    if (!form || !form.isActive) throw new NotFoundException('Form not found');
    const app = process.env.APP_URL || 'http://localhost:3000';
    const isHtml = String(req.headers['content-type'] || '').includes('application/x-www-form-urlencoded');
    const done = () => {
      if (isHtml) return res.redirect(303, form.redirectUrl || `${app}/f/${token}?done=1`);
      return res.json({ ok: true, message: form.successMessage, redirectUrl: form.redirectUrl || undefined });
    };
    if (body?.hp_website) return done(); // honeypot: bots fill hidden fields; pretend success

    const cfg = form.fields as any[];
    const data: Record<string, string | null> = {};
    for (const f of cfg) {
      const raw = body?.[f.key];
      const v = typeof raw === 'string' ? raw.trim().slice(0, MAXLEN[f.key]) : '';
      if ((f.key === 'lastName' || f.required) && !v) throw new BadRequestException(`${f.label || LABELS[f.key]} is required`);
      if (f.key === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new BadRequestException('Please enter a valid email address');
      data[f.key] = v || null;
    }
    let ownerId: string | null = null;
    if (form.assignTo) {
      const [kind, id] = form.assignTo.split(':');
      if (kind === 'user') ownerId = (await this.prisma.user.findFirst({ where: { id, organizationId: form.organizationId, status: 'active' }, select: { id: true } }))?.id || null;
      else ownerId = await this.queues.pick(form.organizationId, id).catch(() => null);
    }
    const lead = await this.prisma.lead.create({
      data: {
        organizationId: form.organizationId, firstName: data.firstName, lastName: data.lastName as string, company: data.company, email: data.email, phone: data.phone,
        description: data.description, source: form.source, status: 'New', score: scoreLead({ email: data.email, phone: data.phone, company: data.company, source: form.source }), ownerId,
      },
    });
    await this.prisma.webForm.update({ where: { id: form.id }, data: { submissions: { increment: 1 } } });
    await this.audit.log(form.organizationId, null, 'leads', lead.id, 'create', { via: `web form: ${form.name}` });
    if (ownerId) await this.notify.send(form.organizationId, ownerId, { type: 'assignment', title: `New web lead: ${`${lead.firstName || ''} ${lead.lastName}`.trim()}`, link: `/leads/${lead.id}` });
    this.events.emit('record.event', { orgId: form.organizationId, resource: 'leads', event: 'created', record: lead, actorId: null, source: 'system' });
    return done();
  }
}
