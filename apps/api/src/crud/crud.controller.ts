import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Put, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { ClientIp, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/perms';
import { CrudService } from './crud.service';

// Factory generating a standard REST controller for a resource.
// NOTE: controllers with extra routes under the same prefix must be registered BEFORE these in the module,
// otherwise ':id' would capture literal paths such as 'board' or 'import'.
export function makeCrudController(route: string, key: string, withExport = true) {
  @ApiTags(route)
  @Controller(route)
  class GeneratedCrudController {
    constructor(@Inject(CrudService) private crud: CrudService) {}

    @Get() list(@CurrentUser() u: AuthUser, @Query() q: any) { return this.crud.list(key, u, q); }

    @Get('export')
    async export(@CurrentUser() u: AuthUser, @Query() q: any, @Res() res: Response) {
      if (!withExport) { res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } }); return; }
      const csv = await this.crud.exportCsv(key, u, q);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${route}.csv"`);
      res.send(csv);
    }

    @Get(':id') one(@CurrentUser() u: AuthUser, @Param('id') id: string) { return this.crud.get(key, u, id); }
    @Post() create(@CurrentUser() u: AuthUser, @Body() b: any, @ClientIp() ip: string) { return this.crud.create(key, u, b, 'user', ip); }
    @Patch(':id') patch(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: any, @ClientIp() ip: string) { return this.crud.update(key, u, id, b, 'user', ip); }
    @Put(':id') put(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: any, @ClientIp() ip: string) { return this.crud.update(key, u, id, b, 'user', ip); }
    @Delete(':id') remove(@CurrentUser() u: AuthUser, @Param('id') id: string, @ClientIp() ip: string) { return this.crud.remove(key, u, id, ip); }
  }
  return GeneratedCrudController;
}
