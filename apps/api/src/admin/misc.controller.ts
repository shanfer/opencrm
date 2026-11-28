import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { PrismaService } from '../prisma.service';
import { AuditService } from '../common/audit.service';
import { CrudService } from '../crud/crud.service';
import { CurrencyService } from '../common/currency.service';
import { assertCan, ClientIp, CurrentUser } from '../common/decorators';
import { AuthUser, can } from '../common/perms';
import { RESOURCES } from '../crud/resources';

@ApiTags('audit')
@Controller()
export class AuditController {
  constructor(private prisma: PrismaService, private crud: CrudService) {}

  @Get('audit-logs')
  async logs(@CurrentUser() u: AuthUser, @Query() q: any) {
    assertCan(u, 'audit', 'read');
    const where: any = { organizationId: u.orgId };
    for (const f of ['entity', 'entityId', 'actorId', 'action']) if (q[f]) where[f] = q[f];
    const page = Math.max(1, parseInt(q.page) || 1); const pageSize = Math.min(200, Math.max(1, parseInt(q.pageSize) || 50));
    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { data: await this.withActors(u.orgId, rows), meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) } };
  }

  // Record history: visible to anyone who may read the record itself.
  @Get('history/:resource/:id')
  async history(@CurrentUser() u: AuthUser, @Param('resource') resource: string, @Param('id') id: string) {
    if (resource === 'quotes') { if (!can(u, 'quotes', 'read')) throw new NotFoundException(); }
    else await this.crud.get(resource, u, id);
    const rows = await this.prisma.auditLog.findMany({ where: { organizationId: u.orgId, entity: resource, entityId: id }, orderBy: { createdAt: 'desc' }, take: 100 });
    return { data: await this.withActors(u.orgId, rows) };
  }

  private async withActors(orgId: string, rows: any[]) {
    const ids = Array.from(new Set(rows.map((r) => r.actorId).filter(Boolean)));
    const users = await this.prisma.user.findMany({ where: { id: { in: ids }, organizationId: orgId }, select: { id: true, name: true } });
    const m = new Map(users.map((x) => [x.id, x.name]));
    return rows.map((r) => ({ ...r, actorName: r.actorId ? m.get(r.actorId) || 'Unknown' : 'System' }));
  }
}

@ApiTags('organizations')
@Controller('organizations')
export class OrganizationController {
  constructor(private prisma: PrismaService, private audit: AuditService, private currency: CurrencyService) {}

  @Get('current')
  async get(@CurrentUser() u: AuthUser) {
    const o = await this.prisma.organization.findUnique({ where: { id: u.orgId } });
    return { id: o.id, name: o.name, slug: o.slug, settings: o.settings };
  }

  @Patch('current')
  async update(@CurrentUser() u: AuthUser, @Body() b: any) {
    assertCan(u, 'organization', 'update');
    const d = z.object({ name: z.string().trim().min(2).max(120).optional(), settings: z.object({ currency: z.string().length(3).optional(), vatRate: z.number().min(0).max(100).optional(), rates: z.record(z.string().length(3), z.number().positive().max(1e9)).optional() }).optional() }).parse(b);
    const cur = await this.prisma.organization.findUnique({ where: { id: u.orgId } });
    const o = await this.prisma.organization.update({ where: { id: u.orgId }, data: { name: d.name, settings: d.settings ? { ...(cur.settings as any), ...d.settings, ...(d.settings.currency ? { currency: d.settings.currency.toUpperCase() } : {}) } : undefined } });
    this.currency.invalidate(u.orgId);
    await this.audit.log(u.orgId, u.id, 'organization', u.orgId, 'update', d);
    return { id: o.id, name: o.name, settings: o.settings };
  }
}

// Records of admin-defined custom objects
@ApiTags('custom-objects')
@Controller('objects')
export class CustomRecordsController {
  constructor(private prisma: PrismaService, private audit: AuditService, private crud: CrudService) {}

  private async obj(u: AuthUser, apiName: string) {
    const o = await this.prisma.customObject.findFirst({ where: { organizationId: u.orgId, apiName } });
    if (!o) throw new NotFoundException('Unknown object');
    return o;
  }

