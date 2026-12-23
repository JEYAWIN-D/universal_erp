import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NumberSeriesService } from '../config/number-series.service.js';
import {
  DomainConflictException,
  DomainValidationException,
} from '../../common/problem-details.filter.js';

@Injectable()
export class WeighmentService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
    private readonly numberSeries: NumberSeriesService,
  ) {}

  async listScales(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.weighbridge.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { code: 'asc' },
      }),
    );
  }

  async createScale(
    actor: AuthenticatedActor,
    input: { branchId: string; code: string; name: string; location?: string; capacityKg?: string; unitCode?: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const created = await tx.weighbridge.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          branchId: input.branchId,
          code: input.code.toUpperCase(),
          name: input.name,
          location: input.location ?? null,
          capacityKg: input.capacityKg ?? '100000.000',
          unitCode: input.unitCode ?? 'KG',
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'WEIGHBRIDGE_CREATED',
        entityType: 'WEIGHBRIDGE',
        entityId: created.id,
        afterJson: { code: created.code, name: created.name },
        correlationId,
      });
      return created;
    });
  }

  async listTickets(actor: AuthenticatedActor, direction?: string) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.weighmentTicket.findMany({
        where: {
          tenantId: actor.tenantId,
          ...(direction ? { direction } : {}),
        },
        include: { corrections: { orderBy: { createdAt: 'desc' } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  async createGateEntry(
    actor: AuthenticatedActor,
    input: {
      companyId: string;
      weighbridgeId: string;
      direction: 'INWARD' | 'OUTWARD';
      vehicleNo: string;
      driverName?: string;
      partyId?: string;
      sourceDocType?: string;
      sourceDocId?: string;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    const vehicleNo = input.vehicleNo.trim().toUpperCase();
    if (!vehicleNo) {
      throw new DomainValidationException('Vehicle number is required.');
    }

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const duplicate = await tx.weighmentTicket.findFirst({
        where: {
          tenantId: actor.tenantId,
          vehicleNo,
          status: { in: ['GATE_ENTRY', 'GROSS_RECORDED'] },
          ...(input.sourceDocId ? { sourceDocId: input.sourceDocId } : {}),
        },
      });
      if (duplicate) {
        throw new DomainConflictException(
          `Active weighment ticket ${duplicate.ticketNumber} already exists for vehicle ${vehicleNo}.`,
          1,
          'DUPLICATE_WEIGHMENT',
        );
      }

      const fy = await tx.fiscalYear.findFirst({
        where: { tenantId: actor.tenantId, companyId: input.companyId },
        orderBy: { startsAt: 'desc' },
      });
      const ticketNumber = fy
        ? await this.numberSeries.allocateNext(tx, {
            tenantId: actor.tenantId,
            companyId: input.companyId,
            documentType: 'WEIGHMENT_TICKET',
            fiscalYearId: fy.id,
          })
        : `WB-${Date.now()}`;

      const ticket = await tx.weighmentTicket.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          companyId: input.companyId,
          weighbridgeId: input.weighbridgeId,
          ticketNumber,
          direction: input.direction,
          vehicleNo,
          driverName: input.driverName ?? null,
          partyId: input.partyId ?? null,
          sourceDocType: input.sourceDocType ?? null,
          sourceDocId: input.sourceDocId ?? null,
          operatorId: actor.userId,
          status: 'GATE_ENTRY',
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'WEIGHMENT_GATE_ENTRY',
        entityType: 'WEIGHMENT_TICKET',
        entityId: ticket.id,
        afterJson: { ticketNumber, direction: input.direction, vehicleNo },
        correlationId,
      });

      return ticket;
    });
  }

  async recordWeight(
    actor: AuthenticatedActor,
    ticketId: string,
    input: { grossWeight?: string; tareWeight?: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const ticket = await tx.weighmentTicket.findFirst({
        where: { tenantId: actor.tenantId, id: ticketId },
      });
      if (!ticket) {
        throw new NotFoundException({
          code: 'WEIGHMENT_NOT_FOUND',
          detail: 'Weighment ticket was not found.',
        });
      }
      if (ticket.weightLocked || ticket.status === 'COMPLETED' || ticket.status === 'CANCELLED') {
        throw new DomainConflictException(
          'Verified weight is locked and cannot be silently modified. Submit a Weight Correction request.',
          1,
          'WEIGHT_LOCKED',
        );
      }

      const gross =
        input.grossWeight !== undefined
          ? new Decimal(input.grossWeight)
          : ticket.grossWeight
            ? new Decimal(ticket.grossWeight.toString())
            : null;
      const tare =
        input.tareWeight !== undefined
          ? new Decimal(input.tareWeight)
          : ticket.tareWeight
            ? new Decimal(ticket.tareWeight.toString())
            : null;

      let net: Decimal | null = null;
      let status = ticket.status;
      let weightLocked = false;
      let completedAt: Date | null = null;

      if (gross !== null && tare !== null) {
        net = gross.minus(tare);
        if (net.isNegative()) {
          throw new DomainValidationException(
            `Gross weight (${gross.toFixed(3)}) cannot be less than Tare weight (${tare.toFixed(3)}).`,
          );
        }
        status = 'COMPLETED';
        weightLocked = true;
        completedAt = new Date();
      } else if (gross !== null) {
        status = 'GROSS_RECORDED';
      }

      const updated = await tx.weighmentTicket.update({
        where: { id: ticket.id },
        data: {
          grossWeight: gross ? gross.toFixed(6) : null,
          tareWeight: tare ? tare.toFixed(6) : null,
          netWeight: net ? net.toFixed(6) : null,
          status,
          weightLocked,
          completedAt,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'WEIGHMENT_RECORDED',
        entityType: 'WEIGHMENT_TICKET',
        entityId: updated.id,
        afterJson: {
          grossWeight: updated.grossWeight?.toString() ?? null,
          tareWeight: updated.tareWeight?.toString() ?? null,
          netWeight: updated.netWeight?.toString() ?? null,
          status,
          weightLocked,
        },
        correlationId,
      });

      return updated;
    });
  }

  async requestCorrection(
    actor: AuthenticatedActor,
    ticketId: string,
    input: { correctedGross: string; correctedTare: string; reason: string },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.transfer.create' });
    if (!input.reason?.trim()) {
      throw new DomainValidationException('Correction reason is mandatory.');
    }

    const corrGross = new Decimal(input.correctedGross);
    const corrTare = new Decimal(input.correctedTare);
    const corrNet = corrGross.minus(corrTare);
    if (corrNet.isNegative()) {
      throw new DomainValidationException('Corrected net weight cannot be negative.');
    }

    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const ticket = await tx.weighmentTicket.findFirst({
        where: { tenantId: actor.tenantId, id: ticketId },
      });
      if (!ticket || !ticket.grossWeight || !ticket.tareWeight || !ticket.netWeight) {
        throw new NotFoundException({
          code: 'WEIGHMENT_NOT_COMPLETED',
          detail: 'Completed weighment ticket not found.',
        });
      }

      const correction = await tx.weightCorrection.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          weighmentTicketId: ticket.id,
          originalGross: ticket.grossWeight.toString(),
          originalTare: ticket.tareWeight.toString(),
          originalNet: ticket.netWeight.toString(),
          correctedGross: corrGross.toFixed(6),
          correctedTare: corrTare.toFixed(6),
          correctedNet: corrNet.toFixed(6),
          reason: input.reason,
          status: 'PENDING',
          requestedBy: actor.userId,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'WEIGHT_CORRECTION_REQUESTED',
        entityType: 'WEIGHMENT_TICKET',
        entityId: ticket.id,
        afterJson: {
          correctionId: correction.id,
          originalNet: ticket.netWeight.toString(),
          correctedNet: corrNet.toFixed(6),
          reason: input.reason,
        },
        correlationId,
      });

      return correction;
    });
  }

  async approveCorrection(
    actor: AuthenticatedActor,
    correctionId: string,
    correlationId: string,
  ) {
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const correction = await tx.weightCorrection.findFirst({
        where: { tenantId: actor.tenantId, id: correctionId },
      });
      if (!correction) {
        throw new NotFoundException({
          code: 'WEIGHT_CORRECTION_NOT_FOUND',
          detail: 'Weight correction was not found.',
        });
      }
      if (correction.status !== 'PENDING') {
        throw new DomainConflictException('Weight correction already processed.', 1, 'INVALID_STATE');
      }

      this.policy.assertCan({
        actor,
        permission: 'procurement.orders.purchase_order.approve',
        documentCreatorId: correction.requestedBy,
      });

      const updatedCorrection = await tx.weightCorrection.update({
        where: { id: correction.id },
        data: {
          status: 'APPROVED',
          approvedBy: actor.userId,
          approvedAt: new Date(),
        },
      });

      await tx.weighmentTicket.update({
        where: { id: correction.weighmentTicketId },
        data: {
          grossWeight: correction.correctedGross,
          tareWeight: correction.correctedTare,
          netWeight: correction.correctedNet,
        },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'WEIGHT_CORRECTION_APPROVED',
        entityType: 'WEIGHMENT_TICKET',
        entityId: correction.weighmentTicketId,
        beforeJson: { netWeight: correction.originalNet.toString() },
        afterJson: { netWeight: correction.correctedNet.toString(), reason: correction.reason },
        correlationId,
      });

      return updatedCorrection;
    });
  }
}
