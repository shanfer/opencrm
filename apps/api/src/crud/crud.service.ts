import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma.service';
import { AuditService } from '../common/audit.service';
import { AuthUser, can, scopeFor, Action } from '../common/perms';
import { toCsv } from '../lib/csv';
import { REFERENCE_MODELS, RELATED_MODELS, RESOURCES, ResourceCfg } from './resources';

export interface RecordEvent {
  orgId: string; resource: string; event: 'created' | 'updated' | 'deleted' | 'overdue';
  record: any; before?: any; actorId?: string | null; source?: 'user' | 'workflow' | 'system';
}

@Injectable()
export class CrudService {
  constructor(private prisma: PrismaService, private audit: AuditService, private events: EventEmitter2) {}

  cfg(key: string): ResourceCfg {
    const c = RESOURCES[key];
    if (!c) throw new NotFoundException('Unknown resource');
    return c;
  }
  private d(c: ResourceCfg): any { return (this.prisma as any)[c.model]; }
  private assert(user: AuthUser, c: ResourceCfg, action: Action) {
    if (!can(user, c.perm, action)) throw new ForbiddenException('You do not have permission to perform this action');
  }

  // ----- query building -----
  buildWhere(c: ResourceCfg, user: AuthUser, q: any = {}) {
    const w: any = { organizationId: user.orgId };
    if (c.soft) w.deletedAt = null;
    const and: any[] = [];
    const scope = scopeFor(user, c.perm, c.ownerFields);
    if (Object.keys(scope).length) and.push(scope);

    if (q.q && typeof q.q === 'string' && c.search.length) {
      const tokens = q.q.trim().split(/\s+/).slice(0, 4);
      for (const t of tokens) and.push({ OR: c.search.map((f) => ({ [f]: { contains: t, mode: 'insensitive' } })) });
    }
    for (const f of c.filters) {
      let v = q[f];
      if (v === undefined || v === '') continue;
      if (v === 'true') v = true; else if (v === 'false') v = false;
      if (typeof v === 'string' && v.includes(',')) v = { in: v.split(',') };
      w[f] = v;
    }
    const from = q.createdFrom && new Date(q.createdFrom); const to = q.createdTo && new Date(q.createdTo);
    if (from && !isNaN(from.getTime())) w.createdAt = { ...(w.createdAt || {}), gte: from };
    if (to && !isNaN(to.getTime())) w.createdAt = { ...(w.createdAt || {}), lte: to };
    if (c.extra) Object.assign(w, c.extra(q));
    if (and.length) w.AND = and;
    return w;
  }

  private order(c: ResourceCfg, q: any) {
    const raw = typeof q.sort === 'string' ? q.sort : '';
    const desc = raw.startsWith('-');
    const f = raw.replace(/^-/, '');
    if (f && c.sortable.includes(f)) return [{ [f]: desc ? 'desc' : 'asc' }];
    if (c.defaultSort) return [{ [c.defaultSort]: 'asc' }];
    return [{ createdAt: 'desc' }];
  }

  async decorate(c: ResourceCfg, orgId: string, rows: any[]) {
    if (!c.ownerFields.length || !rows.length) return rows;
    const primary = c.ownerFields[0];
    const ids = Array.from(new Set(rows.map((r) => r[primary]).filter(Boolean)));
    if (!ids.length) return rows.map((r) => ({ ...r, owner: null }));
    const users = await this.prisma.user.findMany({ where: { id: { in: ids as string[] }, organizationId: orgId }, select: { id: true, name: true } });
    const m: Record<string, string> = {};
    users.forEach((u) => (m[u.id] = u.name));
    return rows.map((r) => ({ ...r, owner: r[primary] ? { id: r[primary], name: m[r[primary]] || 'Unknown' } : null }));
  }

