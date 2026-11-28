import { Global, Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { AuditService } from './audit.service';
import { MailService } from './mail.service';
import { NotifyService } from './notify.service';
import { CrudService } from '../crud/crud.service';
import { CurrencyService } from './currency.service';
import { QueueService } from './queue.service';
import { RoleSyncService } from './role-sync.service';

@Global()
@Module({
  providers: [PrismaService, AuditService, MailService, NotifyService, CrudService, CurrencyService, QueueService, RoleSyncService],
  exports: [PrismaService, AuditService, MailService, NotifyService, CrudService, CurrencyService, QueueService],
})
export class CommonModule {}
