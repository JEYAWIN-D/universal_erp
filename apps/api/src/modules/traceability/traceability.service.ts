import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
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

  async listRecalls(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.recallCase.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { initiatedAt: 'desc' },
        take: 50,
      }),
    );
  }

  /**
   * One-click Recall: blocks all matching non-rejected stock batches and logs RecallCase + AuditEvent.
   */
  async initiateRecall(
    actor: AuthenticatedActor,
    input: { traceCode: string; reason: string; severity?: 'MEDIUM' | 'HIGH' | 'CRITICAL' },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    const traceCode = input.traceCode.trim().toUpperCase();

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const matchingBalances = await tx.stockBalance.findMany({
        where: {
          tenantId: actor.tenantId,
          batchNo: traceCode,
          stockStatus: { in: ['AVAILABLE', 'QC_PENDING', 'QUARANTINE'] },
          qtyOnHand: { gt: 0 },
        },
      });

      let totalBlocked = new Decimal(0);
      for (const bal of matchingBalances) {
        totalBlocked = totalBlocked.plus(bal.qtyOnHand.toString());
        await tx.stockBalance.update({
          where: { id: bal.id },
          data: { stockStatus: 'BLOCKED' },
        });
      }

      const recallNumber = `RCL-${Date.now().toString().slice(-6)}`;
      const recall = await tx.recallCase.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          recallNumber,
          traceCode,
          reason: input.reason,
          severity: input.severity ?? 'HIGH',
          blockedStockQty: totalBlocked.toFixed(6),
          blockedBatchCount: matchingBalances.length,
          status: 'BLOCKED',
          initiatedBy: actor.userId,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'RECALL_INITIATED',
        entityType: 'RECALL_CASE',
        entityId: recall.id,
        afterJson: {
          recallNumber,
          traceCode,
          blockedStockQty: totalBlocked.toFixed(6),
          blockedBatchCount: matchingBalances.length,
        },
        correlationId,
      });

      return recall;
    });
  }

  async listJobWorkOrders(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    const now = Date.now();
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const rows = await tx.jobWorkOrder.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return rows.map((j) => ({
        ...j,
        isOverdue: j.status !== 'COMPLETED' && j.dueDate !== null && j.dueDate.getTime() < now,
      }));
    });
  }

  async createJobWorkOrder(
    actor: AuthenticatedActor,
    input: {
      vendorId: string;
      productionOrderId?: string;
      itemId: string;
      qtySent: string;
      jobCharges?: string;
      dueDate?: string;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const challanNumber = `JW-${Date.now().toString().slice(-6)}`;
      const created = await tx.jobWorkOrder.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          challanNumber,
          vendorId: input.vendorId,
          productionOrderId: input.productionOrderId ?? null,
          itemId: input.itemId,
          qtySent: input.qtySent,
          jobCharges: input.jobCharges ?? '0.0000',
          dueDate: input.dueDate ? new Date(input.dueDate) : null,
          status: 'SENT',
          createdBy: actor.userId,
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'JOB_WORK_CHALLAN_ISSUED',
        entityType: 'JOB_WORK_ORDER',
        entityId: created.id,
        afterJson: { challanNumber, qtySent: input.qtySent },
        correlationId,
      });
      return created;
    });
  }

  async receiveJobWork(
    actor: AuthenticatedActor,
    id: string,
    input: { qtyReceived: string; lossQty?: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.jobWorkOrder.findFirst({ where: { tenantId: actor.tenantId, id } });
      if (!existing) {
        throw new NotFoundException({ code: 'JOB_WORK_NOT_FOUND', detail: 'Job work challan not found.' });
      }
      const nextRecv = new Decimal(existing.qtyReceived.toString()).plus(input.qtyReceived);
      const nextLoss = new Decimal(existing.lossQty.toString()).plus(input.lossQty ?? '0');
      const sent = new Decimal(existing.qtySent.toString());
      const status = nextRecv.plus(nextLoss).gte(sent) ? 'COMPLETED' : 'PARTIAL_RECEIVED';

      const updated = await tx.jobWorkOrder.update({
        where: { id: existing.id },
        data: {
          qtyReceived: nextRecv.toFixed(6),
          lossQty: nextLoss.toFixed(6),
          status,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'JOB_WORK_RECEIVED',
        entityType: 'JOB_WORK_ORDER',
        entityId: updated.id,
        afterJson: { qtyReceived: nextRecv.toFixed(6), lossQty: nextLoss.toFixed(6), status },
        correlationId,
      });
      return updated;
    });
  }
}
