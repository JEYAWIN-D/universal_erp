import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import {
  PrismaClient,
  newUuidV7,
  withTenantTransaction,
  type TenantTransactionClient,
} from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import type { StockTransferInput } from '@custom-erp/validation';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { DomainConflictException, DomainValidationException } from '../../common/problem-details.filter.js';

export type StockStatusType =
  | 'AVAILABLE'
  | 'QC_PENDING'
  | 'QUARANTINE'
  | 'REJECTED'
  | 'BLOCKED'
  | 'RESERVED'
  | 'IN_TRANSIT';

export interface StockMovementInput {
  tenantId: string;
  warehouseId: string;
  itemId: string;
  batchNo?: string;
  stockStatus?: StockStatusType;
  qtyDelta: string;
  unitCost: string;
  sourceDocType: string;
  sourceDocId: string;
  actorId: string;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Sole writer of immutable stock_ledger_entries and stock_balances (D-8, D-10).
   * Uses pessimistic row-level locking on stock_balances to prevent overselling.
   */
  async recordMovement(tx: TenantTransactionClient, input: StockMovementInput) {
    const batchNo = input.batchNo ?? '';
    const stockStatus: StockStatusType = input.stockStatus ?? 'AVAILABLE';
    const qtyDelta = new Decimal(input.qtyDelta);
    const unitCost = new Decimal(input.unitCost);

    if (qtyDelta.isZero()) {
      throw new DomainValidationException('Stock movement quantity delta cannot be zero.');
    }

    const warehouse = await tx.warehouse.findFirst({
      where: { tenantId: input.tenantId, id: input.warehouseId },
    });
    if (!warehouse) {
      throw new NotFoundException({ code: 'WAREHOUSE_NOT_FOUND', detail: 'Warehouse was not found.' });
    }

    // Lock existing balance row if present (SELECT ... FOR UPDATE)
    const lockedRows = await tx.$queryRaw<
      Array<{ id: string; qty_on_hand: string; avg_unit_cost: string }>
    >`
      SELECT id, qty_on_hand::text, avg_unit_cost::text
        FROM app.stock_balances
       WHERE tenant_id = ${input.tenantId}::uuid
         AND warehouse_id = ${input.warehouseId}::uuid
         AND item_id = ${input.itemId}::uuid
         AND batch_no = ${batchNo}
         AND stock_status = ${stockStatus}::app."StockStatus"
       FOR UPDATE
    `;

    const existing = lockedRows[0];
    const currentQty = existing ? new Decimal(existing.qty_on_hand) : new Decimal(0);
    const currentAvgCost = existing ? new Decimal(existing.avg_unit_cost) : new Decimal(0);
    const nextQty = currentQty.plus(qtyDelta);

    if (nextQty.isNegative() && !warehouse.allowNegativeStock) {
      throw new DomainConflictException(
        `Insufficient stock in warehouse ${warehouse.code}: available ${currentQty.toFixed(6)}, requested issue ${qtyDelta.abs().toFixed(6)}.`,
        undefined,
        'INSUFFICIENT_STOCK',
      );
    }

    // Weighted average cost on inward movement
    let nextAvgCost = currentAvgCost;
    if (qtyDelta.gt(0) && nextQty.gt(0)) {
      const currentVal = currentQty.times(currentAvgCost);
      const inwardVal = qtyDelta.times(unitCost);
      nextAvgCost = currentVal.plus(inwardVal).div(nextQty).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    }

    const effectiveCost = qtyDelta.gt(0) ? unitCost : currentAvgCost;
    const valueDelta = qtyDelta.times(effectiveCost).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

    if (existing) {
      await tx.stockBalance.update({
        where: { id: existing.id },
        data: {
          qtyOnHand: nextQty.toFixed(6),
          avgUnitCost: nextAvgCost.toFixed(4),
        },
      });
    } else {
      await tx.stockBalance.create({
        data: {
          id: newUuidV7(),
          tenantId: input.tenantId,
          warehouseId: input.warehouseId,
          itemId: input.itemId,
          batchNo,
          stockStatus,
          qtyOnHand: nextQty.toFixed(6),
          avgUnitCost: nextAvgCost.toFixed(4),
        },
      });
    }

    return tx.stockLedgerEntry.create({
      data: {
        id: newUuidV7(),
        tenantId: input.tenantId,
        warehouseId: input.warehouseId,
        itemId: input.itemId,
        batchNo,
        stockStatus,
        qtyDelta: qtyDelta.toFixed(6),
        unitCost: effectiveCost.toFixed(4),
        valueDelta: valueDelta.toFixed(4),
        sourceDocType: input.sourceDocType,
        sourceDocId: input.sourceDocId,
        createdBy: input.actorId,
      },
    });
  }

