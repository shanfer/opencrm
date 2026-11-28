import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma.service';
import { NotifyService } from '../common/notify.service';
import { AuditService } from '../common/audit.service';
import { QueueService } from '../common/queue.service';
import { evaluateConditions, renderTemplate } from '../lib/conditions';
import type { RecordEvent } from '../crud/crud.service';

const MODELS: Record<string, string> = { leads: 'lead', accounts: 'account', contacts: 'contact', opportunities: 'opportunity', activities: 'activity' };
const OWNER_FIELD: Record<string, string> = { leads: 'ownerId', accounts: 'ownerId', contacts: 'ownerId', opportunities: 'ownerId', activities: 'assigneeId' };
// update_field is limited to these simple fields to keep rules safe
const SETTABLE: Record<string, string[]> = {
  leads: ['status', 'rating', 'source'], opportunities: ['probability', 'competitors'], activities: ['priority', 'status'], accounts: ['industry'], contacts: ['department'],
};

@Injectable()
export class WorkflowService {
  private log = new Logger('Workflow');
  constructor(private prisma: PrismaService, private notify: NotifyService, private audit: AuditService, private queues: QueueService) {}

  private async enrich(resource: string, orgId: string, rec: any, cache: Map<string, any>) {
    if (!rec) return rec;
    const out = { ...rec };
    for (const k of Object.keys(out)) if (out[k] && typeof out[k] === 'object' && typeof out[k].toNumber === 'function') out[k] = out[k].toNumber();
    if (resource === 'opportunities' && rec.stageId) {
      let st = cache.get(rec.stageId);
      if (!st) { st = await this.prisma.opportunityStage.findFirst({ where: { id: rec.stageId, organizationId: orgId } }); cache.set(rec.stageId, st); }
      out.stageName = st?.name; out.isWon = st?.isWon; out.isLost = st?.isLost;
    }
    return out;
  }

  @OnEvent('record.event', { async: true })
  async handle(ev: RecordEvent) {
    try {
      if (ev.source === 'workflow') return; // loop protection
      if (!MODELS[ev.resource] || ev.event === 'deleted') return;
      const rules = await this.prisma.workflowRule.findMany({ where: { organizationId: ev.orgId, isActive: true, entity: ev.resource, event: ev.event } });
      if (!rules.length) return;
      const cache = new Map<string, any>();
      const record = await this.enrich(ev.resource, ev.orgId, ev.record, cache);
      const before = ev.before ? await this.enrich(ev.resource, ev.orgId, ev.before, cache) : undefined;
      for (const rule of rules) {
        if (!evaluateConditions(rule.conditions as any, record, before)) continue;
        await this.run(rule, ev, record);
      }
    } catch (e: any) {
      this.log.error(`Workflow handler failed: ${e?.message}`);
    }
  }

  private async run(rule: any, ev: RecordEvent, record: any) {
    const results: any[] = [];
    try {
      for (const a of (rule.actions as any[]) || []) results.push(await this.action(a, ev, record));
      await this.prisma.workflowExecution.create({ data: { organizationId: ev.orgId, ruleId: rule.id, ruleName: rule.name, entity: ev.resource, entityId: record.id, status: 'success', result: results as any } });
    } catch (e: any) {
      await this.prisma.workflowExecution.create({ data: { organizationId: ev.orgId, ruleId: rule.id, ruleName: rule.name, entity: ev.resource, entityId: record.id, status: 'error', error: String(e?.message || e).slice(0, 500), result: results as any } });
    }
  }

  private ownerOf(resource: string, record: any): string | null {
    return record[OWNER_FIELD[resource]] || record.ownerId || record.assigneeId || null;
  }

  private async resolveUser(orgId: string, who: string | undefined, resource: string, record: any): Promise<string | null> {
    if (!who || who === 'owner') return this.ownerOf(resource, record);
    const u = await this.prisma.user.findFirst({ where: { id: who, organizationId: orgId, status: 'active' }, select: { id: true } });
    return u?.id || null;
  }

  private async action(a: any, ev: RecordEvent, record: any) {
    const model = (this.prisma as any)[MODELS[ev.resource]];
    switch (a.type) {
      case 'assign_owner': {
        const field = OWNER_FIELD[ev.resource];
        let ownerId: string | null = null;
        if (a.mode === 'user') ownerId = await this.resolveUser(ev.orgId, a.userId, ev.resource, record);
        else if (a.mode === 'queue') ownerId = await this.queues.pick(ev.orgId, a.queueId);
        else {
          const candidates = await this.prisma.user.findMany({ where: { organizationId: ev.orgId, status: 'active', role: { name: a.roleName || 'Sales Representative' } }, select: { id: true } });
          if (!candidates.length) throw new Error('No eligible users for round-robin assignment');
          const counts = await model.groupBy({ by: [field], where: { organizationId: ev.orgId, [field]: { in: candidates.map((c) => c.id) } }, _count: { _all: true } });
          const m = new Map<string, number>(counts.map((c: any) => [c[field], c._count._all]));
          ownerId = candidates.sort((x, y) => (m.get(x.id) || 0) - (m.get(y.id) || 0))[0].id;
        }
        if (!ownerId) throw new Error('Could not resolve owner');
        await model.update({ where: { id: record.id }, data: { [field]: ownerId } });
        await this.audit.log(ev.orgId, null, ev.resource, record.id, 'update', { [field]: { from: record[field] ?? null, to: ownerId } });
        await this.notify.send(ev.orgId, ownerId, { type: 'assignment', title: 'New record assigned to you', link: `/${ev.resource}/${record.id}` });
        return { assigned: ownerId };
      }
      case 'create_task': {
        const assignee = await this.resolveUser(ev.orgId, a.assignTo, ev.resource, record);
        const due = new Date(Date.now() + Number(a.dueInDays ?? 1) * 86400_000);
        const t = await this.prisma.activity.create({
          data: {
            organizationId: ev.orgId, type: 'Task', subject: renderTemplate(a.subject || 'Follow up', record).slice(0, 255),
            priority: ['Low', 'Normal', 'High'].includes(a.priority) ? a.priority : 'Normal', dueAt: due,
            assigneeId: assignee, createdById: ev.actorId || assignee,
            relatedType: ev.resource === 'activities' ? null : ev.resource, relatedId: ev.resource === 'activities' ? null : record.id,
          },
        });
        await this.notify.send(ev.orgId, assignee, { type: 'task', title: `New task: ${t.subject}`, link: `/activities/${t.id}` });
        return { taskId: t.id };
      }
      case 'notify': {
        const to = await this.resolveUser(ev.orgId, a.to, ev.resource, record);
        await this.notify.send(ev.orgId, to, { type: 'workflow', title: renderTemplate(a.title || 'Notification', record).slice(0, 255), body: renderTemplate(a.body || '', record).slice(0, 1000), link: `/${ev.resource}/${record.id}` });
        return { notified: to };
      }
      case 'update_field': {
        if (!(SETTABLE[ev.resource] || []).includes(a.field)) throw new Error(`Field not allowed: ${a.field}`);
        await model.update({ where: { id: record.id }, data: { [a.field]: a.value } });
        await this.audit.log(ev.orgId, null, ev.resource, record.id, 'update', { [a.field]: { from: record[a.field] ?? null, to: a.value } });
        return { updated: a.field };
      }
      default: throw new Error(`Unknown action type: ${a.type}`);
    }
  }
}
