import { Module } from '@nestjs/common';
import { WorkflowService } from './workflow.service';
import { SchedulerService } from './scheduler.service';

@Module({ providers: [WorkflowService, SchedulerService] })
export class WorkflowModule {}
