import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';

@Injectable()
export class CalendarService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  async listEvents(
    actor: AuthenticatedActor,
    filters?: { from?: string; to?: string; factoryId?: string; eventType?: string },
  ) {
    this.policy.assertCan({ actor, permission: 'org.companies.company.read' });

    const fromDate = filters?.from ? new Date(filters.from) : undefined;
    const toDate = filters?.to ? new Date(filters.to) : undefined;

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const [customEvents, pos, machines, leaves] = await Promise.all([
        tx.calendarEvent.findMany({
          where: {
            tenantId: actor.tenantId,
            ...(filters?.factoryId ? { factoryId: filters.factoryId } : {}),
            ...(filters?.eventType ? { eventType: filters.eventType } : {}),
            ...(fromDate || toDate
              ? {
                  startAt: {
                    ...(fromDate ? { gte: fromDate } : {}),
                    ...(toDate ? { lte: toDate } : {}),
                  },
                }
              : {}),
          },
          orderBy: { startAt: 'asc' },
          take: 200,
        }),
        tx.purchaseOrder.findMany({
          where: { tenantId: actor.tenantId, expectedDate: { not: null }, status: { not: 'CANCELLED' } },
          select: { id: true, documentNumber: true, draftNumber: true, expectedDate: true },
          take: 50,
        }),
        tx.machine.findMany({
          where: { tenantId: actor.tenantId, nextCalibrationDueAt: { not: null } },
          select: { id: true, code: true, name: true, nextCalibrationDueAt: true },
          take: 50,
        }),
        tx.leaveApplication.findMany({
          where: { tenantId: actor.tenantId, status: 'APPROVED' },
          select: { id: true, employeeId: true, fromDate: true, toDate: true },
          take: 50,
        }),
      ]);

      const sourced = [
        ...pos.map((po) => ({
          id: `po-${po.id}`,
          title: `PO Delivery: ${po.documentNumber ?? po.draftNumber}`,
          eventType: 'PO_DELIVERY',
          startAt: po.expectedDate!.toISOString(),
          endAt: po.expectedDate!.toISOString(),
          isAllDay: true,
          sourceDocType: 'PURCHASE_ORDER',
          sourceDocId: po.id,
        })),
        ...machines.map((m) => ({
          id: `cal-${m.id}`,
          title: `Calibration Due: ${m.code} (${m.name})`,
          eventType: 'CALIBRATION',
          startAt: m.nextCalibrationDueAt!.toISOString(),
          endAt: m.nextCalibrationDueAt!.toISOString(),
          isAllDay: true,
          sourceDocType: 'MACHINE',
          sourceDocId: m.id,
        })),
        ...leaves.map((l) => ({
          id: `lv-${l.id}`,
          title: `Approved Leave`,
          eventType: 'LEAVE',
          startAt: l.fromDate.toISOString(),
          endAt: l.toDate.toISOString(),
          isAllDay: true,
          sourceDocType: 'LEAVE_APPLICATION',
          sourceDocId: l.id,
        })),
      ];

      const merged = [
        ...customEvents.map((e) => ({
          ...e,
          startAt: e.startAt.toISOString(),
          endAt: e.endAt.toISOString(),
        })),
        ...sourced,
      ];

      return filters?.eventType
        ? merged.filter((e) => e.eventType === filters.eventType)
        : merged;
    });
  }

  async createEvent(
    actor: AuthenticatedActor,
    input: {
      title: string;
      eventType: string;
      startAt: string;
      endAt: string;
      factoryId?: string;
      departmentId?: string;
      isAllDay?: boolean;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'org.setup.wizard.execute' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const created = await tx.calendarEvent.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          factoryId: input.factoryId ?? null,
          departmentId: input.departmentId ?? null,
          title: input.title,
          eventType: input.eventType,
          startAt: new Date(input.startAt),
          endAt: new Date(input.endAt),
          isAllDay: input.isAllDay ?? false,
          createdBy: actor.userId,
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'CALENDAR_EVENT_CREATED',
        entityType: 'CALENDAR_EVENT',
        entityId: created.id,
        afterJson: { title: created.title, eventType: created.eventType },
        correlationId,
      });
      return created;
    });
  }

  async rescheduleEvent(
    actor: AuthenticatedActor,
    id: string,
    input: { startAt: string; endAt: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'org.setup.wizard.execute' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.calendarEvent.findFirst({
        where: { tenantId: actor.tenantId, id },
      });
      if (!existing) {
        throw new NotFoundException({ code: 'EVENT_NOT_FOUND', detail: 'Calendar event not found.' });
      }
      const updated = await tx.calendarEvent.update({
        where: { id: existing.id },
        data: { startAt: new Date(input.startAt), endAt: new Date(input.endAt) },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'CALENDAR_EVENT_RESCHEDULED',
        entityType: 'CALENDAR_EVENT',
        entityId: updated.id,
        afterJson: { startAt: input.startAt, endAt: input.endAt },
        correlationId,
      });
      return updated;
    });
  }
}