  // ----- reads -----
  async list(key: string, user: AuthUser, q: any = {}) {
    const c = this.cfg(key); this.assert(user, c, 'read');
    const where = this.buildWhere(c, user, q);
    const page = Math.max(1, parseInt(q.page) || 1);
    const pageSize = Math.min(500, Math.max(1, parseInt(q.pageSize) || 25));
    const d = this.d(c);
    const [rows, total] = await Promise.all([
      d.findMany({ where, orderBy: this.order(c, q), skip: (page - 1) * pageSize, take: pageSize, include: c.include }),
      d.count({ where }),
    ]);
    return { data: await this.decorate(c, user.orgId, rows), meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) } };
  }

  async get(key: string, user: AuthUser, id: string) {
    const c = this.cfg(key); this.assert(user, c, 'read');
    const where = this.buildWhere(c, user, {}); where.id = id;
    const row = await this.d(c).findFirst({ where, include: c.include });
    if (!row) throw new NotFoundException('Record not found');
    return (await this.decorate(c, user.orgId, [row]))[0];
  }

  async exportCsv(key: string, user: AuthUser, q: any = {}) {
    const c = this.cfg(key); this.assert(user, c, 'export');
    const where = this.buildWhere(c, user, q);
    const rows = await this.d(c).findMany({ where, orderBy: this.order(c, q), take: 20000, include: c.include });
    const decorated = await this.decorate(c, user.orgId, rows);
    await this.audit.log(user.orgId, user.id, key, '*', 'export', { count: decorated.length });
    return toCsv(c.exportCols || [{ key: 'id', label: 'ID' }], decorated);
  }

  // ----- validation helpers -----
  private async checkRefs(orgId: string, data: any) {
    for (const [field, model] of Object.entries(REFERENCE_MODELS)) {
      const v = data[field];
      if (!v) continue;
      const found = await (this.prisma as any)[model].findFirst({ where: { id: v, organizationId: orgId }, select: { id: true } });
      if (!found) throw new BadRequestException(`Invalid reference: ${field}`);
    }
    if (data.relatedType && data.relatedId) {
      const model = RELATED_MODELS[data.relatedType];
      const found = model && (await (this.prisma as any)[model].findFirst({ where: { id: data.relatedId, organizationId: orgId }, select: { id: true } }));
      if (!found) throw new BadRequestException('Invalid related record');
    }
  }

  async validateCustom(orgId: string, entity: string, input: any, existing: any, isCreate: boolean) {
    const defs = await this.prisma.customFieldDef.findMany({ where: { organizationId: orgId, entity } });
    const out: Record<string, any> = { ...(existing || {}) };
    const src = input || {};
    for (const def of defs) {
      let v = src[def.key];
      const provided = Object.prototype.hasOwnProperty.call(src, def.key);
      if (!provided && !isCreate) continue;
      if (v === undefined || v === null || v === '') {
        if (def.required && (provided || isCreate)) throw new BadRequestException(`${def.label} is required`);
        delete out[def.key];
        continue;
      }
      switch (def.type) {
        case 'number': case 'currency':
          v = Number(v); if (!isFinite(v)) throw new BadRequestException(`${def.label} must be a number`); break;
        case 'checkbox': v = v === true || v === 'true'; break;
        case 'date': case 'datetime': {
          const dt = new Date(v); if (isNaN(dt.getTime())) throw new BadRequestException(`${def.label} must be a valid date`);
          v = dt.toISOString(); break;
        }
        case 'dropdown': {
          const opts = (def.options as string[]) || [];
          if (!opts.includes(String(v))) throw new BadRequestException(`${def.label}: invalid option`);
          v = String(v); break;
        }
        case 'email':
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v))) throw new BadRequestException(`${def.label} must be an email`);
          v = String(v); break;
        case 'url':
          try { const u = new URL(String(v)); if (!/^https?:$/.test(u.protocol)) throw 0; } catch { throw new BadRequestException(`${def.label} must be an http(s) URL`); }
          v = String(v); break;
        case 'phone':
          if (!/^[+()\-.\s\d]{5,30}$/.test(String(v))) throw new BadRequestException(`${def.label} must be a phone number`);
          v = String(v); break;
        default: v = String(v).slice(0, 2000);
      }
      out[def.key] = v;
    }
    return out;
  }

  // ----- writes -----
  async create(key: string, user: AuthUser, body: any, source: 'user' | 'workflow' = 'user', ip?: string) {
    const c = this.cfg(key); this.assert(user, c, 'create');
    const data: any = c.schema.parse(body || {});
    await this.checkRefs(user.orgId, data);
    if (c.customEntity) data.custom = await this.validateCustom(user.orgId, key, data.custom, null, true);
    if (c.ownerOnCreate && !data[c.ownerOnCreate]) data[c.ownerOnCreate] = user.id;
    if (key === 'activities') data.createdById = user.id;
    if (c.before) await this.runHook(() => c.before({ prisma: this.prisma, user, data, existing: null, isCreate: true }));
    const row = await this.d(c).create({ data: { ...data, organizationId: user.orgId }, include: c.include });
    await this.audit.log(user.orgId, user.id, key, row.id, 'create', null, ip);
    this.events.emit('record.event', { orgId: user.orgId, resource: key, event: 'created', record: row, actorId: user.id, source } as RecordEvent);
    return (await this.decorate(c, user.orgId, [row]))[0];
  }

  async update(key: string, user: AuthUser, id: string, body: any, source: 'user' | 'workflow' = 'user', ip?: string) {
    const c = this.cfg(key); this.assert(user, c, 'update');
    const where = this.buildWhere(c, user, {}); where.id = id;
    const existing = await this.d(c).findFirst({ where });
    if (!existing) throw new NotFoundException('Record not found');
    const data: any = c.schema.partial().parse(body || {});
    await this.checkRefs(user.orgId, data);
    if (c.customEntity && data.custom !== undefined) data.custom = await this.validateCustom(user.orgId, key, data.custom, existing.custom, false);
    if (c.before) await this.runHook(() => c.before({ prisma: this.prisma, user, data, existing, isCreate: false }));
    const row = await this.d(c).update({ where: { id }, data, include: c.include });
    const changes = this.audit.diff(existing, row, Object.keys(data).filter((k) => k !== 'custom' && !['score', 'closedAt', 'completedAt', 'overdueNotified', 'reminderSent'].includes(k)));
    if (JSON.stringify(existing.custom) !== JSON.stringify(row.custom) && data.custom !== undefined) changes.custom = { from: existing.custom, to: row.custom };
    await this.audit.log(user.orgId, user.id, key, id, 'update', changes, ip);
    this.events.emit('record.event', { orgId: user.orgId, resource: key, event: 'updated', record: row, before: existing, actorId: user.id, source } as RecordEvent);
    return (await this.decorate(c, user.orgId, [row]))[0];
  }

  async remove(key: string, user: AuthUser, id: string, ip?: string) {
    const c = this.cfg(key); this.assert(user, c, 'delete');
    const where = this.buildWhere(c, user, {}); where.id = id;
    const existing = await this.d(c).findFirst({ where });
    if (!existing) throw new NotFoundException('Record not found');
    if (c.beforeDelete) await this.runHook(() => c.beforeDelete({ prisma: this.prisma, user, existing }));
    if (c.soft) await this.d(c).update({ where: { id }, data: { deletedAt: new Date() } });
    else await this.d(c).delete({ where: { id } });
    await this.audit.log(user.orgId, user.id, key, id, 'delete', null, ip);
    this.events.emit('record.event', { orgId: user.orgId, resource: key, event: 'deleted', record: existing, actorId: user.id, source: 'user' } as RecordEvent);
    return { ok: true };
  }

  // hooks throw plain Errors for business-rule violations -> convert to 400
  private async runHook(fn: () => Promise<void>) {
    try { await fn(); } catch (e: any) {
      if (e?.status) throw e;
      throw new BadRequestException(e?.message || 'Invalid request');
    }
  }
}
