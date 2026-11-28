import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Put, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import PDFDocument = require('pdfkit');
import { z } from 'zod';
import { PrismaService } from '../prisma.service';
import { AuditService } from '../common/audit.service';
import { assertCan, ClientIp, CurrentUser } from '../common/decorators';
import { AuthUser, can, scopeFor } from '../common/perms';
import { calcQuote } from '../lib/quote-calc';
import { CurrencyService } from '../common/currency.service';

const empty = (v: any) => (v === '' || v === undefined ? null : v);
const itemSchema = z.object({
  productId: z.preprocess(empty, z.string().nullable().optional()),
  description: z.string().trim().min(1).max(500),
  quantity: z.preprocess(Number, z.number().int().min(1).max(1_000_000)),
  unitPrice: z.preprocess(Number, z.number().min(0).max(1e10)),
  discountPct: z.preprocess((v) => Number(v || 0), z.number().min(0).max(100)),
});
const quoteSchema = z.object({
  name: z.string().trim().min(1).max(255),
  opportunityId: z.preprocess(empty, z.string().nullable().optional()),
  accountId: z.preprocess(empty, z.string().nullable().optional()),
  contactId: z.preprocess(empty, z.string().nullable().optional()),
  status: z.enum(['Draft', 'Sent', 'Accepted', 'Rejected', 'Expired']).optional(),
  currency: z.preprocess(empty, z.string().trim().length(3).nullable().optional()),
  validUntil: z.preprocess((v) => (v ? new Date(v as string) : null), z.date().nullable().optional()),
  vatRate: z.preprocess((v) => (v === '' || v == null ? 5 : Number(v)), z.number().min(0).max(100)).optional(),
  notes: z.preprocess(empty, z.string().max(5000).nullable().optional()),
  items: z.array(itemSchema).max(200).optional(),
});

@ApiTags('quotes')
@Controller('quotes')
export class QuotesController {
  constructor(private prisma: PrismaService, private audit: AuditService, private currency: CurrencyService) {}

  private where(u: AuthUser, extra: any = {}) {
    const scope = scopeFor(u, 'quotes', ['ownerId']);
    return { organizationId: u.orgId, deletedAt: null, ...extra, ...(Object.keys(scope).length ? { AND: [scope] } : {}) };
  }

  private async checkRefs(u: AuthUser, d: any) {
    for (const [f, model] of [['opportunityId', 'opportunity'], ['accountId', 'account'], ['contactId', 'contact']] as const) {
      if (d[f] && !(await (this.prisma as any)[model].findFirst({ where: { id: d[f], organizationId: u.orgId }, select: { id: true } }))) throw new BadRequestException(`Invalid ${f}`);
    }
    const pids = (d.items || []).map((i: any) => i.productId).filter(Boolean);
    if (pids.length) {
      const n = await this.prisma.product.count({ where: { id: { in: pids }, organizationId: u.orgId } });
      if (n !== new Set(pids).size) throw new BadRequestException('Invalid product');
    }
  }

  @Get()
  async list(@CurrentUser() u: AuthUser, @Query() q: any) {
    assertCan(u, 'quotes', 'read');
    const where: any = this.where(u);
    for (const f of ['status', 'opportunityId', 'accountId']) if (q[f]) where[f] = q[f];
    if (q.q) where.OR = [{ number: { contains: q.q, mode: 'insensitive' } }, { name: { contains: q.q, mode: 'insensitive' } }];
    const page = Math.max(1, parseInt(q.page) || 1); const pageSize = Math.min(200, Math.max(1, parseInt(q.pageSize) || 25));
    const sort = ['createdAt', 'total', 'number', 'status', 'validUntil'].includes(String(q.sort || '').replace('-', '')) ? q.sort : '-createdAt';
    const [rows, total] = await Promise.all([
      this.prisma.quote.findMany({ where, orderBy: { [sort.replace('-', '')]: sort.startsWith('-') ? 'desc' : 'asc' } as any, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.quote.count({ where }),
    ]);
    const accIds = Array.from(new Set(rows.map((r) => r.accountId).filter(Boolean))) as string[];
    const accs = await this.prisma.account.findMany({ where: { id: { in: accIds }, organizationId: u.orgId }, select: { id: true, name: true } });
    const am = new Map(accs.map((a) => [a.id, a.name]));
    return { data: rows.map((r) => ({ ...r, account: r.accountId ? { id: r.accountId, name: am.get(r.accountId) } : null })), meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) } };
  }

