import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma.service';
import { NotifyService } from '../common/notify.service';

@Injectable()
export class SchedulerService {
  private log = new Logger('Scheduler');
  constructor(private prisma: PrismaService, private events: EventEmitter2, private notify: NotifyService) {}

  // Overdue tasks -> emit 'overdue' events (workflow rules decide what happens)
  @Cron('*/5 * * * *')
  async overdue() {
    try {
      const rows = await this.prisma.activity.findMany({
        where: { status: { in: ['Open', 'In Progress'] }, dueAt: { lt: new Date() }, overdueNotified: false, deletedAt: null }, take: 200,
      });
      for (const r of rows) {
        await this.prisma.activity.update({ where: { id: r.id }, data: { overdueNotified: true } });
        this.events.emit('record.event', { orgId: r.organizationId, resource: 'activities', event: 'overdue', record: r, actorId: null, source: 'system' });
      }
    } catch (e: any) { this.log.error(e?.message); }
  }

  // Reminders
  @Cron('* * * * *')
  async reminders() {
    try {
      const rows = await this.prisma.activity.findMany({
        where: { status: { in: ['Open', 'In Progress'] }, remindAt: { lte: new Date() }, reminderSent: false, deletedAt: null }, take: 200,
      });
      for (const r of rows) {
        await this.prisma.activity.update({ where: { id: r.id }, data: { reminderSent: true } });
        await this.notify.send(r.organizationId, r.assigneeId, { type: 'reminder', title: `Reminder: ${r.subject}`, link: `/activities/${r.id}` });
      }
    } catch (e: any) { this.log.error(e?.message); }
  }

  @Cron('0 3 * * *')
  async cleanup() {
    try {
      await this.prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
      await this.prisma.authToken.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 7 * 86400_000) } } });
    } catch (e: any) { this.log.error(e?.message); }
  }
}