  // Validate against the object's field definitions (reuses the custom-field validator by temporarily mapping defs).
  private validate(o: any, input: any, existing: any, isCreate: boolean) {
    const out: Record<string, any> = { ...(existing || {}) };
    for (const f of (o.fields as any[]) || []) {
      const provided = Object.prototype.hasOwnProperty.call(input || {}, f.key);
      if (!provided && !isCreate) continue;
      let v = input?.[f.key];
      if (v === undefined || v === null || v === '') {
        if (f.required) throw new BadRequestException(`${f.label} is required`);
        delete out[f.key]; continue;
      }
      if (f.type === 'number' || f.type === 'currency') { v = Number(v); if (!isFinite(v)) throw new BadRequestException(`${f.label} must be a number`); }
      else if (f.type === 'checkbox') v = v === true || v === 'true';
      else if (f.type === 'date' || f.type === 'datetime') { const d = new Date(v); if (isNaN(d.getTime())) throw new BadRequestException(`${f.label} must be a date`); v = d.toISOString(); }
      else if (f.type === 'dropdown') { if (!(f.options || []).includes(String(v))) throw new BadRequestException(`${f.label}: invalid option`); v = String(v); }
      else v = String(v).slice(0, 2000);
      out[f.key] = v;
    }
    return out;
  }

  @Get(':apiName/records')
  async list(@CurrentUser() u: AuthUser, @Param('apiName') apiName: string, @Query() q: any) {
    assertCan(u, 'customRecords', 'read');
    const o = await this.obj(u, apiName);
    const page = Math.max(1, parseInt(q.page) || 1); const pageSize = Math.min(200, Math.max(1, parseInt(q.pageSize) || 25));
    const where = { organizationId: u.orgId, objectId: o.id };
    const [rows, total] = await Promise.all([
      this.prisma.customObjectRecord.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.customObjectRecord.count({ where }),
    ]);
    return { object: { apiName: o.apiName, label: o.label, pluralLabel: o.pluralLabel, fields: o.fields }, data: rows, meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) } };
  }

  @Post(':apiName/records')
  async create(@CurrentUser() u: AuthUser, @Param('apiName') apiName: string, @Body() b: any, @ClientIp() ip: string) {
    assertCan(u, 'customRecords', 'create');
    const o = await this.obj(u, apiName);
    const row = await this.prisma.customObjectRecord.create({ data: { organizationId: u.orgId, objectId: o.id, ownerId: u.id, data: this.validate(o, b?.data, null, true) } });
    await this.audit.log(u.orgId, u.id, `objects:${apiName}`, row.id, 'create', null, ip);
    return row;
  }

  @Put(':apiName/records/:id')
  put(@CurrentUser() u: AuthUser, @Param('apiName') apiName: string, @Param('id') id: string, @Body() b: any, @ClientIp() ip: string) {
    return this.update(u, apiName, id, b, ip);
  }

  @Patch(':apiName/records/:id')
  async update(@CurrentUser() u: AuthUser, @Param('apiName') apiName: string, @Param('id') id: string, @Body() b: any, @ClientIp() ip: string) {
    assertCan(u, 'customRecords', 'update');
    const o = await this.obj(u, apiName);
    const ex = await this.prisma.customObjectRecord.findFirst({ where: { id, organizationId: u.orgId, objectId: o.id } });
    if (!ex) throw new NotFoundException();
    const row = await this.prisma.customObjectRecord.update({ where: { id }, data: { data: this.validate(o, b?.data, ex.data, false) } });
    await this.audit.log(u.orgId, u.id, `objects:${apiName}`, id, 'update', null, ip);
    return row;
  }

  @Delete(':apiName/records/:id')
  async remove(@CurrentUser() u: AuthUser, @Param('apiName') apiName: string, @Param('id') id: string, @ClientIp() ip: string) {
    assertCan(u, 'customRecords', 'delete');
    const o = await this.obj(u, apiName);
    await this.prisma.customObjectRecord.deleteMany({ where: { id, organizationId: u.orgId, objectId: o.id } });
    await this.audit.log(u.orgId, u.id, `objects:${apiName}`, id, 'delete', null, ip);
    return { ok: true };
  }
}

@ApiTags('workflows')
@Controller('workflows')
export class WorkflowAdminController {
  constructor(private prisma: PrismaService) {}

  @Get('executions')
  async executions(@CurrentUser() u: AuthUser, @Query() q: any) {
    assertCan(u, 'workflows', 'read');
    const page = Math.max(1, parseInt(q.page) || 1); const pageSize = Math.min(200, Math.max(1, parseInt(q.pageSize) || 50));
    const where: any = { organizationId: u.orgId }; if (q.ruleId) where.ruleId = q.ruleId;
    const [rows, total] = await Promise.all([
      this.prisma.workflowExecution.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.workflowExecution.count({ where }),
    ]);
    return { data: rows, meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) } };
  }
}