  private async full(u: AuthUser, id: string) {
    const q = await this.prisma.quote.findFirst({ where: this.where(u, { id }), include: { items: { orderBy: { position: 'asc' } } } });
    if (!q) throw new NotFoundException('Quote not found');
    return q;
  }

  @Get(':id')
  async one(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    assertCan(u, 'quotes', 'read');
    const q = await this.full(u, id);
    const [account, contact, opportunity] = await Promise.all([
      q.accountId ? this.prisma.account.findFirst({ where: { id: q.accountId, organizationId: u.orgId }, select: { id: true, name: true } }) : null,
      q.contactId ? this.prisma.contact.findFirst({ where: { id: q.contactId, organizationId: u.orgId }, select: { id: true, firstName: true, lastName: true } }) : null,
      q.opportunityId ? this.prisma.opportunity.findFirst({ where: { id: q.opportunityId, organizationId: u.orgId }, select: { id: true, name: true } }) : null,
    ]);
    return { ...q, account, contact, opportunity };
  }

  private async nextNumber(orgId: string) {
    const year = new Date().getFullYear();
    const last = await this.prisma.quote.findFirst({ where: { organizationId: orgId, number: { startsWith: `Q-${year}-` } }, orderBy: { number: 'desc' }, select: { number: true } });
    const n = last ? parseInt(last.number.split('-')[2], 10) + 1 : 1;
    return `Q-${year}-${String(n).padStart(4, '0')}`;
  }

