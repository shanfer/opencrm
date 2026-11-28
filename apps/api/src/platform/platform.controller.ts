import {
  BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query, Res, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { existsSync, mkdirSync } from 'fs';
import { unlink, writeFile } from 'fs/promises';
import { join, resolve } from 'path';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma.service';
import { AuditService } from '../common/audit.service';
import { CrudService } from '../crud/crud.service';
import { assertCan, CurrentUser, Public } from '../common/decorators';
import { AuthUser, can } from '../common/perms';
import { RELATED_MODELS } from '../crud/resources';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private prisma: PrismaService) {}
  @Public() @Get()
  async health() { await this.prisma.$queryRaw`SELECT 1`; return { status: 'ok', time: new Date().toISOString() }; }
}

@ApiTags('notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() u: AuthUser, @Query('unread') unread?: string) {
    const where: any = { userId: u.id, organizationId: u.orgId };
    if (unread === 'true') where.readAt = null;
    const [data, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.notification.count({ where: { userId: u.id, organizationId: u.orgId, readAt: null } }),
    ]);
    return { data, unreadCount };
  }

  @Post('read-all')
  async readAll(@CurrentUser() u: AuthUser) {
    await this.prisma.notification.updateMany({ where: { userId: u.id, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }

  @Patch(':id/read')
  async read(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    await this.prisma.notification.updateMany({ where: { id, userId: u.id }, data: { readAt: new Date() } });
    return { ok: true };
  }
}

const UPLOAD_DIR = () => process.env.UPLOAD_DIR || './uploads';
const MAX_BYTES = () => Number(process.env.MAX_UPLOAD_MB || 10) * 1024 * 1024;
const BLOCKED_EXT = /\.(exe|bat|cmd|sh|msi|com|scr|js|jar|php|html?|svg)$/i;

@ApiTags('attachments')
@Controller('attachments')
export class AttachmentsController {
  constructor(private prisma: PrismaService, private audit: AuditService, private crud: CrudService) {}

  private async ensureParent(u: AuthUser, type: string, id: string) {
    if (!RELATED_MODELS[type]) throw new BadRequestException('Invalid related type');
    if (type === 'quotes') { assertCan(u, 'quotes', 'read'); const q = await this.prisma.quote.findFirst({ where: { id, organizationId: u.orgId, deletedAt: null } }); if (!q) throw new NotFoundException(); }
    else await this.crud.get(type, u, id); // enforces read permission + record scope
  }

  @Get()
  async list(@CurrentUser() u: AuthUser, @Query('relatedType') t: string, @Query('relatedId') id: string) {
    assertCan(u, 'attachments', 'read');
    await this.ensureParent(u, t, id);
    const data = await this.prisma.attachment.findMany({ where: { organizationId: u.orgId, relatedType: t, relatedId: id }, orderBy: { createdAt: 'desc' } });
    return { data: data.map(({ storageKey, ...r }) => r) };
  }

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: Number(process.env.MAX_UPLOAD_MB || 10) * 1024 * 1024 } }))
  async upload(@CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File, @Body() b: any) {
    assertCan(u, 'attachments', 'create');
    if (!file) throw new BadRequestException('file is required');
    if (file.size > MAX_BYTES()) throw new BadRequestException('File too large');
    await this.ensureParent(u, b?.relatedType, b?.relatedId);
    const original = (file.originalname || 'file').replace(/[^\w.\- ]+/g, '_').slice(0, 150);
    if (BLOCKED_EXT.test(original)) throw new BadRequestException('This file type is not allowed');
    const dir = join(UPLOAD_DIR(), u.orgId);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const key = randomUUID();
    await writeFile(join(dir, key), file.buffer);
    const row = await this.prisma.attachment.create({
      data: { organizationId: u.orgId, relatedType: b.relatedType, relatedId: b.relatedId, filename: original, mime: file.mimetype || 'application/octet-stream', size: file.size, storageKey: key, uploadedById: u.id },
    });
    await this.audit.log(u.orgId, u.id, b.relatedType, b.relatedId, 'attach', { filename: original });
    const { storageKey, ...rest } = row;
    return rest;
  }

  @Get(':id/download')
  async download(@CurrentUser() u: AuthUser, @Param('id') id: string, @Res() res: Response) {
    assertCan(u, 'attachments', 'read');
    const a = await this.prisma.attachment.findFirst({ where: { id, organizationId: u.orgId } });
    if (!a) throw new NotFoundException();
    await this.ensureParent(u, a.relatedType, a.relatedId);
    res.setHeader('Content-Type', 'application/octet-stream'); // never render uploads inline
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(a.filename)}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolve(UPLOAD_DIR(), u.orgId, a.storageKey), (err) => { if (err && !res.headersSent) res.status(404).end(); });
  }

  @Delete(':id')
  async remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    assertCan(u, 'attachments', 'delete');
    const a = await this.prisma.attachment.findFirst({ where: { id, organizationId: u.orgId } });
    if (!a) throw new NotFoundException();
    await this.ensureParent(u, a.relatedType, a.relatedId);
    await this.prisma.attachment.delete({ where: { id } });
    await unlink(join(UPLOAD_DIR(), u.orgId, a.storageKey)).catch(() => undefined);
    await this.audit.log(u.orgId, u.id, a.relatedType, a.relatedId, 'detach', { filename: a.filename });
    return { ok: true };
  }
}
