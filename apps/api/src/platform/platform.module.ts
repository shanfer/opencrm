import { Module } from '@nestjs/common';
import { AttachmentsController, HealthController, NotificationsController } from './platform.controller';

@Module({ controllers: [HealthController, NotificationsController, AttachmentsController] })
export class PlatformModule {}
