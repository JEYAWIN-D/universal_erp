import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

@Injectable()
export class ProductionExecutionService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
  ) {}

  async listOperationLogs(actor: AuthenticatedActor, productionOrderId?: string) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.productionOperationLog.findMany({
        where: {
          tenantId: actor.tenantId,
          ...(productionOrderId ? { productionOrderId } : {}),
        },
        orderBy: [{ startedAt: 'desc' }],
        take: 100,
      }),
    );
  }

  /**
   * Manual raw-material issue to a Production Order.
   * Switches consumptionMode to MANUAL_ISSUE so completion will not double-deduct via backflush.
   */
  async issueMaterialManually(
    actor: AuthenticatedActor,
    productionOrderId: string,
    input: { itemId: string; qty: string; batchNo?: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    const qty = new Decimal(input.qty);

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const order = await tx.productionOrder.findFirst({
        where: { tenantId: actor.tenantId, id: productionOrderId },
      });
      if (!order) {
        throw new NotFoundException({
          code: 'PRODUCTION_ORDER_NOT_FOUND',
          detail: 'Production order was not found.',
        });
      }
      if (order.status === 'COMPLETED' || order.status === 'CANCELLED') {
        throw new DomainConflictException(
          `Cannot issue material to order in status ${order.status}.`,
          1,
          'INVALID_PO_STATE',
        );
      }

      const bal = await tx.stockBalance.findFirst({
        where: {
          tenantId: actor.tenantId,
          warehouseId: order.warehouseId,
          itemId: input.itemId,
          batchNo: input.batchNo ?? '',
          stockStatus: 'AVAILABLE',
        },
      });
      const unitCost = bal ? bal.avgUnitCost.toString() : '0.0000';

      await this.inventory.recordMovement(tx, {
        tenantId: actor.tenantId,
        warehouseId: order.warehouseId,
        itemId: input.itemId,
        batchNo: input.batchNo ?? '',
        stockStatus: 'AVAILABLE',
        qtyDelta: qty.negated().toFixed(6),
        unitCost,
        sourceDocType: 'PRODUCTION_ISSUE',
        sourceDocId: order.id,
        actorId: actor.userId,
      });

      const addedCost = qty.times(unitCost).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
      const updated = await tx.productionOrder.update({
        where: { id: order.id },
        data: {
          status: 'IN_PROGRESS',
          consumptionMode: 'MANUAL_ISSUE',
          wipMaterialCost: new Decimal(order.wipMaterialCost.toString()).plus(addedCost).toFixed(4),
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PRODUCTION_MATERIAL_ISSUED',
        entityType: 'PRODUCTION_ORDER',
        entityId: order.id,
        afterJson: {
          itemId: input.itemId,
          qty: qty.toFixed(6),
          consumptionMode: 'MANUAL_ISSUE',
          addedCost: addedCost.toFixed(4),
        },
        correlationId,
      });

      return updated;
    });
  }

  async recordOperationLog(
    actor: AuthenticatedActor,
    productionOrderId: string,
    input: {
      routingSeqNo: number;
      operationName: string;
      workCentreId?: string;
      machineId?: string;
      goodQty: string;
      rejectedQty?: string;
      reworkQty?: string;
      scrapQty?: string;
      downtimeMinutes?: number;
      remarks?: string;
      complete?: boolean;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.complete' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const order = await tx.productionOrder.findFirst({
        where: { tenantId: actor.tenantId, id: productionOrderId },
      });
      if (!order) {
        throw new NotFoundException({
          code: 'PRODUCTION_ORDER_NOT_FOUND',
          detail: 'Production order was not found.',
        });
      }

      const log = await tx.productionOperationLog.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          productionOrderId: order.id,
          routingSeqNo: input.routingSeqNo,
          operationName: input.operationName,
          workCentreId: input.workCentreId ?? null,
          machineId: input.machineId ?? null,
          operatorId: actor.userId,
          status: input.complete ? 'COMPLETED' : 'IN_PROGRESS',
          goodQty: input.goodQty,
          rejectedQty: input.rejectedQty ?? '0',
          reworkQty: input.reworkQty ?? '0',
          scrapQty: input.scrapQty ?? '0',
          downtimeMinutes: input.downtimeMinutes ?? 0,
          remarks: input.remarks ?? null,
          endedAt: input.complete ? new Date() : null,
        },
      });

      await tx.productionOrder.update({
        where: { id: order.id },
        data: {
          status: 'IN_PROGRESS',
          producedQty: new Decimal(order.producedQty.toString()).plus(input.goodQty).toFixed(6),
          scrapQty: new Decimal(order.scrapQty.toString()).plus(input.scrapQty ?? '0').toFixed(6),
          reworkQty: new Decimal(order.reworkQty.toString()).plus(input.reworkQty ?? '0').toFixed(6),
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PRODUCTION_OPERATION_LOGGED',
        entityType: 'PRODUCTION_ORDER',
        entityId: order.id,
        afterJson: {
          operationName: input.operationName,
          goodQty: input.goodQty,
          scrapQty: input.scrapQty ?? '0',
          reworkQty: input.reworkQty ?? '0',
          downtimeMinutes: input.downtimeMinutes ?? 0,
        },
        correlationId,
      });

      return log;
    });
  }
}
