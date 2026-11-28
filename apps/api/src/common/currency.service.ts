import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CurrencySettings, toBase } from '../lib/currency';

@Injectable()
export class CurrencyService {
  private cache = new Map<string, { at: number; s: CurrencySettings }>();
  constructor(private prisma: PrismaService) {}

  async settings(orgId: string): Promise<CurrencySettings> {
    const hit = this.cache.get(orgId);
    if (hit && Date.now() - hit.at < 30_000) return hit.s;
    const o = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { settings: true } });
    const raw: any = o?.settings || {};
    const s: CurrencySettings = { currency: (raw.currency || 'AED').toUpperCase(), rates: raw.rates || {} };
    this.cache.set(orgId, { at: Date.now(), s });
    return s;
  }
  invalidate(orgId: string) { this.cache.delete(orgId); }

  async converter(orgId: string) {
    const s = await this.settings(orgId);
    return { base: s.currency || 'AED', settings: s, conv: (amount: any, cur?: string | null) => toBase(Number(amount) || 0, cur, s) };
  }
}
