import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import type {
  CompleteProductionOrderInput,
  CreateDispatchInput,
  CreatePackingContainerInput,
  CreateProductionOrderInput,
  CreateQcInspectionInput,
} from '@custom-erp/validation';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NumberSeriesService } from '../config/number-series.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { DomainConflictException } from '../../common/problem-details.filter.js';

export type DispatchStage =
  | 'PICKED'
  | 'PACKED'
  | 'QC_PASSED'
  | 'GATE_PASS'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'FAILED_RESCHEDULED';

const DISPATCH_TRANSITIONS: Record<DispatchStage, DispatchStage[]> = {
  PICKED: ['PACKED'],
  PACKED: ['QC_PASSED'],
  QC_PASSED: ['GATE_PASS'],
  GATE_PASS: ['DISPATCHED'],
  DISPATCHED: ['DELIVERED', 'FAILED_RESCHEDULED'],
  FAILED_RESCHEDULED: ['DISPATCHED', 'DELIVERED'],
  DELIVERED: [],
};

@Injectable()
export class OperationsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
    private readonly numberSeries: NumberSeriesService,
    private readonly inventory: InventoryService,
  ) {}

  async createProductionOrder(
    actor: AuthenticatedActor,
    input: CreateProductionOrderInput,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const bom = await tx.bomVersion.findFirst({
        where: { tenantId: actor.tenantId, id: input.bomVersionId },
      });
      if (!bom) {
        throw new NotFoundException({ code: 'BOM_NOT_FOUND', detail: 'BOM version was not found.' });
      }

      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId },
        orderBy: { startsAt: 'desc' },
      });
      if (!fy) throw new NotFoundException({ code: 'FISCAL_YEAR_NOT_FOUND', detail: 'Fiscal year not found.' });

      const docNo = await this.numberSeries.allocateNext(tx, {
        tenantId: actor.tenantId,
        companyId: input.companyId,
        documentType: 'PRODUCTION_ORDER',
        fiscalYearId: fy.id,
      });

      const order = await tx.productionOrder.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          warehouseId: input.warehouseId,
          bomVersionId: bom.id,
          documentNumber: docNo,
          status: 'PLANNED',
          plannedQty: input.plannedQty,
          createdBy: actor.userId,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PRODUCTION_ORDER_CREATED',
        entityType: 'PRODUCTION_ORDER',
        entityId: order.id,
        afterJson: { documentNumber: docNo, bomVersionId: bom.id },
        correlationId,
      });

      return order;
    });
  }

  /**
   * Completes production order: backflushes raw materials per BOM, puts finished goods into QUARANTINE for QC, and records WIP cost.
   */
  async completeProductionOrder(
    actor: AuthenticatedActor,
    orderId: string,
    input: CompleteProductionOrderInput,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.complete' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const order = await tx.productionOrder.findFirst({
        where: { tenantId: actor.tenantId, id: orderId },
      });
      if (!order) {
        throw new NotFoundException({ code: 'PRODUCTION_ORDER_NOT_FOUND', detail: 'Production order was not found.' });
      }

      const bom = await tx.bomVersion.findFirst({
        where: { tenantId: actor.tenantId, id: order.bomVersionId },
        include: { lines: true },
      });
      if (!bom) throw new NotFoundException({ code: 'BOM_NOT_FOUND', detail: 'Snapshotted BOM not found.' });

      const produced = new Decimal(input.producedQty);
      const scrap = new Decimal(input.scrapQty);
      const totalRunQty = produced.plus(scrap);

      let materialCost = new Decimal((order.wipMaterialCost ?? 0).toString());
      if (order.consumptionMode !== 'MANUAL_ISSUE') {
        materialCost = new Decimal(0);
        for (const line of bom.lines) {
          const reqQty = totalRunQty.times(new Decimal(line.qtyPerUnit.toString())).toDecimalPlaces(6, Decimal.ROUND_HALF_UP);
          const outEntry = await this.inventory.recordMovement(tx, {
            tenantId: actor.tenantId,
            warehouseId: order.warehouseId,
            itemId: line.rawItemId,
            stockStatus: 'AVAILABLE',
            qtyDelta: `-${reqQty.toFixed(6)}`,
            unitCost: '0',
            sourceDocType: 'PRODUCTION_ORDER',
            sourceDocId: order.id,
            actorId: actor.userId,
          });
          materialCost = materialCost.plus(new Decimal(outEntry.valueDelta.toString()).abs());
        }
      }

      const totalWipCost = materialCost
        .plus(new Decimal(input.laborCost))
        .plus(new Decimal(input.overheadCost));
      const finishedUnitCost = totalWipCost.div(produced).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

      // Finished goods enter QUARANTINE pending QC inspection
      await this.inventory.recordMovement(tx, {
        tenantId: actor.tenantId,
        warehouseId: order.warehouseId,
        itemId: bom.finishedItemId,
        stockStatus: 'QUARANTINE',
        qtyDelta: produced.toFixed(6),
        unitCost: finishedUnitCost.toFixed(4),
        sourceDocType: 'PRODUCTION_ORDER',
        sourceDocId: order.id,
        actorId: actor.userId,
      });

      return tx.productionOrder.update({
        where: { id: order.id },
        data: {
          status: 'COMPLETED',
          producedQty: produced.toFixed(6),
          scrapQty: scrap.toFixed(6),
          wipMaterialCost: materialCost.toFixed(4),
          wipLaborCost: input.laborCost,
          wipOverheadCost: input.overheadCost,
        },
      });
    });
  }

  /**
   * QC inspection automatically transitions stock from QUARANTINE -> AVAILABLE or REJECTED (Part 7).
   */
  async recordQcInspection(
    actor: AuthenticatedActor,
    input: CreateQcInspectionInput,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'qc.inspections.inspection.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const inspectionId = newUuidV7();
      const targetStatus = input.result === 'PASSED' ? 'AVAILABLE' : 'REJECTED';

      const outQuarantine = await this.inventory.recordMovement(tx, {
        tenantId: actor.tenantId,
        warehouseId: input.warehouseId,
        itemId: input.itemId,
        batchNo: input.batchNo,
        stockStatus: 'QUARANTINE',
        qtyDelta: `-${input.sampleQty}`,
        unitCost: '0',
        sourceDocType: 'QC_INSPECTION',
        sourceDocId: inspectionId,
        actorId: actor.userId,
      });

      await this.inventory.recordMovement(tx, {
        tenantId: actor.tenantId,
        warehouseId: input.warehouseId,
        itemId: input.itemId,
        batchNo: input.batchNo,
        stockStatus: targetStatus,
        qtyDelta: input.sampleQty,
        unitCost: outQuarantine.unitCost.toString(),
        sourceDocType: 'QC_INSPECTION',
        sourceDocId: inspectionId,
        actorId: actor.userId,
      });

      const qc = await tx.qcInspection.create({
        data: {
          id: inspectionId,
          tenantId: actor.tenantId,
          warehouseId: input.warehouseId,
          itemId: input.itemId,
          batchNo: input.batchNo,
          sampleQty: input.sampleQty,
          result: input.result,
          capaNote: input.capaNote ?? null,
          inspectedBy: actor.userId,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: `QC_${input.result}`,
        entityType: 'QC_INSPECTION',
        entityId: qc.id,
        afterJson: { targetStatus, qty: input.sampleQty, capaNote: input.capaNote },
        correlationId,
      });

      return qc;
    });
  }

  async createPackingContainer(actor: AuthenticatedActor, input: CreatePackingContainerInput) {
    this.policy.assertCan({ actor, permission: 'packing.containers.container.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.packingContainer.findFirst({
        where: { tenantId: actor.tenantId, serialNo: input.serialNo },
      });
      if (existing) {
        throw new DomainConflictException(
          `Serialized label ${input.serialNo} already exists.`,
          undefined,
          'DUPLICATE_SERIAL_LABEL',
        );
      }

      return tx.packingContainer.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          parentId: input.parentId ?? null,
          containerType: input.containerType,
          serialNo: input.serialNo,
          salesOrderId: input.salesOrderId ?? null,
          labelFormat: input.labelFormat,
        },
      });
    });
  }

  async reprintLabel(
    actor: AuthenticatedActor,
    containerId: string,
    reason: string,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'packing.labels.label.reprint' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const container = await tx.packingContainer.findFirst({
        where: { tenantId: actor.tenantId, id: containerId },
      });
      if (!container) {
        throw new NotFoundException({ code: 'CONTAINER_NOT_FOUND', detail: 'Packing container not found.' });
      }

      const updated = await tx.packingContainer.update({
        where: { id: container.id },
        data: { reprintCount: { increment: 1 } },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'LABEL_REPRINTED',
        entityType: 'PACKING_CONTAINER',
        entityId: container.id,
        afterJson: { serialNo: container.serialNo, reprintCount: updated.reprintCount },
        reason,
        correlationId,
      });

      return updated;
    });
  }

  async createDispatch(actor: AuthenticatedActor, input: CreateDispatchInput, correlationId: string) {
    this.policy.assertCan({ actor, permission: 'dispatch.shipments.shipment.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const so = await tx.salesOrder.findFirst({
        where: { tenantId: actor.tenantId, id: input.salesOrderId },
      });
      if (!so) {
        throw new NotFoundException({ code: 'SALES_ORDER_NOT_FOUND', detail: 'Sales Order was not found.' });
      }

      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId },
        orderBy: { startsAt: 'desc' },
      });
      if (!fy) throw new NotFoundException({ code: 'FISCAL_YEAR_NOT_FOUND', detail: 'Fiscal year not found.' });

      const docNo = await this.numberSeries.allocateNext(tx, {
        tenantId: actor.tenantId,
        companyId: input.companyId,
        documentType: 'DISPATCH_SHIPMENT',
        fiscalYearId: fy.id,
      });

      const shipment = await tx.dispatchShipment.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          salesOrderId: so.id,
          documentNumber: docNo,
          stage: 'PICKED',
          createdBy: actor.userId,
        },
      });

      await this.audit.linkDocuments(tx, {
        tenantId: actor.tenantId,
        sourceType: 'SALES_ORDER',
        sourceId: so.id,
        targetType: 'DISPATCH_SHIPMENT',
        targetId: shipment.id,
        linkType: 'DISPATCHED_BY',
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'DISPATCH_PICKED',
        entityType: 'DISPATCH_SHIPMENT',
        entityId: shipment.id,
        afterJson: { documentNumber: docNo, stage: 'PICKED' },
        correlationId,
      });

      return shipment;
    });
  }

  async advanceDispatchStage(
    actor: AuthenticatedActor,
    shipmentId: string,
    nextStage: DispatchStage,
    metadata: { ewayBillNo?: string; podReference?: string } = {},
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'dispatch.shipments.shipment.update' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const shipment = await tx.dispatchShipment.findFirst({
        where: { tenantId: actor.tenantId, id: shipmentId },
      });
      if (!shipment) {
        throw new NotFoundException({ code: 'DISPATCH_NOT_FOUND', detail: 'Dispatch shipment not found.' });
      }

      const allowed = DISPATCH_TRANSITIONS[shipment.stage as DispatchStage] ?? [];
      if (!allowed.includes(nextStage)) {
        throw new DomainConflictException(
          `Cannot advance dispatch from ${shipment.stage} to ${nextStage}.`,
          undefined,
          'ILLEGAL_DISPATCH_STAGE',
        );
      }

      const updated = await tx.dispatchShipment.update({
        where: { id: shipment.id },
        data: {
          stage: nextStage,
          ...(metadata.ewayBillNo ? { ewayBillNo: metadata.ewayBillNo } : {}),
          ...(metadata.podReference ? { podReference: metadata.podReference } : {}),
          ...(nextStage === 'DISPATCHED' ? { dispatchedAt: new Date() } : {}),
          ...(nextStage === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: `DISPATCH_${nextStage}`,
        entityType: 'DISPATCH_SHIPMENT',
        entityId: shipment.id,
        beforeJson: { stage: shipment.stage },
        afterJson: { stage: nextStage, ...metadata },
        correlationId,
      });

      return updated;
    });
  }

  async listSummary(actor: AuthenticatedActor) {
    const opsPerms = [
      'dispatch.shipments.shipment.create',
      'production.orders.production_order.create',
      'qc.inspections.inspection.create',
      'packing.containers.container.create',
      'inventory.stock.balance.read',
      'system.superadmin.full_control',
    ];
    const allowed = opsPerms.some((p) => this.policy.evaluateAccess({ actor, permission: p }).allowed);
    if (!allowed) {
      throw new ForbiddenException('Denied: user lacks required operations read/execution permission.');
    }
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const [productionOrders, containers, shipments, boms, qcInspections] = await Promise.all([
        tx.productionOrder.findMany({ where: { tenantId: actor.tenantId }, orderBy: { createdAt: 'desc' }, take: 25 }),
        tx.packingContainer.findMany({ where: { tenantId: actor.tenantId }, take: 25 }),
        tx.dispatchShipment.findMany({ where: { tenantId: actor.tenantId }, take: 25 }),
        tx.bomVersion.findMany({ where: { tenantId: actor.tenantId }, take: 50 }),
        tx.qcInspection.findMany({ where: { tenantId: actor.tenantId }, orderBy: { id: 'desc' }, take: 25 }),
      ]);
      return { productionOrders, containers, shipments, boms, qcInspections };
    });
  }

  async createBomVersion(
    actor: AuthenticatedActor,
    input: { finishedItemId: string; versionCode: string },
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.bomVersion.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          finishedItemId: input.finishedItemId,
          versionCode: input.versionCode.trim().toUpperCase(),
          effectiveFrom: new Date(),
          isActive: true,
        },
      }),
    );
  }

  async listWorkCentres(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.workCentre.findMany({ where: { tenantId: actor.tenantId }, include: { machines: true }, orderBy: { code: 'asc' } }),
    );
  }

  async createWorkCentre(actor: AuthenticatedActor, input: { companyId: string; code: string; name: string; hourlyRate?: string }) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.workCentre.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          hourlyRate: input.hourlyRate ?? '0',
          isActive: true,
        },
      }),
    );
  }

  async listMachines(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.machine.findMany({ where: { tenantId: actor.tenantId }, orderBy: { code: 'asc' } }),
    );
  }

  async createMachine(actor: AuthenticatedActor, input: { workCentreId: string; code: string; name: string }) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.machine.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          workCentreId: input.workCentreId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          status: 'ACTIVE',
        },
      }),
    );
  }

  async listRoutings(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.productionRouting.findMany({ where: { tenantId: actor.tenantId }, orderBy: [{ bomVersionId: 'asc' }, { seqNo: 'asc' }] }),
    );
  }

  async createRouting(
    actor: AuthenticatedActor,
    input: { bomVersionId: string; seqNo: number; operationName: string; workCentreId: string; setupMinutes?: number; runMinutesPerUnit?: string },
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.productionRouting.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          bomVersionId: input.bomVersionId,
          seqNo: input.seqNo,
          operationName: input.operationName.trim(),
          workCentreId: input.workCentreId,
          setupMinutes: input.setupMinutes ?? 0,
          runMinutesPerUnit: input.runMinutesPerUnit ?? '1',
        },
      }),
    );
  }
}
