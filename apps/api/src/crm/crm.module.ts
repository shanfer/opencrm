import { Module } from '@nestjs/common';
import { makeCrudController } from '../crud/crud.controller';
import { LeadsController } from './leads.controller';
import { OpportunitiesController } from './opportunities.controller';
import { ActivitiesController, TasksController } from './activities.controller';
import { CampaignsController } from './campaigns.controller';
import { QuotesController } from './quotes.controller';
import { LookupController } from './lookup.controller';

// Order matters: controllers with literal sub-routes first, generated CRUD controllers last.
@Module({
  controllers: [
    LeadsController, OpportunitiesController, ActivitiesController, TasksController, CampaignsController, QuotesController, LookupController,
    makeCrudController('leads', 'leads'),
    makeCrudController('accounts', 'accounts'),
    makeCrudController('contacts', 'contacts'),
    makeCrudController('opportunities', 'opportunities'),
    makeCrudController('activities', 'activities'),
    makeCrudController('campaigns', 'campaigns'),
    makeCrudController('products', 'products'),
  ],
})
export class CrmModule {}
