import { BadRequestException, Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { PrismaService } from '../prisma.service';
import { CrudService } from '../crud/crud.service';
import { assertCan, CurrentUser } from '../common/decorators';
import { CurrencyService } from '../common/currency.service';
import { AuthUser } from '../common/perms';

@ApiTags('opportunities')
@Controller('opportunities')
export class OpportunitiesController {
  constructor(private prisma: PrismaService, private crud: CrudService, private currency: CurrencyService) {}

  // Kanban data: stages with their opportunities (scoped to what the user may see)
  @Get('board')
  async board(@CurrentUser() u: AuthUser, @Query() q: any) {
    assertCan(u, 'opportunities', 'read');
    const stages = await this.prisma.opportunityStage.findMany({ where: { organizationId: u.orgId }, orderBy: { position: 'asc' } });
    const res = await this.crud.list('opportunities', u, { ...q, pageSize: 500, sort: '-amount', page: 1 });
    const { base, conv } = await this.currency.converter(u.orgId);
    const columns = stages.map((s) => {
      const items = res.data.filter((o: any) => o.stageId === s.id);
      return { ...s, count: items.length, total: items.reduce((a: number, o: any) => a + conv(o.amount, o.currency), 0), opportunities: items };
    });
    return { stages: columns, baseCurrency: base, truncated: res.meta.total > 500 };
  }

  @Get(':id/products')
  async products(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    await this.crud.get('opportunities', u, id);
    const items = await this.prisma.opportunityProduct.findMany({ where: { opportunityId: id }, include: { product: { select: { id: true, name: true, sku: true } } } });
    return { data: items };
  }

  @Put(':id/products')
  async setProducts(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: any) {
    assertCan(u, 'opportunities', 'update');
    await this.crud.get('opportunities', u, id);
    const d = z.object({
      items: z.array(z.object({
        productId: z.string(), quantity: z.preprocess(Number, z.number().int().min(1).max(1_000_000)),
        unitPrice: z.preprocess(Number, z.number().min(0)), discountPct: z.preprocess((v) => Number(v || 0), z.number().min(0).max(100)),
      })).max(100),
    }).parse(b);
    const ids = Array.from(new Set(d.items.map((i) => i.productId)));
    const found = await this.prisma.product.count({ where: { id: { in: ids }, organizationId: u.orgId, deletedAt: null } });
    if (found !== ids.length) throw new BadRequestException('Invalid product');
    await this.prisma.$transaction([
      this.prisma.opportunityProduct.deleteMany({ where: { opportunityId: id } }),
      this.prisma.opportunityProduct.createMany({ data: d.items.map((i) => ({ opportunityId: id, productId: i.productId, quantity: Number(i.quantity), unitPrice: Number(i.unitPrice), discountPct: Number(i.discountPct || 0) })) }),
    ]);
    return { ok: true };
  }
}
