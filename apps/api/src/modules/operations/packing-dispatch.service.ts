import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { NumberSeriesService } from '../config/number-series.service.js';
import {
  DomainConflictException,
  DomainValidationException,
} from '../../common/problem-details.filter.js';

@Injectable()
export class PackingDispatchService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    private readonly numberSeries: NumberSeriesService,
  ) {}

  async packWithMaterials(
    actor: AuthenticatedActor,
    input: {
      warehouseId: string;
      containerType: 'UNIT' | 'BOX' | 'CARTON' | 'PALLET';
      serialNo: string;
      salesOrderId?: string;
      parentId?: string;
      grossWeight?: string;
      tareWeight?: string;
      packagingItemId?: string;
      packagingQtyConsumed?: string;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'packing.containers.container.create' });

    const gross = input.grossWeight ? new Decimal(input.grossWeight) : null;
    const tare = input.tareWeight ? new Decimal(input.tareWeight) : null;
    const net = gross && tare ? gross.minus(tare) : null;
    if (net && net.isNegative()) {
      throw new DomainValidationException('Packing gross weight cannot be less than tare weight.');
    }

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      if (input.packagingItemId && input.packagingQtyConsumed) {
        const pkgQty = new Decimal(input.packagingQtyConsumed);
        if (pkgQty.gt(0)) {
          const bal = await tx.stockBalance.findFirst({
            where: {
              tenantId: actor.tenantId,
              warehouseId: input.warehouseId,
              itemId: input.packagingItemId,
              stockStatus: 'AVAILABLE',
            },
          });
          await this.inventory.recordMovement(tx, {
            tenantId: actor.tenantId,
            warehouseId: input.warehouseId,
            itemId: input.packagingItemId,
            stockStatus: 'AVAILABLE',
            qtyDelta: pkgQty.negated().toFixed(6),
            unitCost: bal ? bal.avgUnitCost.toString() : '0.0000',
            sourceDocType: 'PACKING_CONSUMPTION',
            sourceDocId: newUuidV7(),
            actorId: actor.userId,
          });
        }
      }

      const container = await tx.packingContainer.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          parentId: input.parentId ?? null,
          containerType: input.containerType,
          serialNo: input.serialNo,
          salesOrderId: input.salesOrderId ?? null,
          grossWeight: gross ? gross.toFixed(6) : null,
          tareWeight: tare ? tare.toFixed(6) : null,
          netWeight: net ? net.toFixed(6) : null,
          packagingItemId: input.packagingItemId ?? null,
          packagingQtyConsumed: input.packagingQtyConsumed ?? null,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PACKING_EXECUTED',
        entityType: 'PACKING_CONTAINER',
        entityId: container.id,
        afterJson: {
          serialNo: container.serialNo,
          containerType: container.containerType,
          packagingItemId: input.packagingItemId ?? null,
          packagingQtyConsumed: input.packagingQtyConsumed ?? null,
        },
        correlationId,
      });

      return container;
    });
  }

  async createPartialDispatch(
    actor: AuthenticatedActor,
    input: {
      companyId: string;
      salesOrderId: string;
      dispatchedQty: string;
      vehicleNo?: string;
      driverName?: string;
      ewayBillNo?: string;
      weighmentTicketId?: string;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'dispatch.shipments.shipment.create' });
    const reqQty = new Decimal(input.dispatchedQty);
    if (reqQty.lte(0)) {
      throw new DomainValidationException('Dispatched quantity must be greater than zero.');
    }

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const so = await tx.salesOrder.findFirst({
        where: { tenantId: actor.tenantId, id: input.salesOrderId },
        include: { lines: true },
      });
      if (!so) {
        throw new NotFoundException({
          code: 'SALES_ORDER_NOT_FOUND',
          detail: 'Sales Order was not found.',
        });
      }

      const orderedTotal = so.lines.reduce(
        (acc, l) => acc.plus(new Decimal(l.quantity.toString())),
        new Decimal(0),
      );
      const existingDispatches = await tx.dispatchShipment.findMany({
        where: { tenantId: actor.tenantId, salesOrderId: so.id },
      });
      const alreadyDispatched = existingDispatches.reduce(
        (acc, d) => acc.plus(new Decimal(d.dispatchedQty?.toString() ?? '0')),
        new Decimal(0),
      );

      if (alreadyDispatched.plus(reqQty).gt(orderedTotal)) {
        throw new DomainConflictException(
          `Over-dispatch blocked: ordered ${orderedTotal.toFixed(6)}, already dispatched ${alreadyDispatched.toFixed(6)}, requested ${reqQty.toFixed(6)}.`,
          1,
          'OVER_DISPATCH_BLOCKED',
        );
      }

      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId },
        orderBy: { startsAt: 'desc' },
      });
      const docNo = fy
        ? await this.numberSeries.allocateNext(tx, {
            tenantId: actor.tenantId,
            companyId: input.companyId,
            documentType: 'DISPATCH_SHIPMENT',
            fiscalYearId: fy.id,
          })
        : `DSP-${Date.now()}`;

      const gatePassNumber = `GP-${Date.now().toString().slice(-6)}`;
      const shipment = await tx.dispatchShipment.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          salesOrderId: so.id,
          documentNumber: docNo,
          stage: 'GATE_PASS',
          gatePassNumber,
          vehicleNo: input.vehicleNo ?? null,
          driverName: input.driverName ?? null,
          ewayBillNo: input.ewayBillNo ?? null,
          weighmentTicketId: input.weighmentTicketId ?? null,
          dispatchedQty: reqQty.toFixed(6),
          dispatchedAt: new Date(),
          createdBy: actor.userId,
        },
      });

      const backorderQty = orderedTotal.minus(alreadyDispatched.plus(reqQty));

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'DISPATCH_CREATED',
        entityType: 'DISPATCH_SHIPMENT',
        entityId: shipment.id,
        afterJson: {
          documentNumber: docNo,
          gatePassNumber,
          dispatchedQty: reqQty.toFixed(6),
          backorderQty: backorderQty.toFixed(6),
        },
        correlationId,
      });

      return { shipment, orderedTotal: orderedTotal.toFixed(6), backorderQty: backorderQty.toFixed(6) };
    });
  }

  async confirmPod(
    actor: AuthenticatedActor,
    shipmentId: string,
    input: { podReference: string; podNotes?: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'dispatch.shipments.shipment.update' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.dispatchShipment.findFirst({
        where: { tenantId: actor.tenantId, id: shipmentId },
      });
      if (!existing) {
        throw new NotFoundException({ code: 'SHIPMENT_NOT_FOUND', detail: 'Shipment not found.' });
      }
      const updated = await tx.dispatchShipment.update({
        where: { id: existing.id },
        data: {
          stage: 'DELIVERED',
          podReference: input.podReference,
          podNotes: input.podNotes ?? null,
          deliveredAt: new Date(),
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'DISPATCH_POD_CONFIRMED',
        entityType: 'DISPATCH_SHIPMENT',
        entityId: updated.id,
        afterJson: { podReference: input.podReference },
        correlationId,
      });
      return updated;
    });
  }
}
