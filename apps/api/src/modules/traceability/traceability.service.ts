import { Injectable } from '@nestjs/common';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';

@Injectable()
export class TraceabilityService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  async recordEvent(
    actor: AuthenticatedActor,
    input: {
      traceCode: string;
      entityType: string;
      entityId: string;
      batchNo?: string;
      serialNo?: string;
      action: string;
      factoryId?: string;
      locationCode?: string;
      qty?: string;
      uomCode?: string;
      parentTraceCode?: string;
      linkType?: string;
      deviceTime?: string;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const event = await tx.traceEvent.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          traceCode: input.traceCode.trim().toUpperCase(),
          entityType: input.entityType,
          entityId: input.entityId,
          batchNo: input.batchNo ?? null,
          serialNo: input.serialNo ?? null,
          action: input.action,
          factoryId: input.factoryId ?? null,
          locationCode: input.locationCode ?? null,
          qty: input.qty ?? null,
          uomCode: input.uomCode ?? null,
          actorId: actor.userId,
          deviceTime: input.deviceTime ? new Date(input.deviceTime) : new Date(),
        },
      });

      if (input.parentTraceCode) {
        await tx.traceLink.create({
          data: {
            id: newUuidV7(),
            tenantId: actor.tenantId,
            parentTraceCode: input.parentTraceCode.trim().toUpperCase(),
            childTraceCode: event.traceCode,
            linkType: input.linkType ?? 'PRODUCED_FROM',
            qty: input.qty ?? null,
          },
        });
      }

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'TRACE_EVENT_RECORDED',
        entityType: 'TRACE_EVENT',
        entityId: event.id,
        afterJson: { traceCode: event.traceCode, action: event.action },
        correlationId,
      });

      return event;
    });
  }

  async traceByCode(actor: AuthenticatedActor, rawCode: string) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    const traceCode = rawCode.trim().toUpperCase();

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const [events, backwardLinks, forwardLinks] = await Promise.all([
        tx.traceEvent.findMany({
          where: {
            tenantId: actor.tenantId,
            OR: [{ traceCode }, { batchNo: traceCode }, { serialNo: traceCode }],
          },
          orderBy: { deviceTime: 'asc' },
        }),
        tx.traceLink.findMany({
          where: { tenantId: actor.tenantId, childTraceCode: traceCode },
          orderBy: { createdAt: 'asc' },
        }),
        tx.traceLink.findMany({
          where: { tenantId: actor.tenantId, parentTraceCode: traceCode },
          orderBy: { createdAt: 'asc' },
        }),
      ]);

      return {
        traceCode,
        events,
        backwardParents: backwardLinks,
        forwardChildren: forwardLinks,
      };
    });
  }
}
