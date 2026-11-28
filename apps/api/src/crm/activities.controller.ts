import { Controller, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CrudService } from '../crud/crud.service';
import { ClientIp, CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/perms';

@ApiTags('activities')
@Controller('activities')
export class ActivitiesController {
  constructor(private crud: CrudService) {}

  @Post(':id/complete')
  complete(@CurrentUser() u: AuthUser, @Param('id') id: string, @ClientIp() ip: string) {
    return this.crud.update('activities', u, id, { status: 'Completed' }, 'user', ip);
  }
}


// /api/tasks: convenience alias for activities of type Task
import { Body, Delete, Get, Patch, Query } from '@nestjs/common';
@ApiTags('tasks')
@Controller('tasks')
export class TasksController {
  constructor(private crud: CrudService) {}
  @Get() list(@CurrentUser() u: AuthUser, @Query() q: any) { return this.crud.list('activities', u, { ...q, type: 'Task' }); }
  @Post() create(@CurrentUser() u: AuthUser, @Body() b: any, @ClientIp() ip: string) { return this.crud.create('activities', u, { ...b, type: 'Task' }, 'user', ip); }
  @Patch(':id') patch(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() b: any, @ClientIp() ip: string) { return this.crud.update('activities', u, id, b, 'user', ip); }
  @Delete(':id') remove(@CurrentUser() u: AuthUser, @Param('id') id: string, @ClientIp() ip: string) { return this.crud.remove('activities', u, id, ip); }
}
