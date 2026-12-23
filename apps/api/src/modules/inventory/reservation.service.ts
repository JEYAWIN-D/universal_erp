import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import {
  PrismaClient,
  newUuidV7,
  withTenantTransaction,
  type TenantTransactionClient,
} from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  DomainConflictException,
  DomainValidationException,
} from '../../common/problem-details.filter.js';

export interface ReserveStockInput {
  warehouseId: string;
  itemId: string;
  batchNo?: string;
  sourceDocType: string;
  sourceDocId: string;
  qty: string;
  expiresAt?: string;
}

@Injectable()
export class ReservationService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
  ) {}

  async computeAtpInTx(
    tx: TenantTransactionClient,
    tenantId: string,
    warehouseId: string,
    itemId: string,
    batchNo = '',
  ) {
    const balances = await tx.$queryRaw<
      Array<{ stock_status: string; qty_on_hand: string }>
    >`
      SELECT stock_status::text, qty_on_hand::text
        FROM app.stock_balances
       WHERE tenant_id = ${tenantId}::uuid
         AND warehouse_id = ${warehouseId}::uuid
         AND item_id = ${itemId}::uuid
         AND (${batchNo} = '' OR batch_no = ${batchNo})
       FOR UPDATE
    `;

    let physicalAvailable = new Decimal(0);
    let qcPendingQty = new Decimal(0);
    let blockedQty = new Decimal(0);
    let inTransitQty = new Decimal(0);

    for (const row of balances) {
      const q = new Decimal(row.qty_on_hand);
      if (row.stock_status === 'AVAILABLE') physicalAvailable = physicalAvailable.plus(q);
      else if (row.stock_status === 'QC_PENDING' || row.stock_status === 'QUARANTINE')
        qcPendingQty = qcPendingQty.plus(q);
      else if (row.stock_status === 'BLOCKED' || row.stock_status === 'REJECTED')
        blockedQty = blockedQty.plus(q);
      else if (row.stock_status === 'IN_TRANSIT') inTransitQty = inTransitQty.plus(q);
    }

    const activeReservations = await tx.stockReservation.findMany({
      where: {
        tenantId,
        warehouseId,
        itemId,
        ...(batchNo ? { batchNo } : {}),
        status: 'ACTIVE',
      },
    });

    const reservedQty = activeReservations.reduce(
      (acc, r) => acc.plus(new Decimal(r.reservedQty.toString()).minus(r.consumedQty.toString())),
      new Decimal(0),
    );

    const availableToPromise = Decimal.max(new Decimal(0), physicalAvailable.minus(reservedQty));

    return {
      warehouseId,
      itemId,
      batchNo,
      physicalAvailable: physicalAvailable.toFixed(6),
      reservedQty: reservedQty.toFixed(6),
      availableToPromise: availableToPromise.toFixed(6),
      qcPendingQty: qcPendingQty.toFixed(6),
      blockedQty: blockedQty.toFixed(6),
      inTransitQty: inTransitQty.toFixed(6),
    };
  }

  async getAvailableToPromise(
    actor: AuthenticatedActor,
    warehouseId: string,
    itemId: string,
    batchNo?: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      this.computeAtpInTx(tx, actor.tenantId, warehouseId, itemId, batchNo ?? ''),
    );
  }

  async listReservations(
    actor: AuthenticatedActor,
    filters?: { status?: string; warehouseId?: string; itemId?: string },
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.stockReservation.findMany({
        where: {
          tenantId: actor.tenantId,
          ...(filters?.status ? { status: filters.status as never } : {}),
          ...(filters?.warehouseId ? { warehouseId: filters.warehouseId } : {}),
          ...(filters?.itemId ? { itemId: filters.itemId } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  async reserveStock(
    actor: AuthenticatedActor,
    input: ReserveStockInput,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    const reqQty = new Decimal(input.qty);
    if (reqQty.lte(0)) {
      throw new DomainValidationException('Reservation quantity must be greater than zero.');
    }

    const batchNo = input.batchNo ?? '';

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.stockReservation.findFirst({
        where: {
          tenantId: actor.tenantId,
          sourceDocType: input.sourceDocType,
          sourceDocId: input.sourceDocId,
          itemId: input.itemId,
          warehouseId: input.warehouseId,
          batchNo,
          status: 'ACTIVE',
        },
      });
      if (existing) {
        throw new DomainConflictException(
          'An active stock reservation already exists for this source document and item.',
          1,
          'DUPLICATE_RESERVATION',
        );
      }

      const atp = await this.computeAtpInTx(
        tx,
        actor.tenantId,
        input.warehouseId,
        input.itemId,
        batchNo,
      );
      if (reqQty.gt(new Decimal(atp.availableToPromise))) {
        throw new DomainConflictException(
          `Insufficient Available-to-Promise stock: ATP ${atp.availableToPromise}, requested ${reqQty.toFixed(6)}.`,
          1,
          'INSUFFICIENT_ATP',
        );
      }

      const created = await tx.stockReservation.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          warehouseId: input.warehouseId,
          itemId: input.itemId,
          batchNo,
          sourceDocType: input.sourceDocType,
          sourceDocId: input.sourceDocId,
          reservedQty: reqQty.toFixed(6),
          status: 'ACTIVE',
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
          createdBy: actor.userId,
          updatedBy: actor.userId,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'STOCK_RESERVED',
        entityType: 'STOCK_RESERVATION',
        entityId: created.id,
        afterJson: {
          sourceDocType: input.sourceDocType,
          sourceDocId: input.sourceDocId,
          itemId: input.itemId,
          reservedQty: reqQty.toFixed(6),
        },
        correlationId,
      });

      return created;
    });
  }

  async releaseReservation(
    actor: AuthenticatedActor,
    reservationId: string,
    reason: string,
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.stockReservation.findFirst({
        where: { tenantId: actor.tenantId, id: reservationId },
      });
      if (!existing) {
        throw new NotFoundException({
          code: 'RESERVATION_NOT_FOUND',
          detail: 'Stock reservation was not found.',
        });
      }
      if (existing.status !== 'ACTIVE') {
        throw new DomainConflictException(
          `Cannot release reservation in status ${existing.status}.`,
          1,
          'INVALID_RESERVATION_STATE',
        );
      }

      const updated = await tx.stockReservation.update({
        where: { id: existing.id },
        data: { status: 'RELEASED', updatedBy: actor.userId },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'STOCK_RESERVATION_RELEASED',
        entityType: 'STOCK_RESERVATION',
        entityId: updated.id,
        afterJson: { status: 'RELEASED', reason },
        correlationId,
      });

      return updated;
    });
  }
}
