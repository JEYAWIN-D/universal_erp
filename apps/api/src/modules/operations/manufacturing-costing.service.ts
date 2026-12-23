import { Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { PrismaClient, newUuidV7, withTenantTransaction } from '@custom-erp/db';
import type { AuthenticatedActor } from '@custom-erp/shared-types';
import { PolicyService } from '../iam/policy.service.js';
import { AuditService } from '../audit/audit.service.js';
import { PostingService } from '../finance/posting.service.js';
import { DomainValidationException } from '../../common/problem-details.filter.js';

@Injectable()
export class ManufacturingCostingService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly audit: AuditService,
    private readonly posting: PostingService,
  ) {}

  async listLabourLogs(actor: AuthenticatedActor, productionOrderId?: string) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    return withTenantTransaction(this.prisma, actor.tenantId, (tx) =>
      tx.productionLabourLog.findMany({
        where: {
          tenantId: actor.tenantId,
          ...(productionOrderId ? { productionOrderId } : {}),
        },
        orderBy: { loggedAt: 'desc' },
        take: 100,
      }),
    );
  }

  async logShopFloorLabour(
    actor: AuthenticatedActor,
    productionOrderId: string,
    input: {
      employeeId: string;
      workCentreId?: string;
      operationName: string;
      hoursWorked: string;
      hourlyRate: string;
      piecesCompleted?: string;
      shiftCode?: string;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'production.orders.production_order.complete' });
    const hours = new Decimal(input.hoursWorked);
    const rate = new Decimal(input.hourlyRate);
    if (hours.lte(0) || rate.isNegative()) {
      throw new DomainValidationException('Hours worked must be positive and hourly rate non-negative.');
    }

    const laborCost = hours.times(rate).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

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

      const log = await tx.productionLabourLog.create({
        data: {
          id: newUuidV7(),
          tenantId: actor.tenantId,
          productionOrderId: order.id,
          employeeId: input.employeeId,
          workCentreId: input.workCentreId ?? null,
          operationName: input.operationName,
          hoursWorked: hours.toFixed(2),
          hourlyRate: rate.toFixed(4),
          laborCost: laborCost.toFixed(4),
          piecesCompleted: input.piecesCompleted ?? '0',
          shiftCode: input.shiftCode ?? 'GENERAL',
          loggedBy: actor.userId,
        },
      });

      const nextWipLabor = new Decimal((order.wipLaborCost ?? 0).toString()).plus(laborCost);
      await tx.productionOrder.update({
        where: { id: order.id },
        data: { wipLaborCost: nextWipLabor.toFixed(4) },
      });

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'SHOP_FLOOR_LABOUR_LOGGED',
        entityType: 'PRODUCTION_ORDER',
        entityId: order.id,
        afterJson: {
          employeeId: input.employeeId,
          hoursWorked: hours.toFixed(2),
          laborCost: laborCost.toFixed(4),
        },
        correlationId,
      });

      return log;
    });
  }

  async calculateAndPostOrderCost(
    actor: AuthenticatedActor,
    productionOrderId: string,
    input: {
      standardUnitCost?: string;
      machineOverheadCost?: string;
      packagingCost?: string;
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'finance.journals.journal_entry.post' });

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

      const materialCost = new Decimal((order.wipMaterialCost ?? 0).toString());
      const laborCost = new Decimal((order.wipLaborCost ?? 0).toString());
      const overheadCost = new Decimal((order.wipOverheadCost ?? 0).toString()).plus(
        input.machineOverheadCost ?? '0',
      );
      const packagingCost = new Decimal(input.packagingCost ?? '0');

      const totalActualCost = materialCost
        .plus(laborCost)
        .plus(overheadCost)
        .plus(packagingCost)
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

      const qtyBasis = new Decimal((order.producedQty ?? 0).toString()).gt(0)
        ? new Decimal(order.producedQty.toString())
        : new Decimal(order.plannedQty.toString());

      const actualUnitCost = qtyBasis.gt(0)
        ? totalActualCost.div(qtyBasis).toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
        : new Decimal(0);

      const stdUnit = new Decimal(input.standardUnitCost ?? actualUnitCost.toFixed(4));
      const standardTotal = stdUnit.times(qtyBasis).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
      const varianceAmount = totalActualCost.minus(standardTotal).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

      await tx.productionOrder.update({
        where: { id: order.id },
        data: { wipOverheadCost: overheadCost.toFixed(4) },
      });

      const period = await tx.accountingPeriod.findFirst({
        where: { tenantId: actor.tenantId, status: 'OPEN', fiscalYear: { companyId: order.companyId } },
        orderBy: { startsAt: 'desc' },
      });
      const fgAcc = await tx.account.findFirst({
        where: { tenantId: actor.tenantId, companyId: order.companyId, code: '1200' },
      });
      const absorbAcc = await tx.account.findFirst({
        where: { tenantId: actor.tenantId, companyId: order.companyId, code: '5000' },
      });

      let journalId: string | null = null;
      if (period && fgAcc && absorbAcc && totalActualCost.gt(0)) {
        const j = await this.posting.postJournal(tx, {
          tenantId: actor.tenantId,
          companyId: order.companyId,
          fiscalYearId: period.fiscalYearId,
          periodId: period.id,
          sourceDocType: 'PRODUCTION_COSTING',
          sourceDocId: order.id,
          postingDate: new Date(),
          description: `Production Cost Rollup ${order.documentNumber}`,
          actorId: actor.userId,
          lines: [
            { accountId: fgAcc.id, currencyCode: 'INR', debit: totalActualCost.toFixed(4), credit: '0' },
            { accountId: absorbAcc.id, currencyCode: 'INR', debit: '0', credit: totalActualCost.toFixed(4) },
          ],
        });
        journalId = j.id;
      }

      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'PRODUCTION_COSTING_POSTED',
        entityType: 'PRODUCTION_ORDER',
        entityId: order.id,
        afterJson: {
          totalActualCost: totalActualCost.toFixed(4),
          actualUnitCost: actualUnitCost.toFixed(4),
          varianceAmount: varianceAmount.toFixed(4),
          journalId,
        },
        correlationId,
      });

      return {
        productionOrderId: order.id,
        documentNumber: order.documentNumber,
        materialCost: materialCost.toFixed(4),
        laborCost: laborCost.toFixed(4),
        overheadCost: overheadCost.toFixed(4),
        packagingCost: packagingCost.toFixed(4),
        totalActualCost: totalActualCost.toFixed(4),
        actualUnitCost: actualUnitCost.toFixed(4),
        standardTotal: standardTotal.toFixed(4),
        varianceAmount: varianceAmount.toFixed(4),
        journalId,
      };
    });
  }

  async getAssetAlerts(actor: AuthenticatedActor) {
    this.policy.assertCan({ actor, permission: 'inventory.stock.balance.read' });
    const now = new Date();
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const machines = await tx.machine.findMany({
        where: { tenantId: actor.tenantId },
        include: { workCentre: { select: { code: true, name: true } } },
        orderBy: { code: 'asc' },
      });

      return machines.map((m) => {
        const overdue =
          m.nextCalibrationDueAt !== null && m.nextCalibrationDueAt.getTime() < now.getTime();
        return {
          ...m,
          calibrationAlert: overdue || m.calibrationStatus === 'OVERDUE',
          downtimeAlert: m.status === 'DOWN' || m.status === 'MAINTENANCE',
        };
      });
    });
  }

  async updateMachineCalibration(
    actor: AuthenticatedActor,
    machineId: string,
    input: {
      status?: 'ACTIVE' | 'MAINTENANCE' | 'DOWN';
      lastCalibrationAt?: string;
      nextCalibrationDueAt?: string;
      calibrationStatus?: 'CALIBRATED' | 'DUE' | 'OVERDUE';
    },
    correlationId: string,
  ) {
    this.policy.assertCan({ actor, permission: 'maintenance.work_orders.wo.update' });
    return withTenantTransaction(this.prisma, actor.tenantId, async (tx) => {
      const existing = await tx.machine.findFirst({
        where: { tenantId: actor.tenantId, id: machineId },
      });
      if (!existing) {
        throw new NotFoundException({ code: 'MACHINE_NOT_FOUND', detail: 'Machine was not found.' });
      }
      const updated = await tx.machine.update({
        where: { id: existing.id },
        data: {
          status: input.status ?? existing.status,
          lastCalibrationAt: input.lastCalibrationAt ? new Date(input.lastCalibrationAt) : existing.lastCalibrationAt,
          nextCalibrationDueAt: input.nextCalibrationDueAt
            ? new Date(input.nextCalibrationDueAt)
            : existing.nextCalibrationDueAt,
          calibrationStatus: input.calibrationStatus ?? existing.calibrationStatus,
        },
      });
      await this.audit.recordEvent(tx, {
        tenantId: actor.tenantId,
        actorId: actor.userId,
        action: 'MACHINE_STATUS_CALIBRATION_UPDATED',
        entityType: 'MACHINE',
        entityId: updated.id,
        afterJson: { status: updated.status, calibrationStatus: updated.calibrationStatus },
        correlationId,
      });
      return updated;
    });
  }
}
