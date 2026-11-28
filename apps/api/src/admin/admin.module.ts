import { Module } from '@nestjs/common';
import { makeCrudController } from '../crud/crud.controller';
import { UsersController, RolesController, TeamsController } from './users.controller';
import { AuditController, OrganizationController, CustomRecordsController, WorkflowAdminController } from './misc.controller';

@Module({
  controllers: [
    UsersController, RolesController, TeamsController, AuditController, OrganizationController, CustomRecordsController, WorkflowAdminController,
    makeCrudController('opportunity-stages', 'stages', false),
    makeCrudController('custom-fields', 'customFields', false),
    makeCrudController('custom-objects', 'customObjects', false),
    makeCrudController('workflows', 'workflows', false),
  ],
})
export class AdminModule {}
