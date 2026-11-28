import { Module } from '@nestjs/common';
import { makeCrudController } from '../crud/crud.controller';
import { EmailController } from './email.controller';
import { ViewsController, CustomReportsController } from './views.controller';
import { DuplicatesController } from './duplicates.controller';
import { WebFormsController, PublicFormsController } from './forms.controller';
import { ForecastController } from './forecast.controller';

@Module({
  controllers: [
    EmailController, ViewsController, CustomReportsController, DuplicatesController, WebFormsController, PublicFormsController, ForecastController,
    makeCrudController('email-templates', 'emailTemplates', false),
    makeCrudController('lead-queues', 'queues', false),
  ],
})
export class ExtrasModule {}