  @Post()
  async create(@CurrentUser() u: AuthUser, @Body() b: any, @ClientIp() ip: string) {
    assertCan(u, 'quotes', 'create');
    const d = quoteSchema.parse(b);
    await this.checkRefs(u, d);
    if (d.opportunityId && !d.accountId) {
      const o = await this.prisma.opportunity.findFirst({ where: { id: d.opportunityId, organizationId: u.orgId } });
      d.accountId = o?.accountId || null;
    }
    const items = d.items || [];
    const vat = d.vatRate ?? 5;
    const cur = ((d as any).currency || (await this.currency.settings(u.orgId)).currency || 'AED').toUpperCase();
    const t = calcQuote(items as any, vat);
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const number = await this.nextNumber(u.orgId);
        const q = await this.prisma.quote.create({
          data: {
            organizationId: u.orgId, number, name: d.name, opportunityId: d.opportunityId, accountId: d.accountId, contactId: d.contactId,
            status: d.status || 'Draft', currency: cur, validUntil: d.validUntil, vatRate: vat, notes: d.notes, ownerId: u.id,
            subtotal: t.subtotal, discountTotal: t.discountTotal, vatTotal: t.vatTotal, total: t.total,
            items: { create: items.map((i, idx) => ({ productId: i.productId, description: i.description, quantity: i.quantity, unitPrice: i.unitPrice, discountPct: i.discountPct, lineTotal: t.lines[idx].lineTotal, position: idx })) },
          },
        });
        await this.audit.log(u.orgId, u.id, 'quotes', q.id, 'create', null, ip);
        return this.full(u, q.id);
      } catch (e: any) { if (e?.code !== 'P2002') throw e; }
    }
    throw new BadRequestException('Could not allocate a quote number, please retry');
  }

  private async save(u: AuthUser, id: string, b: any, ip?: string) {
    assertCan(u, 'quotes', 'update');
    const existing = await this.full(u, id);
    const d = quoteSchema.partial().parse(b);
    await this.checkRefs(u, d);
    const items = d.items ?? existing.items.map((i) => ({ productId: i.productId, description: i.description, quantity: i.quantity, unitPrice: Number(i.unitPrice), discountPct: Number(i.discountPct) }));
    const vat = d.vatRate ?? Number(existing.vatRate);
    const t = calcQuote(items as any, vat);
    const { items: _i, ...rest } = d as any;
    if (rest.currency) rest.currency = String(rest.currency).toUpperCase(); else delete rest.currency;
    await this.prisma.$transaction(async (tx) => {
      if (d.items) {
        await tx.quoteItem.deleteMany({ where: { quoteId: id } });
        await tx.quoteItem.createMany({ data: items.map((i: any, idx: number) => ({ quoteId: id, productId: i.productId || null, description: i.description, quantity: i.quantity, unitPrice: i.unitPrice, discountPct: i.discountPct, lineTotal: t.lines[idx].lineTotal, position: idx })) });
      }
      await tx.quote.update({ where: { id }, data: { ...rest, vatRate: vat, subtotal: t.subtotal, discountTotal: t.discountTotal, vatTotal: t.vatTotal, total: t.total } });
    });
    await this.audit.log(u.orgId, u.id, 'quotes', id, 'update', this.audit.diff(existing, { ...existing, ...rest }, Object.keys(rest)), ip);
    return this.full(u, id);
  }

  @Put(':id') put(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: any, @ClientIp() ip: string) { return this.save(u, id, b, ip); }
  @Patch(':id') patch(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: any, @ClientIp() ip: string) { return this.save(u, id, b, ip); }

  @Delete(':id')
  async remove(@CurrentUser() u: AuthUser, @Param('id') id: string, @ClientIp() ip: string) {
    assertCan(u, 'quotes', 'delete');
    await this.full(u, id);
    await this.prisma.quote.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.audit.log(u.orgId, u.id, 'quotes', id, 'delete', null, ip);
    return { ok: true };
  }

  @Get(':id/pdf')
  async pdf(@CurrentUser() u: AuthUser, @Param('id') id: string, @Res() res: Response) {
    assertCan(u, 'quotes', 'read');
    const q = await this.full(u, id);
    const [org, account, contact] = await Promise.all([
      this.prisma.organization.findUnique({ where: { id: u.orgId } }),
      q.accountId ? this.prisma.account.findFirst({ where: { id: q.accountId, organizationId: u.orgId } }) : null,
      q.contactId ? this.prisma.contact.findFirst({ where: { id: q.contactId, organizationId: u.orgId } }) : null,
    ]);
    const money = (n: any) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${q.number}.pdf"`);
    doc.pipe(res);
    doc.fontSize(20).text(org?.name || 'Quotation', { align: 'left' });
    doc.moveDown(0.3).fontSize(10).fillColor('#555').text(`Quotation ${q.number}`);
    doc.text(`Date: ${q.createdAt.toISOString().slice(0, 10)}   Currency: ${q.currency}   Status: ${q.status}${q.validUntil ? `   Valid until: ${q.validUntil.toISOString().slice(0, 10)}` : ''}`);
    doc.moveDown().fillColor('#000').fontSize(12).text(q.name);
    if (account || contact) {
      doc.moveDown(0.5).fontSize(10).fillColor('#555').text('Prepared for');
      doc.fillColor('#000').text([account?.name, contact ? `${contact.firstName || ''} ${contact.lastName}`.trim() : null, contact?.email].filter(Boolean).join(' | '));
    }
    doc.moveDown();
    const x = [50, 270, 320, 390, 450];
    let y = doc.y;
    doc.fontSize(9).fillColor('#555');
    ['Description', 'Qty', 'Unit price', 'Disc %', 'Total'].forEach((h, i) => doc.text(h, x[i], y, { width: i === 0 ? 210 : 55, align: i === 0 ? 'left' : 'right' }));
    doc.moveTo(50, y + 14).lineTo(545, y + 14).strokeColor('#ccc').stroke();
    y += 20; doc.fillColor('#000');
    for (const i of q.items) {
      if (y > 740) { doc.addPage(); y = 50; }
      const h = Math.max(14, doc.heightOfString(i.description, { width: 210 }));
      doc.text(i.description, x[0], y, { width: 210 });
      doc.text(String(i.quantity), x[1], y, { width: 45, align: 'right' });
      doc.text(money(i.unitPrice), x[2], y, { width: 65, align: 'right' });
      doc.text(String(Number(i.discountPct)), x[3], y, { width: 50, align: 'right' });
      doc.text(money(i.lineTotal), x[4], y, { width: 95, align: 'right' });
      y += h + 6;
    }
    doc.moveTo(300, y).lineTo(545, y).strokeColor('#ccc').stroke(); y += 8;
    const row = (label: string, val: string, bold = false) => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').text(label, 300, y, { width: 120 }).text(val, 420, y, { width: 125, align: 'right' }); y += 16;
    };
    row('Subtotal', money(q.subtotal)); row('Discount', `-${money(q.discountTotal)}`);
    row(`VAT (${Number(q.vatRate)}%)`, money(q.vatTotal)); row('Total', money(q.total), true);
    if (q.notes) { doc.font('Helvetica').fontSize(9).fillColor('#555').text(q.notes, 50, y + 20, { width: 495 }); }
    doc.end();
  }
}