  async listBalances(actor: AuthenticatedActor, warehouseId?: string) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.stockBalance.findMany({
        where: { tenantId: actor.tenantId, ...(warehouseId ? { warehouseId } : {}) },
        orderBy: { updatedAt: 'desc' },
        take: 100,
      }),
    );
  }

  async listWarehouses(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.warehouse.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { code: 'asc' },
      }),
    );
  }

  async transferStock(
    actor: AuthenticatedActor,
    input: StockTransferInput,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    if (input.fromWarehouseId === input.toWarehouseId) {
      throw new DomainValidationException('Source and destination warehouses must differ.');
    }

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const transferId = newUuidV7();
      const outEntry = await this.recordMovement(tx, {
        tenantId: actor.tenantId,
        warehouseId: input.fromWarehouseId,
        itemId: input.itemId,
        batchNo: input.batchNo,
        stockStatus: 'AVAILABLE',
        qtyDelta: `-${input.quantity}`,
        unitCost: '0',
        sourceDocType: 'STOCK_TRANSFER',
        sourceDocId: transferId,
        actorId: actor.userId,
      });

      const inTransitEntry = await this.recordMovement(tx, {
        tenantId: actor.tenantId,
        warehouseId: input.toWarehouseId,
        itemId: input.itemId,
        batchNo: input.batchNo,
        stockStatus: 'IN_TRANSIT',
        qtyDelta: input.quantity,
        unitCost: outEntry.unitCost.toString(),
        sourceDocType: 'STOCK_TRANSFER',
        sourceDocId: transferId,
        actorId: actor.userId,
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'STOCK_TRANSFERRED_TO_IN_TRANSIT',
        entityType: 'STOCK_TRANSFER',
        entityId: transferId,
        afterJson: {
          fromWarehouseId: input.fromWarehouseId,
          toWarehouseId: input.toWarehouseId,
          quantity: input.quantity,
        },
        correlationId,
      });

      return { transferId, outEntry, inTransitEntry };
    });
  }

  async reconcileStockToLedger(actor: AuthenticatedActor, warehouseId: string, itemId: string) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const balances = await tx.stockBalance.findMany({
        where: { tenantId: actor.tenantId, warehouseId, itemId },
      });
      const ledgerEntries = await tx.stockLedgerEntry.findMany({
        where: { tenantId: actor.tenantId, warehouseId, itemId },
      });

      const balanceTotal = balances.reduce(
        (acc, b) => acc.plus(new Decimal(b.qtyOnHand.toString())),
        new Decimal(0),
      );
      const ledgerTotal = ledgerEntries.reduce(
        (acc, l) => acc.plus(new Decimal(l.qtyDelta.toString())),
        new Decimal(0),
      );

      return {
        warehouseId,
        itemId,
        balanceTotal: balanceTotal.toFixed(6),
        ledgerTotal: ledgerTotal.toFixed(6),
        reconciled: balanceTotal.eq(ledgerTotal),
      };
    });
  }

  async adjustStock(
    actor: AuthenticatedActor,
    input: { warehouseId: string; itemId: string; batchNo?: string; qtyDelta: string; unitCost?: string; reason: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    if (!input.reason || input.reason.trim().length < 3) {
      throw new DomainValidationException('Adjustment reason is required.');
    }
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const adjId = newUuidV7();
      const entry = await this.recordMovement(tx, {
        tenantId: actor.tenantId,
        warehouseId: input.warehouseId,
        itemId: input.itemId,
        batchNo: input.batchNo ?? '',
        stockStatus: 'AVAILABLE',
        qtyDelta: input.qtyDelta,
        unitCost: input.unitCost ?? '0',
        sourceDocType: 'STOCK_ADJUSTMENT',
        sourceDocId: adjId,
        actorId: actor.userId,
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'STOCK_ADJUSTED',
        entityType: 'STOCK_LEDGER_ENTRY',
        entityId: entry.id,
        afterJson: { warehouseId: input.warehouseId, itemId: input.itemId, qtyDelta: input.qtyDelta },
        reason: input.reason,
        correlationId,
      });

      return entry;
    });
  }

  async listBins(actor: AuthenticatedActor, warehouseId?: string) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.warehouseBin.findMany({
        where: { tenantId: actor.tenantId, ...(warehouseId ? { warehouseId } : {}) },
        orderBy: [{ zoneCode: 'asc' }, { binCode: 'asc' }],
        take: 200,
      }),
    );
  }

  async createBin(
    actor: AuthenticatedActor,
    input: { warehouseId: string; zoneCode: string; aisleCode?: string; rackCode?: string; binCode: string },
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.warehouseBin.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          warehouseId: input.warehouseId,
          zoneCode: input.zoneCode.trim().toUpperCase(),
          aisleCode: input.aisleCode?.trim().toUpperCase() || null,
          rackCode: input.rackCode?.trim().toUpperCase() || null,
          binCode: input.binCode.trim().toUpperCase(),
          isActive: true,
        },
      }),
    );
  }

  async listPickLists(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.wmsPickList.findMany({ where: { tenantId: actor.tenantId }, orderBy: { createdAt: 'desc' }, take: 100 }),
    );
  }

  async createPickList(
    actor: AuthenticatedActor,
    input: { warehouseId: string; salesOrderId: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const docNo = `PICK-${Date.now().toString().slice(-6)}`;
      const pick = await tx.wmsPickList.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          warehouseId: input.warehouseId,
          salesOrderId: input.salesOrderId,
          documentNumber: docNo,
          status: 'PENDING',
          createdBy: actor.userId,
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'WMS_PICKLIST_CREATED',
        entityType: 'WMS_PICK_LIST',
        entityId: pick.id,
        afterJson: { documentNumber: docNo, salesOrderId: input.salesOrderId },
        correlationId,
      });
      return pick;
    });
  }

  async completePickList(actor: AuthenticatedActor, id: string, correlationId: string) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.wmsPickList.findFirst({ where: { tenantId: actor.tenantId, id } });
      if (!existing) throw new NotFoundException({ code: 'PICKLIST_NOT_FOUND', detail: 'Pick list not found.' });
      const updated = await tx.wmsPickList.update({
        where: { id },
        data: { status: 'PICKED', pickedAt: new Date() },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'WMS_PICKLIST_COMPLETED',
        entityType: 'WMS_PICK_LIST',
        entityId: id,
        beforeJson: { status: existing.status },
        afterJson: { status: 'PICKED' },
        correlationId,
      });
      return updated;
    });
  }

  /**
   * FIFO / FEFO batch allocation suggestion across AVAILABLE stock balances.
   */
  async suggestBatchesFifoFefo(
    actor: AuthenticatedActor,
    input: { warehouseId: string; itemId: string; requiredQty: string; strategy?: 'FIFO' | 'FEFO' },
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    const reqQty = new Decimal(input.requiredQty);
    if (reqQty.lte(0)) {
      throw new DomainValidationException('requiredQty must be greater than zero.');
    }

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const batches = await tx.stockBalance.findMany({
        where: {
          tenantId: actor.tenantId,
          warehouseId: input.warehouseId,
          itemId: input.itemId,
          stockStatus: 'AVAILABLE',
          qtyOnHand: { gt: 0 },
        },
        orderBy:
          input.strategy === 'FEFO'
            ? [{ batchNo: 'asc' }, { updatedAt: 'asc' }]
            : [{ updatedAt: 'asc' }, { batchNo: 'asc' }],
      });

      let remaining = reqQty;
      const allocations: Array<{ batchNo: string; allocateQty: string; availableQty: string }> = [];

      for (const b of batches) {
        if (remaining.lte(0)) break;
        const avail = new Decimal(b.qtyOnHand.toString());
        const take = Decimal.min(avail, remaining);
        allocations.push({
          batchNo: b.batchNo,
          allocateQty: take.toFixed(6),
          availableQty: avail.toFixed(6),
        });
        remaining = remaining.minus(take);
      }

      return {
        strategy: input.strategy ?? 'FIFO',
        requestedQty: reqQty.toFixed(6),
        allocatedQty: reqQty.minus(remaining).toFixed(6),
        shortfallQty: remaining.toFixed(6),
        allocations,
      };
    });
  }

  /**
   * Physical Cycle Count reconciliation: computes variance vs system balance and posts ADJUSTMENT.
   */
  async recordCycleCount(
    actor: AuthenticatedActor,
    input: {
      warehouseId: string;
      itemId: string;
      batchNo?: string;
      countedQty: string;
      reason: string;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    const counted = new Decimal(input.countedQty);
    if (counted.isNegative()) {
      throw new DomainValidationException('Counted quantity cannot be negative.');
    }

    const batchNo = input.batchNo ?? '';
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const balance = await tx.stockBalance.findFirst({
        where: {
          tenantId: actor.tenantId,
          warehouseId: input.warehouseId,
          itemId: input.itemId,
          batchNo,
          stockStatus: 'AVAILABLE',
        },
      });
      const systemQty = balance ? new Decimal(balance.qtyOnHand.toString()) : new Decimal(0);
      const unitCost = balance ? balance.avgUnitCost.toString() : '0.0000';
      const variance = counted.minus(systemQty);

      let movement = null;
      if (!variance.isZero()) {
        movement = await this.recordMovement(tx, {
          tenantId: actor.tenantId,
          warehouseId: input.warehouseId,
          itemId: input.itemId,
          batchNo,
          stockStatus: 'AVAILABLE',
          qtyDelta: variance.toFixed(6),
          unitCost,
          sourceDocType: 'CYCLE_COUNT',
          sourceDocId: newUuidV7(),
          actorId: actor.userId,
        });
      }

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'CYCLE_COUNT_POSTED',
        entityType: 'STOCK_BALANCE',
        entityId: balance?.id ?? input.itemId,
        afterJson: {
          systemQty: systemQty.toFixed(6),
          countedQty: counted.toFixed(6),
          varianceQty: variance.toFixed(6),
          reason: input.reason,
        },
        correlationId,
      });

      return {
        systemQty: systemQty.toFixed(6),
        countedQty: counted.toFixed(6),
        varianceQty: variance.toFixed(6),
        movement,
      };
    });
  }
}
